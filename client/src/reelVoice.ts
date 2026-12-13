import speechWorkerUrl from "./speech.worker?worker&url";
import binaryUrl from "espeak-ng/dist/espeak-ng.wasm?url";
import type { Scene } from "./reel";

export async function requestClonedSpeech(workspace: string, handle: string, text: string, accessCode: string, signal: AbortSignal) {
  if (!accessCode.trim()) throw new Error("ElevenLabs आवाजासाठी Server access code द्या.");
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? ""}/api/advanced/voice-clone/speech`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessCode.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ workspace, handle, text }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(65_000)]),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(error.error || "जतन केलेल्या आवाजाचे narration तयार झाले नाही.");
  }
  const audio = await response.blob();
  if (!audio.size || !audio.type.startsWith("audio/")) throw new Error("ElevenLabs कडून audio मिळाला नाही.");
  return audio;
}

export function generateReelVoice(scenes: Pick<Scene, "id" | "caption">[], language: "mr" | "hi" | "en", signal: AbortSignal, speed = 145) {
  return new Promise<Map<string, Blob>>((resolve, reject) => {
    const worker = new Worker(speechWorkerUrl, { type: "module" });
    const stop = () => {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => { stop(); reject(signal.reason); };
    const timer = window.setTimeout(() => {
      stop();
      reject(new Error("Offline आवाज तयार होण्यास जास्त वेळ लागला."));
    }, 60_000);
    worker.onmessage = ({ data }: MessageEvent<{ error?: string; clips?: { id: string; wav: ArrayBuffer }[] }>) => {
      stop();
      if (data.error || !data.clips) reject(new Error(data.error || "आवाज तयार करता आला नाही."));
      else resolve(new Map(data.clips.map(({ id, wav }) => [id, new Blob([wav], { type: "audio/wav" })])));
    };
    worker.onerror = () => {
      stop();
      reject(new Error("Offline voice engine उघडला नाही. पहिल्यांदा online उघडून पुन्हा प्रयत्न करा."));
    };
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) { abort(); return; }
    worker.postMessage({ binary: new URL(binaryUrl, location.href).href, language, speed, lines: scenes.map(({ id, caption }) => ({ id, caption })) });
  });
}
