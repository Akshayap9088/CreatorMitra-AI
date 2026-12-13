import type { Scene } from "./reel";
import { filterVoice } from "./voiceFilters";
import type { VoiceFilters } from "./voiceFilters";

export type Sound = "click" | "chime" | "impact";
export type AudioTrack = {
  id: string;
  label: string;
  start: number;
  gain: number;
  trim: number;
  end?: number;
  muted?: boolean;
  file?: File;
  sound?: Sound;
  voice?: boolean;
};

export type ReelAudio = {
  narration: Map<string, Blob>;
  voice?: File;
  music?: File;
  musicVolume: number;
  tracks?: AudioTrack[];
  voiceFilters?: VoiceFilters;
};

type Clip = { data: AudioBuffer; start: number; length: number; volume: number; loop?: boolean; fit?: boolean; trim?: number };

const decoded = new WeakMap<Blob, Promise<AudioBuffer>>();
function decode(context: AudioContext, source: Blob) {
  const cached = decoded.get(source);
  if (cached) return cached;
  const pending = source.arrayBuffer().then((bytes) => context.decodeAudioData(bytes)).catch(() => {
    decoded.delete(source);
    throw new Error(source instanceof File ? `Audio file उघडता आली नाही: ${source.name}` : "Voice-over audio उघडता आला नाही.");
  });
  decoded.set(source, pending);
  return pending;
}

const filtered = new WeakMap<Blob, { key: string; audio: Promise<AudioBuffer> }>();
export function decodeVoice(context: AudioContext, source: Blob, settings?: VoiceFilters) {
  if (!settings || (!settings.noise && !settings.level && settings.tone === "natural")) return decode(context, source);
  const key = `${settings.tone}:${settings.noise}:${settings.level}`;
  const cached = filtered.get(source);
  if (cached?.key === key) return cached.audio;
  const audio = decode(context, source).then((data) => filterVoice(data, settings)).catch((error) => {
    if (filtered.get(source)?.audio === audio) filtered.delete(source);
    throw error;
  });
  filtered.set(source, { key, audio });
  return audio;
}

function effectAudio(context: AudioContext, effect: Sound) {
  const length = effect === "click" ? 0.09 : effect === "chime" ? 0.55 : 0.35;
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * length), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) {
    const time = index / context.sampleRate;
    const fade = Math.min(1, time / 0.005) * Math.exp(-time / (length / 4));
    const tone = effect === "click" ? Math.sin(time * 2 * Math.PI * 740) :
      effect === "impact" ? Math.sin(2 * Math.PI * (80 * time + 160 * time * Math.exp(-time * 12))) :
        Math.sin(time * 2 * Math.PI * 660) + 0.5 * Math.sin(time * 2 * Math.PI * 990);
    samples[index] = fade * tone * 0.34;
  }
  return buffer;
}

export function hasReelAudio(audio: ReelAudio, scenes: Scene[] = []) {
  return Boolean(audio.voice || audio.music || audio.narration.size || audio.tracks?.some((track) => !track.muted && (track.sound || track.file)) ||
    scenes.some((scene) => scene.sourceVolume && scene.media?.type.startsWith("video/")));
}

export async function prepareReelAudio(context: AudioContext, scenes: Scene[], options: ReelAudio): Promise<Clip[]> {
  let length = 0;
  const starts = scenes.map((scene) => {
    const start = length;
    length += scene.seconds;
    return start;
  });
  const clips: Promise<Clip | undefined>[] = [];
  if (options.voice) clips.push(decodeVoice(context, options.voice, options.voiceFilters).then((data) => ({ data, start: 0, length, volume: 1 })));
  if (options.music) clips.push(decode(context, options.music).then((data) => ({ data, start: 0, length, volume: options.musicVolume, loop: true })));
  if (!options.voice) scenes.forEach((scene, index) => {
    const voice = options.narration.get(scene.id);
    if (voice) clips.push(decodeVoice(context, voice, options.voiceFilters).then((data) => ({ data, start: starts[index], length: scene.seconds, volume: 1, fit: true })));
  });
  scenes.forEach((scene, index) => {
    if (scene.sourceVolume && scene.media?.type.startsWith("video/")) clips.push(decode(context, scene.media).then((data) => ({
      data, start: starts[index], length: scene.seconds, trim: scene.start, volume: scene.sourceVolume!,
    })).catch(() => undefined)); // Some source clips contain only video.
  });
  for (const track of options.tracks ?? []) {
    if (track.muted || track.start >= length || (!track.file && !track.sound)) continue;
    const sound = track.sound ? Promise.resolve(effectAudio(context, track.sound))
      : track.voice ? decodeVoice(context, track.file!, options.voiceFilters) : decode(context, track.file!);
    clips.push(sound.then((data) => ({
      data, start: track.start, trim: track.trim, volume: track.gain,
      length: Math.min(length - track.start, track.end === undefined ? data.duration : track.end, Math.max(0, data.duration - track.trim)),
    })));
  }
  return (await Promise.all(clips)).filter((clip): clip is Clip => Boolean(clip));
}

export function playReelAudio(context: AudioContext, destination: AudioNode, clips: Clip[], position = 0) {
  const base = context.currentTime;
  const nodes: AudioBufferSourceNode[] = [];
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 12;
  limiter.ratio.value = 6;
  limiter.connect(destination);
  for (const clip of clips) {
    const remaining = clip.start + clip.length - Math.max(position, clip.start);
    if (remaining <= 0 || clip.data.duration <= 0) continue;
    const speed = clip.fit ? Math.max(1, clip.data.duration / clip.length) : 1;
    const elapsed = Math.max(0, position - clip.start) * speed + (clip.trim ?? 0);
    const offset = clip.loop ? elapsed % clip.data.duration : elapsed;
    if (offset >= clip.data.duration) continue;
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = clip.volume;
    source.buffer = clip.data;
    source.loop = Boolean(clip.loop);
    source.playbackRate.value = speed;
    source.connect(gain).connect(limiter);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    const start = base + Math.max(0, clip.start - position);
    source.start(start, offset);
    source.stop(start + remaining);
    nodes.push(source);
  }
  return () => {
    nodes.forEach((source) => {
      try { source.stop(); } catch { /* The clip may already have ended. */ }
      source.disconnect();
    });
    limiter.disconnect();
  };
}
