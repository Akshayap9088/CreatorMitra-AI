import { useEffect, useRef, useState } from "react";
import type { Scene } from "./reel";
import { downloadBlob } from "./reel";
import { paintSceneArt, suggestSceneArt } from "./reelArt";
import type { SceneMood, VisualTheme } from "./reelArt";
import { inspectSceneVisual } from "./reelPreview";

const api = `${import.meta.env.VITE_API_BASE_URL ?? ""}/api/advanced`;
const moods: Record<SceneMood, string> = { neutral: "नैसर्गिक", warm: "उबदार", calm: "शांत", bold: "उत्साही" };
const themes: Record<VisualTheme, string> = { food: "खाद्य", fort: "किल्ला / निसर्ग", vlog: "व्लॉग", story: "प्रेरणादायी" };
type Pin = { id: string; title: string; link: string; thumbnail?: string };

export function safePin(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !/^(?:[a-z]{2,3}\.)?pinterest\.(?:com|co\.uk|ca|in|com\.au)$|^pin\.it$/u.test(url.hostname)) return undefined;
    return url.href;
  } catch { return undefined; }
}

export default function SceneVisualTools({ scene, scenes, index, script, workspace, theme, token, setToken, onScene, onImage }: {
  scene: Scene;
  scenes: Scene[];
  index: number;
  script: string;
  workspace: string;
  theme: VisualTheme;
  token: string;
  setToken: (value: string) => void;
  onScene: (patch: Partial<Scene>) => void;
  onImage: (id: string, image: File) => void;
}) {
  const [code, setCode] = useState("");
  const [query, setQuery] = useState("");
  const [prompt, setPrompt] = useState("");
  const [savedRef, setSavedRef] = useState(scene.reference ?? "");
  const [pins, setPins] = useState<Pin[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController>();
  const art = scene.art ?? suggestSceneArt(scene.caption || script, theme, index);
  const term = (query.trim() || scene.caption.trim() || script.trim() || themes[theme]).slice(0, 150);
  const missing = scenes.filter((item) => !item.media);

  useEffect(() => () => request.current?.abort(), []);

  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setStatus("");
    try { await work(controller.signal); }
    catch (error) {
      if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : "Visual tool चालले नाही.");
    } finally {
      if (request.current === controller) { request.current = undefined; setBusy(false); }
    }
  }

  async function call(path: string, signal: AbortSignal, body?: unknown) {
    const access = token || code.trim();
    if (!access) throw new Error("Online visual tools साठी Advanced Studio access code द्या.");
    const response = await fetch(`${api}${path}`, {
      method: body ? "POST" : "GET", signal, cache: "no-store",
      headers: { Authorization: `Bearer ${access}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const value = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(value.error ?? `Online visual service अयशस्वी (HTTP ${response.status}).`);
    }
    if (!token) { setToken(access); setCode(""); }
    return response;
  }

  async function generate(targets: Scene[], signal: AbortSignal) {
    let generated = 0;
    for (const target of targets) {
      setStatus(`AI चित्र ${generated + 1} / ${targets.length} तयार होत आहे…`);
      const stylePrompt = targets.length === 1 && prompt.trim() ? prompt.trim() : target.caption.trim() || script.trim() || themes[theme];
      const result = await call("/scene-image", signal, {
        workspace, prompt: `${stylePrompt}\nReel context: ${script.trim()}\nMood: ${target.mood ?? target.art?.mood ?? art.mood}`.slice(0, 2600),
      });
      const photo = await result.blob();
      if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type) || !photo.size) throw new Error("वापरता येईल अशी AI image मिळाली नाही.");
      const extension = photo.type === "image/jpeg" ? "jpg" : photo.type.split("/")[1];
      onImage(target.id, new File([photo], `ai-scene-${target.id.slice(0, 6)}.${extension}`, { type: photo.type }));
      generated++;
    }
    setStatus(`${generated} AI चित्रे रिकाम्या scenes मध्ये जोडली.`);
  }

  return <details className="tool-panel editor-details">
    <summary>Visuals · Mood, AI चित्रे आणि Pinterest</summary>
    <div className="tool-stack">
      <div className="editor-grid">
        <label className="field-stack">Scene mood<select value={scene.mood ?? art.mood} onChange={(event) => onScene({ mood: event.target.value as SceneMood })}>
          {Object.entries(moods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label className="field-stack">Exposure<input type="range" min="-.4" max=".4" step=".02" value={scene.exposure ?? 0} onChange={(event) => onScene({ exposure: Number(event.target.value) })} /></label>
        <label className="field-stack">Crop focus X<input type="range" min="0" max="1" step=".05" value={scene.focal?.x ?? 0.5} onChange={(event) => onScene({ focal: { x: Number(event.target.value), y: scene.focal?.y ?? 0.5 } })} /></label>
        <label className="field-stack">Crop focus Y<input type="range" min="0" max="1" step=".05" value={scene.focal?.y ?? 0.5} onChange={(event) => onScene({ focal: { y: Number(event.target.value), x: scene.focal?.x ?? 0.5 } })} /></label>
      </div>
      <div className="tool-actions">
        <button className="secondary-button" type="button" disabled={busy} onClick={() => {
          onScene({ mood: art.mood, exposure: 0 });
          setStatus(`Script वरून सुचवलेला mood · ${moods[art.mood]}`);
        }}>Script mood लावा</button>
        {scene.media && <button className="secondary-button" type="button" disabled={busy} onClick={() => void run(async (signal) => {
          const check = await inspectSceneVisual(scene.media!, signal);
          if (signal.aborted) return;
          onScene({ exposure: check.exposure });
          setStatus(`${check.width} × ${check.height} · Brightness ${Math.round(check.brightness * 100)}% · Exposure ${Math.round(check.exposure * 100)}%.`);
        })}>फोटो तपासा व exposure लावा</button>}
      </div>
      {!scene.media && <div className="tool-actions">
        <button className="secondary-button" type="button" onClick={() => onScene({ art: { ...art, seed: art.seed + 1 } })}>Offline चित्र बदलून पहा</button>
        <button className="secondary-button" type="button" onClick={() => {
          const canvas = document.createElement("canvas");
          canvas.width = 720; canvas.height = 1280;
          const context = canvas.getContext("2d");
          if (!context) return;
          paintSceneArt(context, { ...art, mood: scene.mood ?? art.mood }, 0);
          canvas.toBlob((blob) => { if (blob) downloadBlob(blob, "creatormitra-scene.png"); }, "image/png");
        }}>Offline चित्र डाउनलोड करा</button>
      </div>}
      {!token && <label className="field-stack">Visual tools access code<input type="password" autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} /></label>}
      <label className="field-stack">AI चित्रासाठी prompt<textarea rows={2} maxLength={1200} value={prompt} onChange={(event) => setPrompt(event.target.value)}
        placeholder={scene.caption || "दृश्य, वातावरण आणि camera angle"} /></label>
      <div className="tool-actions">
        <button className="primary-button" type="button" disabled={busy || Boolean(scene.media)} onClick={() => void run((signal) => generate([scene], signal))}>या scene साठी AI चित्र</button>
        <button className="secondary-button" type="button" disabled={busy || !missing.length} onClick={() => void run((signal) => generate(missing, signal))}>
          सर्व {missing.length} रिकाम्या scenes साठी AI चित्रे
        </button>
        {busy && <button className="secondary-button" type="button" onClick={() => { request.current?.abort(); setStatus("Visual काम थांबवले."); }}>थांबवा</button>}
      </div>
      <label className="field-stack">Pinterest विषय<input value={query} maxLength={150} onChange={(event) => setQuery(event.target.value)} placeholder={term} /></label>
      <div className="tool-actions">
        <a href={`https://www.pinterest.com/search/pins/?q=${encodeURIComponent(term)}`} target="_blank" rel="noreferrer">Pinterest वर शोधा ↗</a>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => void run(async (signal) => {
          const result = await call(`/pinterest/references?${new URLSearchParams({ workspace, term })}`, signal);
          const data = await result.json() as { items: Pin[] };
          setPins(data.items);
          setStatus(data.items.length ? `${data.items.length} Pinterest संदर्भ.` : "Pinterest परिणाम मिळाले नाहीत.");
        })}>Pinterest previews पहा</button>
      </div>
      {!!pins.length && <div className="pin-grid">{pins.map((pin) => <article key={pin.id}>
        <a href={pin.link} target="_blank" rel="noreferrer">
          {pin.thumbnail && <img src={pin.thumbnail} alt="" loading="lazy" />}
          <span>{pin.title}</span>
        </a>
        <button className="secondary-button" type="button" onClick={() => { setSavedRef(pin.link); onScene({ reference: pin.link }); }}>संदर्भ म्हणून ठेवा</button>
      </article>)}</div>}
      <label className="field-stack">Pinterest संदर्भ URL<input type="url" value={savedRef} onChange={(event) => setSavedRef(event.target.value)} /></label>
      <div className="tool-actions">
        <button className="secondary-button" type="button" onClick={() => {
          const validated = safePin(savedRef);
          if (savedRef.trim() && !validated) { setStatus("वैध HTTPS Pinterest link द्या."); return; }
          onScene({ reference: validated }); setStatus(validated ? "Pinterest संदर्भ जोडला." : "संदर्भ काढला.");
        }}>संदर्भ जतन करा</button>
        {scene.reference && <a href={scene.reference} target="_blank" rel="noreferrer">जतन केलेला संदर्भ ↗</a>}
      </div>
      {status && <p className="tool-feedback" role="status">{status}</p>}
    </div>
  </details>;
}
