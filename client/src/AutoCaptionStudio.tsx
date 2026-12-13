import { useEffect, useRef, useState } from "react";
import { captionsForScene, requestCaptions } from "./reelCaptions";
import type { Scene, SubtitleCue } from "./reel";

export default function AutoCaptionStudio({ scene, onVideo, onCaptions }: {
  scene?: Scene; onVideo: (file: File) => Promise<void>; onCaptions: (id: string, media: File, cues: SubtitleCue[]) => void;
}) {
  const [provider, setProvider] = useState("auto");
  const [language, setLanguage] = useState("mr");
  const [mode, setMode] = useState<"sentence" | "word" | "karaoke">("sentence");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController>();
  const video = scene?.media?.type.startsWith("video/") ? scene.media : undefined;
  useEffect(() => () => request.current?.abort(), []);

  async function generate() {
    if (!video || !scene || request.current) return;
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setStatus("आवाजातून captions तयार होत आहेत…");
    try {
      const result = await requestCaptions(video, provider, language, controller.signal);
      const cues = captionsForScene(result.segments, scene, mode);
      if (!cues.length) throw new Error("या clip मध्ये वापरता येण्यासारखे timed speech मिळाले नाही.");
      onCaptions(scene.id, video, cues);
      const words = cues.some((cue) => cue.words?.length);
      setStatus(`${cues.length} subtitle clips तयार झाले · ${words ? "शब्दांचे timestamps उपलब्ध" : "वाक्यांचे timestamps उपलब्ध"}.`);
    } catch (error) {
      setStatus(controller.signal.aborted ? "Auto captions थांबवले." : error instanceof Error ? error.message : "Auto captions तयार झाले नाहीत.");
    } finally {
      if (request.current === controller) { request.current = undefined; setBusy(false); }
    }
  }

  return <details id="marathi-auto-subtitles" className="tool-panel editor-details">
    <summary>Marathi AI Auto Subtitle &amp; Caption Studio</summary>
    <div className="tool-stack">
      <label className="field-stack">Auto subtitles साठी video<input type="file" accept="video/*" disabled={busy} onChange={(event) => {
        const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
        if (!file) return;
        setBusy(true); setStatus("");
        void onVideo(file).then(() => setStatus("Video timeline मध्ये तयार आहे.")).catch((error) => setStatus(error.message)).finally(() => setBusy(false));
      }} /></label>
      {video && <p>{video.name} · {scene?.seconds.toFixed(1)} s</p>}
      <div className="editor-grid">
        <label className="field-stack">Speech provider<select value={provider} disabled={busy} onChange={(event) => setProvider(event.target.value)}>
          <option value="auto">Configured provider</option><option value="sarvam">Sarvam · Marathi + English</option><option value="whisper">Whisper</option>
        </select></label>
        <label className="field-stack">Speech language<select value={language} disabled={busy} onChange={(event) => setLanguage(event.target.value)}><option value="mr">मराठी</option><option value="auto">आपोआप ओळखा</option></select></label>
        <label className="field-stack">Caption generation mode<select value={mode} disabled={busy} onChange={(event) => setMode(event.target.value as typeof mode)}>
          <option value="sentence">वाक्यनुसार</option><option value="word">प्रत्येक शब्दाचा clip</option><option value="karaoke">वाक्य + चालू शब्द highlight</option>
        </select></label>
      </div>
      <div className="tool-actions">
        <button type="button" className="primary-button" disabled={!video || busy} onClick={() => void generate()}>मराठी Auto Subtitles तयार करा</button>
        {busy && request.current && <button type="button" className="secondary-button" onClick={() => request.current?.abort()}>थांबवा</button>}
      </div>
      <p>ओळखीसाठी video server वर जातो आणि त्याचा audio निवडलेल्या provider ला पाठवला जातो. तयार clips निवडलेल्या scene मध्ये लागू होतात.</p>
      {status && <p role="status" className="tool-feedback">{status}</p>}
    </div>
  </details>;
}
