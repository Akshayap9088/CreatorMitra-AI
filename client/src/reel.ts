import { paintSceneArt } from "./reelArt";
import type { SceneArt, SceneMood } from "./reelArt";
import { hasReelAudio, playReelAudio, prepareReelAudio } from "./reelAudio";
import type { ReelAudio } from "./reelAudio";
import { prepareMarathiFont } from "./bundledFont";

export type Scene = {
  id: string;
  caption: string;
  seconds: number;
  media?: File;
  start: number;
  effect: "cut" | "fade" | "zoom" | "mono" | "pan" | "warm" | "cool" | "pullback" | "tilt" | "drift" | "vintage" | "crisp";
  art?: SceneArt;
  mood?: SceneMood;
  focal?: { x: number; y: number };
  exposure?: number;
  captionIn?: number;
  captionOut?: number;
  captionStyle?: CueStyle;
  cues?: SubtitleCue[];
  fit?: ReelStyle["fit"];
  visualSource?: "ai";
  reference?: string;
  sourceVolume?: number;
};

export type SubtitleStyle = {
  color: string;
  background: string;
  opacity: number;
  motion: "none" | "fade" | "rise" | "pop" | "highlight" | "slide" | "reveal";
  weight: 400 | 700;
  outline: boolean;
  accentColor?: string;
  accentFont?: string;
  accentLines?: boolean;
  shadow?: boolean;
  outlineWidth?: number;
  shadowBlur?: number;
  shadowColor?: string;
  lineSpacing?: number;
  letterSpacing?: number;
  wordsPerLine?: number;
  charsPerLine?: number;
  exit?: "none" | "fade" | "slide";
  englishFont?: string;
  twoLines?: boolean;
};

export type CueStyle = Partial<Pick<ReelStyle, "font" | "align" | "position" | "size" | "x" | "y">> & { subtitle?: Partial<SubtitleStyle> };
export type CaptionWord = { text: string; start: number; end: number };
export type SubtitleCue = CaptionWord & { id: string; style?: CueStyle; generated?: boolean; words?: CaptionWord[] };

export type LogoOverlay = {
  file: File;
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  size: number;
  opacity: number;
  x?: number;
  y?: number;
};

export const defaultSubtitle: SubtitleStyle = {
  color: "#fff9ed", background: "#0d1612", opacity: 0.88, motion: "none", weight: 700, outline: false,
};

export type ReelStyle = {
  font: string;
  align: CanvasTextAlign;
  position: "top" | "center" | "bottom";
  size: number;
  fit: "cover" | "contain";
  accent: string;
  subtitle?: SubtitleStyle;
  x?: number;
  y?: number;
  logo?: LogoOverlay;
};

export function newScene(caption = "", seconds = 3, effect: Scene["effect"] = "cut"): Scene {
  return { id: crypto.randomUUID(), caption, seconds, start: 0, effect };
}

export function reelTimings(scenes: Scene[]) {
  let duration = 0;
  const starts = scenes.map((scene) => {
    const start = duration;
    duration += scene.seconds;
    return start;
  });
  return { starts, duration };
}

export function captionRange(scene: Scene) {
  const start = Math.min(scene.seconds, Math.max(0, scene.captionIn ?? 0));
  return { start, end: Math.max(start, Math.min(scene.seconds, scene.captionOut ?? scene.seconds)) };
}

const cueCache = new WeakMap<Scene, SubtitleCue[]>();

export function sceneCues(scene: Scene): SubtitleCue[] {
  const prior = cueCache.get(scene);
  if (prior) return prior;
  const primary = { id: "primary", text: scene.caption, ...captionRange(scene), style: scene.captionStyle };
  const cues = [primary, ...(scene.cues ?? [])].map((cue) => ({ ...cue, end: Math.min(scene.seconds, cue.end) }))
    .filter(({ text, start, end }) => text.trim() && end > start).sort((a, b) => a.start - b.start);
  cueCache.set(scene, cues);
  return cues;
}

export function cueStyle(style: ReelStyle, override?: CueStyle): ReelStyle {
  return override ? { ...style, font: override.font ?? style.font, position: override.position ?? style.position,
    align: override.align ?? style.align, size: override.size ?? style.size, x: override.x ?? style.x, y: override.y ?? style.y,
    subtitle: { ...defaultSubtitle, ...style.subtitle, ...override.subtitle } } : style;
}

