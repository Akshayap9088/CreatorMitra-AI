import { clipTime, defaultSubtitle, drawCaption, drawScene, loadReelVisual, planScenes, sceneCues, seekReelVideo } from "./reel";
import type { ReelStyle, Scene } from "./reel";
import { prepareMarathiFont } from "./bundledFont";
import { generateReelVoice } from "./reelVoice";

type Language = "mr" | "hi" | "en";
type Sample = { time: number; pixels: Uint8ClampedArray; score: number; focal: NonNullable<Scene["focal"]> };
type Shot = { file: File; start: number; end: number; cursor: number; frame: Sample; words: string[] };

const limit = 30;
const portraitRatio = 9 / 16;

function measureFrame(context: CanvasRenderingContext2D, video: HTMLVideoElement, time: number): Sample {
  const { width, height } = context.canvas;
  context.drawImage(video, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const luma = new Float32Array(width * height);
  let brightness = 0;
  for (let i = 0; i < luma.length; i++) {
    luma[i] = (0.2126 * pixels[i * 4] + 0.7152 * pixels[i * 4 + 1] + 0.0722 * pixels[i * 4 + 2]) / 255;
    brightness += luma[i] / luma.length;
  }

  // Locate the highest concentration of detail with a small bias toward the center.
  let detail = 0;
  let weightedX = 0;
  let weightedY = 0;
  let weight = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const edge = Math.abs(luma[i + 1] - luma[i - 1]) + Math.abs(luma[i + width] - luma[i - width]);
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height;
      const attention = edge * (1 - 0.45 * Math.hypot(u - 0.5, v - 0.5));
      detail += edge;
      weight += attention;
      weightedX += attention * u;
      weightedY += attention * v;
    }
  }
  const ratio = video.videoWidth / video.videoHeight;
  const offset = (center: number, visible: number) => visible >= 1 ? 0.5 : Math.max(0, Math.min(1, (center - visible / 2) / (1 - visible)));
  return {
    time, pixels, score: detail / luma.length + Math.min(brightness, 1 - brightness) * 0.55,
    focal: { x: offset(weight > 0.35 ? weightedX / weight : 0.5, portraitRatio / ratio),
      y: offset(weight > 0.35 ? weightedY / weight : 0.5, ratio / portraitRatio) },
  };
}

function frameChange(previous: Sample, next: Sample) {
  let change = 0;
  for (let i = 0; i < next.pixels.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      change += Math.abs(next.pixels[i + channel] - previous.pixels[i + channel]);
    }
  }
  return change / (next.pixels.length / 4 * 3 * 255);
}

async function clipDuration(video: HTMLVideoElement, signal: AbortSignal) {
  if (Number.isFinite(video.duration)) return video.duration;
  // MediaRecorder WebM may omit duration metadata. Seeking to the end lets the
  // browser discover it, with the last buffered timestamp as a usable fallback.
  await seekReelVideo(video, 1e8, signal);
  if (Number.isFinite(video.duration)) return video.duration;
  return video.buffered.length ? video.buffered.end(video.buffered.length - 1) : Number.NaN;
}

