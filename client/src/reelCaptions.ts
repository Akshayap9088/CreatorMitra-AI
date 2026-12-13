import { cueStyle, defaultSubtitle, sceneCues } from "./reel";
import type { CaptionWord, ReelStyle, Scene, SubtitleCue } from "./reel";

export type SpeechResult = { text: string; srt: string; provider: string; segments: Array<CaptionWord & { words?: CaptionWord[] }> };

export async function requestCaptions(file: File, provider: string, language: string, signal: AbortSignal): Promise<SpeechResult> {
  const api = import.meta.env.VITE_API_BASE_URL ?? "";
  const form = new FormData(); form.append("video", file);
  const upload = await fetch(`${api}/api/videos`, { method: "POST", body: form, signal });
  const asset = await upload.json();
  if (!upload.ok || typeof asset.id !== "string") throw new Error(asset.error ?? "Video upload अयशस्वी.");
  const reply = await fetch(`${api}/api/videos/${encodeURIComponent(asset.id)}/transcribe`, { method: "POST", signal,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider, language }) });
  const data = await reply.json();
  if (!reply.ok || !Array.isArray(data.segments)) throw new Error(data.error ?? "Auto subtitles तयार झाले नाहीत.");
  return data;
}

export function captionsForScene(segments: SpeechResult["segments"], scene: Scene, mode: "sentence" | "word" | "karaoke") {
  const clipEnd = scene.start + scene.seconds;
  const clip = (item: CaptionWord) => ({ text: item.text.normalize("NFC"), start: Math.max(0, item.start - scene.start), end: Math.min(scene.seconds, item.end - scene.start) });
  return segments.filter((segment) => segment.start < clipEnd && segment.end > scene.start).flatMap((segment): SubtitleCue[] => {
    const words = (segment.words ?? []).filter((word) => word.start < clipEnd && word.end > scene.start).map(clip);
    if (mode === "word" && words.length) return words.map((word) => ({ ...word, id: crypto.randomUUID(), words: [word] }));
    return [{ ...clip(segment), id: crypto.randomUUID(), words,
      style: mode === "karaoke" ? { subtitle: { motion: "highlight", accentColor: "#ffdc3e" } } : undefined }];
  });
}

const clock = (seconds: number) => new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23);
function timelineCaptions(scenes: Scene[]) {
  let offset = 0;
  return scenes.flatMap((scene) => {
    const clips = sceneCues(scene).map((cue) => ({ ...cue, start: cue.start + offset, end: cue.end + offset }));
    offset += scene.seconds;
    return clips;
  });
}

export function toVtt(scenes: Scene[]) {
  return "WEBVTT\n\n" + timelineCaptions(scenes).map((cue) => `${clock(cue.start)} --> ${clock(cue.end)}\n${cue.text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;")}\n`).join("\n");
}

export function toAss(scenes: Scene[], style: ReelStyle) {
  const color = (hex: string) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`;
  const time = (seconds: number) => clock(seconds).slice(1, 11);
  const text = (value: string) => value.replace(/[{}\\]/gu, "").replace(/\r?\n/gu, "\\N");
  const lines = timelineCaptions(scenes).map((cue) => {
    const full = cueStyle(style, cue.style);
    const look = full.subtitle ?? defaultSubtitle;
    const align = full.align === "left" ? 1 : full.align === "right" ? 3 : 2;
    const pos = full.position === "top" ? 0.14 : full.position === "center" ? 0.5 : 0.76;
    const px = Math.round(720 * (full.x ?? (align === 1 ? 0.1 : align === 3 ? 0.9 : 0.5)));
    const py = Math.round(1280 * (full.y ?? pos));
    const family = full.font.replace(/[{},\\\r\n]/gu, "");
    const value = cue.text.split(/\r?\n/u).map((line, index) => index % 2 && look.accentLines
      ? `{\\c${color(look.accentColor ?? full.accent)}}${text(line)}` : `{\\c${color(look.color)}}${text(line)}`).join("\\N");
    return `Dialogue: 0,${time(cue.start)},${time(cue.end)},Default,,0,0,0,,{\\an${align + 3}\\pos(${px},${py})\\fn${family}\\fs${full.size}\\b${look.weight === 700 ? 1 : 0}\\bord${look.outline ? Math.round(full.size * (look.outlineWidth ?? 0.1)) : 0}\\shad${look.shadow ? 2 : 0}}${value}`;
  });
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: 720\nPlayResY: 1280\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Noto Sans Devanagari,44,&H00FFFFFF,&H0000FFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,0,5,24,24,24,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${lines.join("\n")}\n`;
}