export function splitScene(scene: Scene, splitAt: number) {
  const fraction = Math.round(splitAt * 10) / 10;
  const rightLength = Math.round((scene.seconds - fraction) * 10) / 10;
  if (fraction < 1 || rightLength < 1) return;
  const { start, end } = captionRange(scene);
  function portion(inPoint: number, seconds: number): Partial<Scene> {
    const captionIn = Math.max(0, start - inPoint);
    const captionOut = Math.min(seconds, end - inPoint);
    const cues = (scene.cues ?? []).map((cue) => ({ ...cue, start: Math.max(0, cue.start - inPoint), end: Math.min(seconds, cue.end - inPoint),
      words: cue.words?.map((word) => ({ ...word, start: Math.max(0, word.start - inPoint), end: Math.min(seconds, word.end - inPoint) })).filter((word) => word.end > word.start) }))
      .filter((cue) => cue.end > cue.start);
    return { seconds, captionIn, captionOut, caption: captionOut > captionIn ? scene.caption : "", cues };
  }
  return [
    { ...scene, ...portion(0, fraction) },
    { ...scene, id: crypto.randomUUID(), start: scene.start + fraction, ...portion(fraction, rightLength) },
  ];
}

export function planScenes(script: string, targetSeconds: number) {
  const cleaned = script.normalize("NFC").replace(/^[\t ]*(?:#{1,6}[\t ]+|[-+*][\t ]+|\d{1,2}[.)][\t ]+)/gmu, "")
    .replace(/\*\*|__|`/gu, "").replace(/\[([^\]]+)\]\([^\n)]+\)/gu, "$1");
  const lines = cleaned.split(/\r?\n|(?<=[.!?।])\s+/u).map((line) => line.trim()).filter(Boolean);
  const captions: string[] = [];
  for (const line of lines) {
    let caption = "";
    for (const word of line.split(/\s+/)) {
      if (caption && (caption.split(/\s+/u).length >= 8 || (caption + " " + word).length > 78)) {
        captions.push(caption);
        caption = "";
      }
      caption += (caption ? " " : "") + word;
    }
    if (caption) captions.push(caption);
  }
  const sceneCount = Math.min(30, captions.length, Math.max(1, Math.floor(targetSeconds / 2)));
  const grouped = Array.from({ length: sceneCount }, (_, index) => captions.slice(
    Math.floor(index * captions.length / sceneCount), Math.floor((index + 1) * captions.length / sceneCount)));
  const countWords = (text: string) => text.split(/\s+/u).length;
  const totalWords = captions.reduce((sum, caption) => sum + countWords(caption), 0) || 1;
  const remaining = Math.max(0, targetSeconds - sceneCount) * 10;
  let words = 0;
  let assigned = 0;
  return grouped.map((parts, index) => {
    const count = parts.reduce((sum, part) => sum + countWords(part), 0);
    words += count;
    const boundary = Math.round(remaining * words / totalWords);
    const text = parts.join(" ");
    const effects: Scene["effect"][] = ["zoom", "pan", "pullback", "tilt"];
    const scene = newScene(parts[0], 1 + (boundary - assigned) / 10,
      /शांत|धुके|पहाट|calm/iu.test(text) ? "drift" : /चव|मिसळ|crispy/iu.test(text) ? "zoom" : effects[index % effects.length]);
    if (parts.length > 1) {
      let used = countWords(parts[0]);
      scene.captionOut = scene.seconds * used / count;
      scene.cues = parts.slice(1).map((part) => {
        const start = scene.seconds * used / count;
        used += countWords(part);
        return { id: crypto.randomUUID(), text: part, start, end: scene.seconds * used / count, generated: true };
      });
    }
    assigned = boundary;
    return scene;
  });
}

function formatTimestamp(seconds: number) {
  return new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23).replace(".", ",");
}

export function toSrt(scenes: Scene[]) {
  let position = 0;
  let captionNumber = 0;
  return scenes.flatMap((scene) => {
    const start = position;
    position += scene.seconds;
    return sceneCues(scene).map((cue) => `${++captionNumber}\n${formatTimestamp(start + cue.start)} --> ${formatTimestamp(start + cue.end)}\n${cue.text.trim()}\n`);
  }).join("\n");
}

export function parseSrt(text: string) {
  const timestamp = (stamp: string) => {
    const [hour, minute, second, millisecond] = stamp.split(/[:,.]/u).map(Number);
    return hour * 3600 + minute * 60 + second + millisecond / 1000;
  };
  return text.replace(/^\uFEFF/u, "").trim().split(/\r?\n(?:[\t ]*\r?\n)+/u).flatMap((block) => {
    const lines = block.split(/\r?\n/u);
    const index = /^\d+$/u.test(lines[0].trim()) ? 1 : 0;
    const timing = lines[index]?.match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s+-->\s+(\d{2}:\d{2}:\d{2}[,.]\d{3})/u);
    const caption = lines.slice(index + 1).join("\n").replace(/<\/?(?:b|i|u)>/giu, "").trim().normalize("NFC");
    if (!timing || !caption) return [];
    const start = timestamp(timing[1]);
    const end = timestamp(timing[2]);
    return end > start ? [{ id: crypto.randomUUID(), text: caption, start, end }] : [];
  });
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export type Visual = HTMLImageElement | HTMLVideoElement;

export function loadReelVisual(file: File | undefined, cleanups: Array<() => void>, signal: AbortSignal): Promise<Visual | undefined> {
  if (!file) return Promise.resolve(undefined);
  const url = URL.createObjectURL(file);
  const visual = file.type.startsWith("video/") ? document.createElement("video") : new Image();
  cleanups.push(() => {
    visual.removeAttribute("src");
    if (visual instanceof HTMLVideoElement) {
      visual.pause();
      visual.load();
    }
    URL.revokeObjectURL(url);
  });
  return new Promise((resolve, reject) => {
    const ready = visual instanceof HTMLVideoElement ? "loadeddata" : "load";
    const cleanup = () => {
      visual.removeEventListener(ready, loaded);
      visual.removeEventListener("error", failed);
      signal.removeEventListener("abort", abort);
      clearTimeout(timeout);
    };
    const loaded = () => { cleanup(); resolve(visual); };
    const failed = () => { cleanup(); reject(new Error(`ही media file उघडता आली नाही: ${file.name}`)); };
    const abort = () => { cleanup(); reject(signal.reason); };
    const timeout = window.setTimeout(failed, 12_000);
    visual.addEventListener(ready, loaded);
    visual.addEventListener("error", failed);
    signal.addEventListener("abort", abort, { once: true });
    if (visual instanceof HTMLVideoElement) {
      visual.muted = true;
      visual.playsInline = true;
      visual.preload = "auto";
    }
    visual.src = url;
    if (signal.aborted) abort();
  });
}

function wrapCaption(context: CanvasRenderingContext2D, value: string, maxWidth: number, wordsPerLine = Infinity, charsPerLine = Infinity) {
  return value.trim().split(/\n/).flatMap((paragraph) => {
    const lines: string[] = [];
    let row = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = row ? row + " " + word : word;
      if (row && (context.measureText(candidate).width > maxWidth || candidate.split(" ").length > wordsPerLine || [...candidate].length > charsPerLine)) {
        lines.push(row);
        row = word;
      } else row = candidate;
    }
    if (row) lines.push(row);
    return lines;
  });
}

export function drawScene(
  context: CanvasRenderingContext2D, scene: Scene, style: ReelStyle,
  elapsed: number, index: number, visual?: Visual, logo?: Visual,
) {
  const { width, height } = context.canvas;
  const progress = Math.min(1, Math.max(0, elapsed / scene.seconds));
  const background = context.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, "#10251f");
  background.addColorStop(0.62, "#254737");
  background.addColorStop(1, "#121d18");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  const fit = scene.fit ?? style.fit;
  const travel = progress * progress * (3 - 2 * progress);
  const motionZoom = scene.effect === "zoom" ? 1 + travel * 0.16 : scene.effect === "pullback" ? 1.17 - travel * 0.17
    : ["pan", "tilt", "drift"].includes(scene.effect) && fit === "cover" ? 1.16 : 1;
  const ready = visual && (!(visual instanceof HTMLVideoElement) || visual.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
  if (ready && visual) {
    const vw = visual instanceof HTMLVideoElement ? visual.videoWidth : visual.naturalWidth;
    const vh = visual instanceof HTMLVideoElement ? visual.videoHeight : visual.naturalHeight;
    const scale = (fit === "cover" ? Math.max(width / vw, height / vh) : Math.min(width / vw, height / vh)) * motionZoom;
    const scaledWidth = vw * scale;
    const scaledHeight = vh * scale;
    const ratioX = scene.focal?.x ?? 0.5;
    const focalX = clampUnit(ratioX + (scene.effect === "pan" || scene.effect === "drift" ? (travel - 0.5) * 0.7 : 0));
    const focalY = clampUnit((scene.focal?.y ?? 0.5) + (scene.effect === "tilt" || scene.effect === "drift" ? (0.5 - travel) * 0.75 : 0));
    const x = scaledWidth > width ? (width - scaledWidth) * focalX : (width - scaledWidth) / 2;
    const y = scaledHeight > height ? (height - scaledHeight) * focalY : (height - scaledHeight) / 2;
    context.save();
    const grade = scene.effect === "mono" ? " grayscale(1)" : scene.effect === "vintage" ? " sepia(.62) contrast(.87) saturate(.83)"
      : scene.effect === "crisp" ? " contrast(1.24) saturate(1.12)" : scene.effect === "warm" || scene.mood === "warm"
      ? " sepia(0.27) saturate(1.18)" : scene.effect === "cool" || scene.mood === "calm"
        ? " saturate(0.77) hue-rotate(12deg)" : scene.mood === "bold" ? " contrast(1.15) saturate(1.22)" : "";
    if (grade || scene.exposure) context.filter = `brightness(${1 + (scene.exposure ?? 0)})${grade}`;
    if (scene.effect === "fade") context.globalAlpha = Math.max(0, Math.min(1, elapsed / 0.28, (scene.seconds - elapsed) / 0.28));
    if (vw && vh) context.drawImage(visual, x, y, scaledWidth, scaledHeight);
    context.restore();
  } else if (scene.art) {
    context.save();
    context.translate(width / 2, height / 2);
    const backdropZoom = scene.effect === "pan" || scene.effect === "tilt" || scene.effect === "drift" ? 1.14 : motionZoom;
    context.scale(backdropZoom, backdropZoom);
    context.translate(-width / 2 + (scene.effect === "pan" || scene.effect === "drift" ? width * (travel - 0.5) * 0.1 : 0),
      -height / 2 + (scene.effect === "tilt" || scene.effect === "drift" ? height * (0.5 - travel) * 0.1 : 0));
    if (scene.effect === "mono") context.filter = "grayscale(1)";
    if (scene.effect === "vintage") context.filter = "sepia(.62)";
    if (scene.effect === "crisp") context.filter = "contrast(1.24)";
    if (scene.effect === "fade") context.globalAlpha = Math.max(0, Math.min(1, elapsed / 0.28, (scene.seconds - elapsed) / 0.28));
    paintSceneArt(context, { ...scene.art, mood: scene.mood ?? scene.art.mood }, progress);
    context.restore();
  } else {
    context.strokeStyle = style.accent;
    context.globalAlpha = 0.23;
    context.lineWidth = width * 0.004;
    for (const offset of [0, 0.07, 0.14]) {
      context.beginPath();
      context.arc(width * (0.78 + progress * 0.04), height * (0.34 + offset), width * (0.25 + offset), 0, Math.PI * 2);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.fillStyle = style.accent;
    context.fillRect(width * 0.10, height * 0.17, width * 0.14, Math.max(2, width * 0.008));
    context.font = `700 ${width * 0.052}px sans-serif`;
    context.textBaseline = "top";
    context.textAlign = "left";
    context.fillText(String(index + 1).padStart(2, "0"), width * 0.10, height * 0.19);
  }

  const activeCues = sceneCues(scene).filter(({ start, end }) => elapsed >= start && elapsed < end);
  const cue = activeCues[activeCues.length - 1];
  if (cue) drawCaption(context, cue.text, cueStyle(style, cue.style), elapsed - cue.start, cue.end - cue.start, cue.words, elapsed);
  if (logo && style.logo && logo instanceof HTMLImageElement && logo.naturalWidth) {
    const bounds = logoBounds(style.logo, width, height, logo.naturalWidth / logo.naturalHeight);
    context.save();
    context.globalAlpha = style.logo.opacity;
    context.drawImage(logo, bounds.x, bounds.y, bounds.width, bounds.height);
    context.restore();
  }
}

const clampUnit = (value: number) => Math.max(0, Math.min(1, value));

export function logoBounds(logo: LogoOverlay, width: number, height: number, aspect: number) {
  const w = Math.min(width * logo.size, height * 0.74 * aspect);
  const h = w / aspect;
  const x = logo.x === undefined ? (logo.position.endsWith("right") ? width * 0.945 - w : width * 0.055) : logo.x * width - w / 2;
  const y = logo.y === undefined ? (logo.position.startsWith("bottom") ? height * 0.88 - h : height * 0.055) : logo.y * height - h / 2;
  return { x: Math.max(0, Math.min(width - w, x)), y: Math.max(0, Math.min(height - h, y)), width: w, height: h };
}

export function subtitleFont(style: ReelStyle, size: number) {
  const english = style.subtitle?.englishFont;
  return `${style.subtitle?.weight ?? 700} ${size}px ${english ? `"${english}", ` : ""}"${style.font}", "Noto Sans Devanagari", sans-serif`;
}

export function drawCaption(context: CanvasRenderingContext2D, caption: string, style: ReelStyle, elapsed: number, duration: number, words?: CaptionWord[], sceneTime = 0) {
  const { width, height } = context.canvas;
  const subtitle = style.subtitle ?? defaultSubtitle;
  const tokens = caption.trim().split(/\s+/u);
  const middle = Math.ceil(tokens.length / 2);
  const content = subtitle.twoLines && !caption.includes("\n") && tokens.length > 1 ? `${tokens.slice(0, middle).join(" ")}\n${tokens.slice(middle).join(" ")}` : caption;
  let size = width * style.size / 720;
  const anchorX = Math.max(0.14, Math.min(0.86, style.x ?? (style.align === "left" ? 0.09 : style.align === "right" ? 0.91 : 0.5))) * width;
  const x = style.x === undefined ? (style.align === "left" ? width * 0.09 : style.align === "right" ? width * 0.91 : width / 2) : anchorX;
  const textWidth = Math.min(width * 0.82, style.align === "left" ? width * 0.96 - x : style.align === "right" ? x - width * 0.04 : 2 * Math.min(x - width * 0.04, width * 0.96 - x));
  const left = style.align === "left" ? x : style.align === "right" ? x - textWidth : x - textWidth / 2;
  context.save();
  if (typeof context.letterSpacing === "string" && !/\p{Script=Devanagari}/u.test(caption)) context.letterSpacing = `${(subtitle.letterSpacing ?? 0) * width / 720}px`;
  context.font = subtitleFont(style, size);
  let lines = wrapCaption(context, content, textWidth, subtitle.wordsPerLine, subtitle.charsPerLine);
  // Keep long pasted captions inside the vertical title-safe area.
  while (size > width * 0.022 && lines.length * size * 1.36 > height * 0.54) {
    size *= 0.88;
    context.font = subtitleFont(style, size);
    lines = wrapCaption(context, content, textWidth, subtitle.wordsPerLine, subtitle.charsPerLine);
  }
  const lineHeight = size * (subtitle.lineSpacing ?? 1.36);
  const blockHeight = lines.length * lineHeight + size * 0.8;
  const anchor = style.position === "top" ? height * 0.12 : style.position === "center"
    ? (height - blockHeight) / 2 : height * 0.78 - blockHeight;
  const top = Math.max(height * 0.06, Math.min(height * 0.88 - blockHeight, style.y === undefined ? anchor : style.y * height - blockHeight / 2));
  const ramp = Math.min(1, elapsed / Math.min(0.25, duration / 2));
  const tail = Math.max(0, Math.min(1, (duration - elapsed) / 0.2));
  const alpha = subtitle.motion === "fade" ? Math.min(ramp, tail) : subtitle.exit === "fade" ? tail : 1;
  if (subtitle.exit === "slide") context.translate(0, (1 - tail) * -size);
  if (subtitle.motion === "rise") context.translate(0, (1 - ramp) ** 2 * size * 0.8);
  if (subtitle.motion === "slide") context.translate(-((1 - ramp) ** 2) * size, 0);
  if (subtitle.motion === "pop") {
    const zoom = 0.84 + 0.16 * (1 - (1 - ramp) ** 2);
    context.translate(width / 2, top + blockHeight / 2);
    context.scale(zoom, zoom);
    context.translate(-width / 2, -top - blockHeight / 2);
  }
  if (subtitle.opacity > 0) {
    context.globalAlpha = alpha * subtitle.opacity;
    context.fillStyle = subtitle.background;
    context.beginPath();
    context.roundRect(left - size * 0.28, top, textWidth + size * 0.56, blockHeight, size * 0.26);
    context.fill();
  }
  context.globalAlpha = alpha;
  if (subtitle.motion === "reveal") {
    context.beginPath();
    context.rect(left - size, top - size, (textWidth + size * 2) * Math.min(1, ramp * 1.05), blockHeight + size * 2);
    context.clip();
  }
  if (subtitle.shadow) { context.shadowColor = subtitle.shadowColor ?? "#000b"; context.shadowBlur = size * (subtitle.shadowBlur ?? 0.28); context.shadowOffsetY = size * 0.1; }
  context.textAlign = style.align;
  context.textBaseline = "middle";
  context.fillStyle = subtitle.color;
  context.strokeStyle = "#101412";
  context.lineWidth = size * (subtitle.outlineWidth ?? 0.10);
  context.lineJoin = "round";
  const totalWords = lines.reduce((sum, line) => sum + line.split(" ").length, 0);
  const matched = words?.length === totalWords && words.map((word) => word.text.replace(/[^\p{L}\p{M}\p{N}]/gu, "")).join(" ") ===
    lines.join(" ").split(" ").map((word) => word.replace(/[^\p{L}\p{M}\p{N}]/gu, "")).join(" ");
  const highlighted = matched ? (words?.findIndex((word) => sceneTime >= word.start && sceneTime < word.end) ?? -1) :
    Math.min(totalWords - 1, Math.floor(elapsed / duration * totalWords));
  let wordNumber = 0;
  lines.forEach((line, lineIndex) => {
    const y = top + size * 0.4 + lineHeight * (lineIndex + 0.5);
    const emphasis = subtitle.accentLines && lineIndex % 2 === 1;
    context.font = subtitleFont(emphasis && subtitle.accentFont ? { ...style, font: subtitle.accentFont } : style, size);
    if (subtitle.outline) context.strokeText(line, x, y, textWidth);
    context.fillStyle = emphasis ? subtitle.accentColor ?? style.accent : subtitle.color;
    context.fillText(line, x, y, textWidth);
    if (subtitle.motion !== "highlight") return;
    const words = line.split(" ");
    const lineWidth = context.measureText(line).width;
    const scale = Math.min(1, textWidth / lineWidth);
    const target = highlighted - wordNumber;
    wordNumber += words.length;
    if (target < 0 || target >= words.length) return;
    const prefix = target ? words.slice(0, target).join(" ") + " " : "";
    const originX = style.align === "left" ? x : style.align === "right" ? x - lineWidth * scale : x - lineWidth * scale / 2;
    context.save();
    context.translate(originX + context.measureText(prefix).width * scale, y);
    context.scale(scale, 1);
    context.textAlign = "left";
    context.fillStyle = subtitle.accentColor ?? style.accent;
    context.fillText(words[target], 0, 0);
    context.restore();
  });
  context.restore();
}

const mp4Types = ["video/mp4;codecs=avc1.420034,mp4a.40.2", "video/mp4"];
const webmTypes = ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus"];

class VideoEncodingError extends Error {}

export function prepareReelFonts(scenes: Scene[], style: ReelStyle) {
  const styles = [style, ...scenes.flatMap((scene) => sceneCues(scene).map((cue) => cueStyle(style, cue.style)))];
  const fonts = new Map<string, { family: string; weight: number }>();
  for (const variant of styles) {
    const weight = variant.subtitle?.weight ?? 700;
    for (const family of [variant.font, variant.subtitle?.accentFont, variant.subtitle?.englishFont, "Noto Sans Devanagari"]) {
      if (family) fonts.set(`${family}:${weight}`, { family, weight });
    }
  }
  return Promise.all([...fonts.values()].map(({ family, weight }) => prepareMarathiFont(family, weight)));
}

function verifyVideo(blob: Blob, width: number, height: number, duration: number, signal: AbortSignal) {
  const video = document.createElement("video");
  const url = URL.createObjectURL(blob);
  return new Promise<void>((resolve, reject) => {
    const finish = (error?: unknown) => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.onseeked = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      if (error) reject(error);
      else resolve();
    };
    const failed = () => finish(new VideoEncodingError("Encoder ने वाचता येईल असा video तयार केला नाही."));
    const abort = () => finish(signal.reason);
    const timeout = window.setTimeout(failed, 4_000);
    video.preload = "metadata";
    const lengthOK = (seconds: number) => Number.isFinite(seconds) && seconds >= duration - Math.min(0.6, duration * 0.23);
    video.onloadedmetadata = () => {
      if (video.videoWidth !== width || video.videoHeight !== height) { failed(); return; }
      if (Number.isFinite(video.duration)) { if (lengthOK(video.duration)) finish(); else failed(); return; }
      video.onseeked = () => { if (lengthOK(Number.isFinite(video.duration) ? video.duration : video.currentTime)) finish(); else failed(); };
      video.currentTime = duration + 2;
    };
    video.onerror = failed;
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    else video.src = url;
  });
}

type ExportOptions = ReelAudio & {
  scenes: Scene[];
  style: ReelStyle;
  width: 720 | 1080 | 2160;
  signal: AbortSignal;
  onProgress: (value: number) => void;
};

export async function renderReel(options: ExportOptions) {
  if (typeof MediaRecorder === "undefined") throw new Error("या browser मध्ये offline video export उपलब्ध नाही.");
  const formats = [mp4Types, webmTypes].flatMap((types) => {
    const supported = types.find((format) => MediaRecorder.isTypeSupported(format));
    return supported ? [supported] : [];
  });
  if (!formats.length) throw new Error("या browser मध्ये MP4 किंवा WebM encoder उपलब्ध नाही.");
  for (const [index, format] of formats.entries()) {
    try {
      return await encodeReel(options, format);
    } catch (error) {
      if (!(error instanceof VideoEncodingError) || index === formats.length - 1) throw error;
      options.signal.throwIfAborted();
      options.onProgress(0);
    }
  }
  throw new VideoEncodingError("Video export पूर्ण झाला नाही.");
}

export function clipTime(visual: HTMLVideoElement, position: number) {
  return Number.isFinite(visual.duration) ? Math.min(position, Math.max(0, visual.duration - 0.04)) : position;
}

export function seekReelVideo(video: HTMLVideoElement, time: number, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!video.seeking && Math.abs(video.currentTime - time) < 0.002) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", ready);
      video.removeEventListener("error", failed);
      signal.removeEventListener("abort", abort);
    };
    const ready = () => { cleanup(); resolve(); };
    const failed = () => { cleanup(); reject(new Error("Video मधील अपेक्षित frame उघडता आली नाही.")); };
    const abort = () => { cleanup(); reject(signal.reason); };
    const timer = window.setTimeout(failed, 5000);
    video.addEventListener("seeked", ready, { once: true });
    video.addEventListener("error", failed, { once: true });
    signal.addEventListener("abort", abort, { once: true });
    try { video.currentTime = time; }
    catch { failed(); }
  });
}

async function encodeReel(options: ExportOptions, mimeType: string) {
  const { scenes, style, width, signal, onProgress } = options;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width * 16 / 9;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context || !canvas.captureStream) throw new Error("या browser मध्ये canvas encoder उपलब्ध नाही.");
  const cleanups: Array<() => void> = [];
  const { starts: timestamps, duration } = reelTimings(scenes);
  if (!duration || duration > 90) throw new Error("Video ची एकूण लांबी 1 ते 90 सेकंद ठेवा.");
  let audio: AudioContext | undefined;
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  try {
    // Resume audio while the Export button still provides user activation.
    if (hasReelAudio(options, scenes)) {
      audio = new AudioContext();
      await audio.resume();
    }
    const [, visuals, logo, clips] = await Promise.all([
      prepareReelFonts(scenes, style),
      Promise.all(scenes.map(async (scene) => {
        const visual = await loadReelVisual(scene.media, cleanups, signal);
        if (visual instanceof HTMLVideoElement && scene.start > 0) {
          await seekReelVideo(visual, clipTime(visual, scene.start), signal);
        }
        return visual;
      })),
      loadReelVisual(style.logo?.file, cleanups, signal),
      audio ? prepareReelAudio(audio, scenes, options) : Promise.resolve([]),
    ]);
    const destination = audio?.createMediaStreamDestination();
    signal.throwIfAborted();
    stream = canvas.captureStream(30);
    destination?.stream.getAudioTracks().forEach((track) => stream?.addTrack(track));
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: width === 2160 ? 26_000_000 : width === 1080 ? 9_000_000 : 5_000_000, audioBitsPerSecond: 128_000 });
    } catch {
      throw new VideoEncodingError("Video encoder सुरू झाला नाही.");
    }
    const activeRecorder = recorder;
    const chunks: Blob[] = [];
    const recorded = new Promise<Blob>((resolve, reject) => {
      activeRecorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      activeRecorder.onstop = () => resolve(new Blob(chunks, { type: activeRecorder.mimeType }));
      activeRecorder.onerror = () => reject(new VideoEncodingError("Video encoder थांबला. कमी resolution वापरून पहा."));
    });
    const stopOnAbort = () => { if (activeRecorder.state !== "inactive") activeRecorder.stop(); };
    signal.addEventListener("abort", stopOnAbort, { once: true });
    cleanups.push(() => signal.removeEventListener("abort", stopOnAbort));
    const initial = visuals[0];
    drawScene(context, scenes[0], style, 0, 0, initial, logo);
    try {
      activeRecorder.start(500);
    } catch {
      throw new VideoEncodingError("Video recording सुरू झाली नाही.");
    }
    const videoTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
    videoTrack.requestFrame?.();
    const began = performance.now();
    if (audio && destination) {
      cleanups.push(playReelAudio(audio, destination, clips));
    }
    const animate = new Promise<void>((resolve, reject) => {
      let frameId = 0;
      let current = -1;
      let progress = -1;
      const stop = () => { cancelAnimationFrame(frameId); resolve(); };
      cleanups.push(stop);
      signal.addEventListener("abort", stop, { once: true });
      cleanups.push(() => signal.removeEventListener("abort", stop));
      const frame = (now: number) => {
        const elapsed = (now - began) / 1000;
        if (elapsed >= duration || signal.aborted) { resolve(); return; }
        let index = current < 0 ? 0 : current;
        while (index + 1 < timestamps.length && elapsed >= timestamps[index + 1]) index++;
        const scene = scenes[index];
        const visual = visuals[index];
        if (index !== current) {
          const prior = visuals[current];
          if (prior instanceof HTMLVideoElement) prior.pause();
          if (visual instanceof HTMLVideoElement) {
            void visual.play().catch(() => { /* The scene can still use the loaded frame. */ });
          }
          current = index;
        }
        try { drawScene(context, scene, style, elapsed - timestamps[index], index, visual, logo); }
        catch (error) { reject(error); return; }
        if (elapsed - timestamps[index] < 0.04) videoTrack.requestFrame?.();
        const nextProgress = Math.floor(elapsed / duration * 100);
        if (progress !== nextProgress) { progress = nextProgress; onProgress(progress); }
        frameId = requestAnimationFrame(frame);
      };
      frameId = requestAnimationFrame(frame);
    });
    await Promise.race([animate, recorded]);
    if (activeRecorder.state !== "inactive") activeRecorder.stop();
    const blob = await recorded;
    signal.throwIfAborted();
    if (!blob.size) throw new VideoEncodingError("Video file तयार झाली नाही.");
    await verifyVideo(blob, width, canvas.height, duration, signal);
    onProgress(100);
    return { blob, extension: blob.type.startsWith("video/mp4") ? "mp4" : "webm" };
  } finally {
    if (recorder && recorder.state !== "inactive") recorder.stop();
    stream?.getTracks().forEach((track) => track.stop());
    cleanups.forEach((cleanup) => cleanup());
    if (audio && audio.state !== "closed") await audio.close();
  }
}