async function inspectClip(file: File, signal: AbortSignal) {
  const cleanup: Array<() => void> = [];
  try {
    const video = await loadReelVisual(file, cleanup, signal);
    const canvas = document.createElement("canvas");
    canvas.width = 36;
    canvas.height = 36;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!(video instanceof HTMLVideoElement) || !context) throw new Error(`Video उघडता आला नाही: ${file.name}`);
    const duration = await clipDuration(video, signal);
    if (!Number.isFinite(duration) || duration < 0.5 || !video.videoWidth) throw new Error(`किमान अर्धा सेकंदाचा seek करता येणारा video निवडा: ${file.name}`);
    const count = Math.min(25, Math.max(2, Math.ceil(duration * 3)));
    const samples: Sample[] = [];
    for (let i = 0; i < count; i++) {
      const time = clipTime(video, duration * i / count);
      await seekReelVideo(video, time, signal);
      samples.push(measureFrame(context, video, time));
    }
    const words = file.name.replace(/\.[^.]+$/, "").normalize("NFC").toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? [];
    const shots: Shot[] = [];
    let boundary = 0;
    // Drop dark opening/closing frames only when a substantially clearer segment exists.
    const usable = samples.filter(({ score }) => score >= 0.09);
    const step = duration / count;
    const start = usable.length >= 2 && usable[0].time <= duration * 0.3 ? usable[0].time : 0;
    const end = usable.length >= 2 ? Math.max(duration * 0.7, Math.min(duration, usable[usable.length - 1].time + step)) : duration;
    const frames = samples.filter(({ time }) => time >= start && time < end);
    let cursor = start;
    for (let i = 1; i <= frames.length; i++) {
      const cut = i === frames.length ? end : frames[i].time;
      if (i < frames.length && (cut - cursor < 0.65 || end - cut < 0.45 || frameChange(frames[i - 1], frames[i]) < 0.23)) continue;
      const frame = frames.slice(boundary, i).reduce((best, sample) => sample.score > best.score ? sample : best);
      shots.push({ file, start: cursor, end: cut, cursor, frame, words });
      boundary = i;
      cursor = cut;
    }
    return shots;
  } finally {
    cleanup.forEach((close) => close());
  }
}

function pickShot(shots: Shot[], previous: Shot | undefined, text: string, remaining: number) {
  const minimum = Math.min(0.55, remaining);
  let candidates = shots.filter((shot) => shot.end - shot.cursor >= minimum - 0.001);
  if (!candidates.length) {
    shots.forEach((shot) => { shot.cursor = shot.start; });
    candidates = shots;
  }
  const score = (shot: Shot) => shot.frame.score
    + (shot.words.some((word) => text.includes(word)) ? 0.55 : 0)
    + (shot !== previous ? 0.18 : 0) + 0.24 * Math.min(1, (shot.end - shot.cursor) / remaining);
  return candidates.reduce((best, shot) => score(shot) > score(best) ? shot : best);
}

function voiceSlice(audio: AudioBuffer, start: number, end: number) {
  const samples = audio.getChannelData(0);
  const first = Math.round(start * audio.sampleRate);
  const count = Math.min(samples.length, Math.round(end * audio.sampleRate)) - first;
  const wav = new DataView(new ArrayBuffer(44 + count * 2));
  wav.setUint32(0, 0x52494646);
  wav.setUint32(4, wav.byteLength - 8, true);
  wav.setUint32(8, 0x57415645);
  wav.setUint32(12, 0x666d7420);
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, audio.sampleRate, true);
  wav.setUint32(28, audio.sampleRate * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  wav.setUint32(36, 0x64617461);
  wav.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) wav.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[first + i])) * 32767), true);
  return new Blob([wav.buffer], { type: "audio/wav" });
}

async function makeCover(shot: Shot, scene: Scene, time: number, title: string, style: ReelStyle, signal: AbortSignal) {
  const cleanup: Array<() => void> = [];
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 1280;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Thumbnail canvas उपलब्ध नाही.");
    const video = await loadReelVisual(shot.file, cleanup, signal);
    if (!(video instanceof HTMLVideoElement)) throw new Error("Thumbnail साठी video उघडता आला नाही.");
    await seekReelVideo(video, time, signal);
    const font = "Noto Sans Devanagari";
    await prepareMarathiFont(font, 700);
    drawScene(context, { ...scene, caption: "", cues: [] }, style, 0, 0, video);
    drawCaption(context, title, { ...style, font, size: 68, align: "center", position: "bottom", x: undefined, y: undefined,
      subtitle: { ...defaultSubtitle, motion: "none", opacity: 0.85 } }, 1, 2);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) =>
      blob ? resolve(blob) : reject(new Error("Thumbnail तयार करता आला नाही.")), "image/png"));
  } finally {
    cleanup.forEach((close) => close());
  }
}

