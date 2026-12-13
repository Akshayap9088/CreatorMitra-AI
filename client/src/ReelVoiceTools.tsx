import { useEffect, useRef, useState } from "react";
import { decodeVoice } from "./reelAudio";
import type { ReelProject } from "./reelProject";
import type { VoiceFilters } from "./voiceFilters";

const api = `${import.meta.env.VITE_API_BASE_URL ?? ""}/api/advanced/voice-clone`;
const recordingLimit = 90;

export default function ReelVoiceTools({ settings, voice, synthetic, onSettings, onVoice, onRemove, onDuplicate, onDeleteSynthetic, onRecording, workspace, script, clone, onClone, token, setToken }: {
  settings: VoiceFilters;
  voice?: File;
  synthetic?: Blob;
  onSettings: (value: VoiceFilters) => void;
  onVoice: (file: File) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onDeleteSynthetic: () => void;
  onRecording: (active: boolean) => void;
  workspace: string;
  script: string;
  clone?: ReelProject["voiceClone"];
  onClone: (value: ReelProject["voiceClone"]) => void;
  token: string;
  setToken: (value: string) => void;
}) {
  const [recordState, setRecordState] = useState<"idle" | "starting" | "recording" | "finishing">("idle");
  const [seconds, setSeconds] = useState(0);
  const [recorded, setRecorded] = useState<{ file: File; url: string }>();
  const [message, setMessage] = useState("");
  const [listening, setListening] = useState(false);
  const [sample, setSample] = useState<File>();
  const [consent, setConsent] = useState(false);
  const [onlineTask, setOnlineTask] = useState(false);
  const [cloneText, setCloneText] = useState<string>();
  const stream = useRef<MediaStream>();
  const recorder = useRef<MediaRecorder>();
  const timer = useRef<number>();
  const preview = useRef<AudioContext>();
  const network = useRef<AbortController>();
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (recorder.current) {
        recorder.current.onstop = null;
        recorder.current.onerror = null;
        if (recorder.current.state !== "inactive") recorder.current.stop();
      }
      window.clearInterval(timer.current);
      stream.current?.getTracks().forEach((track) => track.stop());
      network.current?.abort();
      onRecording(false);
    };
  }, [onRecording]);
  useEffect(() => () => { if (recorded) URL.revokeObjectURL(recorded.url); }, [recorded]);
  useEffect(() => {
    setListening(false);
    return () => {
      const context = preview.current;
      preview.current = undefined;
      if (context && context.state !== "closed") void context.close().catch(() => undefined);
    };
  }, [voice, synthetic, settings.tone, settings.noise, settings.level]);

  async function listen() {
    if (preview.current) {
      const context = preview.current;
      preview.current = undefined;
      void context.close().catch(() => undefined);
      setListening(false);
      return;
    }
    const audio = voice ?? synthetic;
    if (!audio) return;
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      preview.current = context;
      setListening(true);
      await context.resume();
      const buffer = await decodeVoice(context, audio, settings);
      if (preview.current !== context) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        if (!context || preview.current !== context) return;
        preview.current = undefined;
        setListening(false);
        void context.close().catch(() => undefined);
      };
      source.start();
    } catch {
      if (preview.current !== context) return;
      preview.current = undefined;
      if (context && context.state !== "closed") void context.close().catch(() => undefined);
      if (active.current) {
        setListening(false);
        setMessage("Voice-over preview ऐकता आला नाही.");
      }
    }
  }

  function releaseMic() {
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = undefined;
    recorder.current = undefined;
    setRecordState("idle");
    onRecording(false);
  }

  function stopRecording() {
    if (recorder.current?.state !== "recording") return;
    setRecordState("finishing");
    window.clearInterval(timer.current);
    recorder.current.stop();
  }

  async function record() {
    if (recordState !== "idle") return;
    if (preview.current) await listen();
    if (!active.current) return;
    setMessage("");
    setRecordState("starting");
    onRecording(true);
    try {
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: settings.noise, noiseSuppression: settings.noise, autoGainControl: settings.level },
      });
      if (!active.current) { mic.getTracks().forEach((track) => track.stop()); return; }
      stream.current = mic;
      const preferred = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((mime) => MediaRecorder.isTypeSupported(mime));
      const capture = new MediaRecorder(mic, preferred ? { mimeType: preferred } : undefined);
      recorder.current = capture;
      const chunks: Blob[] = [];
      capture.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      capture.onerror = () => {
        capture.onstop = null;
        releaseMic();
        setMessage("Recording पूर्ण झाली नाही. पुन्हा प्रयत्न करा.");
      };
      capture.onstop = () => {
        const type = (capture.mimeType || chunks[0]?.type || "audio/webm").split(";")[0];
        const extension = type === "audio/mp4" ? "m4a" : type === "audio/ogg" ? "ogg" : "webm";
        const file = new File(chunks, `reel-recording.${extension}`, { type });
        releaseMic();
        if (file.size) setRecorded({ file, url: URL.createObjectURL(file) });
        else setMessage("Recording रिकामी आहे. मायक्रोफोन तपासा.");
      };
      capture.start(250);
      setRecordState("recording");
      setSeconds(0);
      const started = performance.now();
      timer.current = window.setInterval(() => {
        const elapsed = Math.floor((performance.now() - started) / 1000);
        setSeconds(Math.min(recordingLimit, elapsed));
        if (elapsed >= recordingLimit) stopRecording();
      }, 250);
    } catch {
      if (!active.current) return;
      releaseMic();
      setMessage("मायक्रोफोन सुरू झाला नाही. Browser मधील microphone permission तपासा.");
    }
  }

  async function runClone(method: "create" | "speech" | "delete") {
    if (network.current || !token.trim()) return;
    if (method === "create" && (!sample || !consent)) return;
    const controller = new AbortController();
    network.current = controller;
    setOnlineTask(true);
    onRecording(true);
    setMessage("");
    try {
      const headers = new Headers({ Authorization: `Bearer ${token.trim()}` });
      let body: FormData | string;
      if (method === "create" && sample) {
        body = new FormData();
        body.set("workspace", workspace);
        body.set("consent", "true");
        body.set("sample", sample);
      } else {
        headers.set("Content-Type", "application/json");
        body = JSON.stringify({ workspace, handle: clone?.handle, text: (cloneText ?? script).trim() });
      }
      const response = await fetch(method === "speech" ? `${api}/speech` : api, {
        method: method === "delete" ? "DELETE" : "POST", headers, body,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(65_000)]),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(error.error || "Voice clone विनंती पूर्ण झाली नाही.");
      }
      if (!active.current) return;
      if (method === "create") {
        const result = await response.json() as NonNullable<ReelProject["voiceClone"]>;
        if (!active.current) return;
        onClone(result);
        setSample(undefined);
        setConsent(false);
        setMessage("Voice clone तयार झाला.");
      } else if (method === "speech") {
        const audio = await response.blob();
        if (!active.current) return;
        if (!audio.size || !audio.type.startsWith("audio/")) throw new Error("Clone audio मिळाला नाही.");
        onVoice(new File([audio], "cloned-voice.mp3", { type: audio.type }));
        setMessage("Cloned voice-over Reel मध्ये लावला.");
      } else {
        onClone(undefined);
        setMessage("Voice clone ElevenLabs मधून काढला.");
      }
    } catch (error) {
      if (active.current) setMessage(error instanceof Error ? error.message : "Voice clone विनंती पूर्ण झाली नाही.");
    } finally {
      network.current = undefined;
      if (active.current) {
        setOnlineTask(false);
        onRecording(false);
      }
    }
  }

  function useSample(file: File) {
    setConsent(false);
    if (file.size && file.size <= 15 * 1024 * 1024) {
      setSample(file);
      setMessage("");
    } else {
      setSample(undefined);
      setMessage("15 MB पर्यंतचा audio नमुना निवडा.");
    }
  }

  const busy = recordState !== "idle" || onlineTask;
  const words = cloneText ?? script;
  return <div className="tool-stack">
    <div className="editor-grid">
      <label className="field-stack">Voice tone<select value={settings.tone} disabled={busy}
        onChange={(event) => onSettings({ ...settings, tone: event.target.value as VoiceFilters["tone"] })}>
        <option value="natural">Natural</option><option value="warm">Warm</option><option value="clear">Clear</option><option value="radio">Radio</option>
      </select></label>
      <label className="inline-check"><input type="checkbox" checked={settings.noise} disabled={busy}
        onChange={(event) => onSettings({ ...settings, noise: event.target.checked })} /> Noise reduction</label>
      <label className="inline-check"><input type="checkbox" checked={settings.level} disabled={busy}
        onChange={(event) => onSettings({ ...settings, level: event.target.checked })} /> आवाजाची पातळी समान करा</label>
    </div>
    <div className="tool-actions">
      {recordState === "recording"
        ? <button type="button" className="primary-button" onClick={stopRecording}>Recording थांबवा · {seconds}s / {recordingLimit}s</button>
        : <button type="button" className="secondary-button" disabled={busy} onClick={() => void record()}>{recordState === "starting" ? "मायक्रोफोन जोडत आहे…" : "Voice-over रेकॉर्ड करा"}</button>}
      {(voice || synthetic) && <button type="button" className="secondary-button" disabled={busy} onClick={() => void listen()}>{listening ? "Preview थांबवा" : "Filters सह आवाज ऐका"}</button>}
      {voice && <><span className="file-name">{voice.name}</span>
        <button type="button" className="secondary-button" disabled={busy} onClick={onDuplicate}>Voice clip ची प्रत timeline मध्ये जोडा</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={onRemove}>Voice-over काढा</button></>}
      {synthetic && <button type="button" className="secondary-button" disabled={busy} onClick={onDeleteSynthetic}>Synthetic आवाज काढा</button>}
    </div>
    {recorded && <div className="tool-stack">
      <audio className="audio-preview" controls src={recorded.url} aria-label="नवीन recording ऐका" />
      <div className="tool-actions">
        <button type="button" className="primary-button" disabled={busy} onClick={() => { onVoice(recorded.file); setRecorded(undefined); setMessage("Recording Reel मध्ये लावली."); }}>Recording Reel मध्ये लावा</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => setRecorded(undefined)}>Recording रद्द करा</button>
      </div>
    </div>}
    <details className="fact-details"><summary>Voice clone · ElevenLabs</summary>
      <div className="tool-stack">
        <label className="field-stack">Server access code<input type="password" value={token} disabled={busy} autoComplete="off" onChange={(event) => setToken(event.target.value)} /></label>
        {clone ? <>
          {clone.requiresVerification && <p>ElevenLabs account मध्ये voice verification पूर्ण करा.</p>}
          <label className="field-stack">Clone ने बोलायचा मजकूर<textarea rows={3} value={words} maxLength={2500} disabled={busy} onChange={(event) => setCloneText(event.target.value)} /></label>
          <div className="tool-actions">
            <button type="button" className="primary-button" disabled={busy || !token.trim() || !words.trim() || words.length > 2500} onClick={() => void runClone("speech")}>Clone voice Reel मध्ये लावा</button>
            <button type="button" className="secondary-button" disabled={busy || !token.trim()} onClick={() => void runClone("delete")}>Online voice clone काढा</button>
          </div>
        </> : <>
          <p>स्वतःच्या किंवा परवानगी असलेल्या आवाजाचा नमुना ElevenLabs कडे पाठवला जाईल.</p>
          <label className="field-stack">Voice clone नमुना<input type="file" accept="audio/*" disabled={busy} onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) useSample(file);
            event.currentTarget.value = "";
          }} /></label>
          {(recorded || voice) && <button type="button" className="secondary-button" disabled={busy} onClick={() => {
            const candidate = recorded?.file ?? voice;
            if (candidate) useSample(candidate);
          }}>{recorded ? "ही recording नमुना म्हणून वापरा" : "सध्याचा voice-over नमुना म्हणून वापरा"}</button>}
          {sample && <span className="file-name">{sample.name}</span>}
          <label className="inline-check"><input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} /> मला हा आवाज clone करून वापरण्याची परवानगी आहे</label>
          <button type="button" className="primary-button" disabled={busy || !token.trim() || !sample || !consent} onClick={() => void runClone("create")}>Voice clone तयार करा</button>
        </>}
        {onlineTask && <p role="status">ElevenLabs विनंती चालू आहे…</p>}
      </div>
    </details>
    {message && <p className="tool-feedback" role="status">{message}</p>}
  </div>;
}
