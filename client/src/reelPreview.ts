import { clipTime, drawScene, loadReelVisual } from "./reel";
import type { ReelStyle, Scene, Visual } from "./reel";

type MediaEntry = { visual?: Visual; ready: boolean; error?: string; close: () => void };

export function createReelPreview(canvas: HTMLCanvasElement, onReady: () => void) {
  const context = canvas.getContext("2d", { alpha: false });
  const files = new Map<File, MediaEntry>();
  let currentVideo: HTMLVideoElement | undefined;
  let currentScene = "";

  function media(file: File | undefined) {
    if (!file) return undefined;
    const prior = files.get(file);
    if (prior) return prior;
    const controller = new AbortController();
    const cleanup: Array<() => void> = [];
    const entry: MediaEntry = { ready: false, close: () => {
      controller.abort();
      cleanup.forEach((stop) => stop());
    } };
    files.set(file, entry);
    void loadReelVisual(file, cleanup, controller.signal).then((visual) => {
      entry.visual = visual;
      if (visual instanceof HTMLVideoElement) {
        const events = ["loadeddata", "canplay", "seeked"];
        events.forEach((event) => visual.addEventListener(event, onReady));
        const frame = visual.requestVideoFrameCallback?.(() => onReady());
        cleanup.push(() => {
          events.forEach((event) => visual.removeEventListener(event, onReady));
          if (frame !== undefined) visual.cancelVideoFrameCallback(frame);
        });
      }
    }).catch((error) => { if (!controller.signal.aborted) entry.error = String(error.message); })
      .finally(() => { if (!controller.signal.aborted) { entry.ready = true; onReady(); } });
    return entry;
  }

  function render(scene: Scene, next: Scene | undefined, style: ReelStyle, time: number, index: number, playing: boolean) {
    if (!context) return;
    const wanted = new Set([scene.media, next?.media, style.logo?.file]);
    for (const [file, entry] of files) {
      if (!wanted.has(file)) { entry.close(); files.delete(file); }
    }
    const layer = media(scene.media);
    const logo = media(style.logo?.file);
    media(next?.media);
    const visual = layer?.visual;
    const video = visual instanceof HTMLVideoElement ? visual : undefined;
    const changed = currentScene !== scene.id || currentVideo !== video;
    if (changed) currentVideo?.pause();
    currentScene = scene.id;
    currentVideo = video;
    if (video) {
      const position = clipTime(video, scene.start + time);
      const drift = Math.abs(video.currentTime - position);
      if (!video.seeking && (changed && drift > 0.02 || (!playing && drift > 0.002) || (playing && drift > 0.32))) video.currentTime = position;
      if (playing && video.paused && !video.ended && !video.seeking) void video.play().catch(() => undefined);
      if (!playing && !video.paused) video.pause();
    }
    const elapsed = !playing && scene.effect === "fade" && time === 0 ? 0.29 : time;
    drawScene(context, scene, style, Math.min(elapsed, Math.max(0, scene.seconds - 0.001)), index, visual, logo?.visual);
    return { error: layer?.error || logo?.error, loading: Boolean((layer && !layer.ready) || (logo && !logo.ready)),
      logoAspect: logo?.visual instanceof HTMLImageElement && logo.visual.naturalHeight ? logo.visual.naturalWidth / logo.visual.naturalHeight : 0 };
  }

  return {
    render,
    pause: () => currentVideo?.pause(),
    close: () => {
      currentVideo?.pause();
      files.forEach((entry) => entry.close());
      files.clear();
    },
  };
}

export async function inspectSceneVisual(file: File, signal: AbortSignal) {
  const cleanups: Array<() => void> = [];
  try {
    const visual = await loadReelVisual(file, cleanups, signal);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!visual || !context) throw new Error("Visual check उपलब्ध नाही.");
    const width = visual instanceof HTMLVideoElement ? visual.videoWidth : visual.naturalWidth;
    const height = visual instanceof HTMLVideoElement ? visual.videoHeight : visual.naturalHeight;
    context.drawImage(visual, 0, 0, 32, 32);
    const colors = context.getImageData(0, 0, 32, 32).data;
    let luminance = 0;
    let counted = 0;
    for (let index = 0; index < colors.length; index += 4) {
      if (colors[index + 3] < 10) continue;
      luminance += 0.2126 * colors[index] + 0.7152 * colors[index + 1] + 0.0722 * colors[index + 2];
      counted++;
    }
    const brightness = counted ? luminance / (counted * 255) : 0.5;
    const exposure = brightness < 0.32 ? 0.16 : brightness > 0.77 ? -0.12 : 0;
    return { width, height, brightness, exposure };
  } finally { cleanups.forEach((cleanup) => cleanup()); }
}