export async function autoEditReel(files: File[], script: string, target: number, language: Language, style: ReelStyle,
  signal: AbortSignal, onStatus: (message: string) => void,
  cloudVoice?: (text: string, signal: AbortSignal) => Promise<Blob>) {
  const plan = planScenes(script, target);
  if (!plan.length) throw new Error("आधी Reel script लिहा.");
  if (!files.length || files.length > 10 || files.some((file) => !file.type.startsWith("video/") || !file.size || file.size > 100 * 1024 * 1024)) {
    throw new Error("प्रत्येकी 100 MB पर्यंतच्या 1 ते 10 video clips निवडा.");
  }
  const shots: Shot[] = [];
  for (const [index, file] of files.entries()) {
    onStatus(`Video तपासत आहे · ${index + 1} / ${files.length}`);
    shots.push(...await inspectClip(file, signal));
  }
  onStatus("Script वरून आवाज आणि subtitles तयार होत आहेत…");
  const lines = plan.map((scene) => ({ id: scene.id, caption: sceneCues(scene).map(({ text }) => text).join(" ") }));
  const speed = Math.min(200, Math.max(145,
    Math.round(lines.reduce((count, line) => count + line.caption.split(/\s+/u).length, 0) * 60 / target)));
  const voice = cloudVoice ? new Map<string, Blob>() : await generateReelVoice(lines, language, signal, speed);
  if (cloudVoice) {
    for (const [index, line] of lines.entries()) {
      onStatus(`जतन केलेल्या आवाजात narration तयार होत आहे · ${index + 1} / ${lines.length}`);
      voice.set(line.id, await cloudVoice(line.caption, signal));
    }
  }
  const audioDecoder = new OfflineAudioContext(1, 1, 22050);
  const scenes: Scene[] = [];
  const narration: Record<string, Blob> = {};
  let previous: Shot | undefined;
  let cover: { shot: Shot; scene: Scene; time: number; score: number } | undefined;
  let duration = 0;
  for (const line of plan) {
    signal.throwIfAborted();
    const wav = voice.get(line.id);
    if (!wav) throw new Error("Script मधील एका भागाचा आवाज तयार झाला नाही.");
    const audio = await audioDecoder.decodeAudioData(await wav.arrayBuffer());
    duration += audio.duration;
    if (duration > 90) throw new Error("आवाज 90 सेकंदांपेक्षा जास्त आहे. Script छोटी करा.");
    const cues = sceneCues(line);
    const scale = audio.duration / line.seconds;
    const text = cues.map((cue) => cue.text).join(" ").normalize("NFC").toLowerCase();
    let inPoint = 0;
    while (inPoint < audio.duration - 0.00001) {
      if (scenes.length >= limit) throw new Error("या script साठी 30 पेक्षा जास्त cuts लागतात. मोठ्या clips वापरा किंवा script छोटी करा.");
      const shot = pickShot(shots, previous, text, audio.duration - inPoint);
      const end = Math.min(audio.duration, inPoint + shot.end - shot.cursor);
      const seconds = end - inPoint;
      const scene: Scene = { ...line, id: crypto.randomUUID(), caption: "", captionIn: undefined, captionOut: undefined,
        seconds, start: shot.cursor, media: shot.file, sourceVolume: 0, effect: "cut", fit: "cover", focal: shot.frame.focal,
        cues: cues.map((cue) => ({ ...cue, id: crypto.randomUUID(), generated: true,
          start: Math.max(0, cue.start * scale - inPoint), end: Math.min(seconds, cue.end * scale - inPoint) }))
          .filter((cue) => cue.end > cue.start) };
      scenes.push(scene);
      narration[scene.id] = inPoint === 0 && end === audio.duration ? wav : voiceSlice(audio, inPoint, end);
      const frameTime = Math.max(scene.start, Math.min(scene.start + seconds * 0.8, shot.frame.time));
      if (!cover || shot.frame.score > cover.score) cover = { shot, scene, time: frameTime, score: shot.frame.score };
      shot.cursor += seconds;
      previous = shot;
      inPoint = end;
    }
  }
  if (!cover) throw new Error("Script वरून वापरण्याजोगा Voice-over तयार झाला नाही.");
  onStatus("Video frame वरून thumbnail तयार होत आहे…");
  const thumbnail = await makeCover(cover.shot, cover.scene, cover.time, sceneCues(plan[0])[0].text, style, signal);
  signal.throwIfAborted();
  return { scenes, narration, thumbnail };
}
