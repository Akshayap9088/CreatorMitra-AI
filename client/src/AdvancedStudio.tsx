import { useCallback, useEffect, useRef, useState } from "react";
import { downloadBlob } from "./reel";

export type AdvancedSection = "footage" | "trends" | "training" | "publish";
type Job = {
  id: string;
  kind: "footage" | "training" | "publish";
  state: string;
  createdAt: string;
  name?: string;
  prompt?: string;
  seconds?: number;
  caption?: string;
  scheduleAt?: string;
  mediaId?: string;
  account?: string;
  message?: string;
};
type WorkspaceState = { footage: boolean; training: boolean; instagram: boolean; publishing: boolean; model?: string; account?: string; jobs: Job[] };
type Media = { id: string; caption?: string; timestamp?: string; permalink?: string; like_count?: number; comments_count?: number };
type TagSummary = { tag: string; recent: Media[]; top: Media[]; fetchedAt: string };
type Insights = { fetchedAt: string; reels: (Media & { metrics: Record<string, number> | null })[] };
type Example = { prompt: string; answer: string };

const labels: Record<AdvancedSection, string> = {
  footage: "AI Footage", trends: "Instagram Trends", training: "Model Training", publish: "Instagram Publishing",
};
const states: Record<string, string> = {
  starting: "सुरू होत आहे", running: "Provider वर सुरू", completed: "तयार", failed: "अयशस्वी",
  cancelled: "रद्द", scheduled: "नियोजित", uploading: "Upload सुरू", processing: "Instagram वर processing",
  publishing: "प्रकाशित होत आहे", published: "प्रकाशित", attention: "हाताने तपासा",
};
const endpoint = `${import.meta.env.VITE_API_BASE_URL ?? ""}/api/advanced`;
const formatDate = (value: string) => new Date(value).toLocaleString("mr-IN");
const pending = (job: Job) => ["starting", "running", "scheduled", "uploading", "processing", "publishing"].includes(job.state);

function safePermalink(value: string | undefined) {
  if (!value) return;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "www.instagram.com" || url.hostname === "instagram.com") ? url.href : undefined;
  } catch { return undefined; }
}

function asExamples(value: string) {
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || !parsed.length || parsed.some((entry) =>
    !entry || typeof entry.prompt !== "string" || !entry.prompt.trim() || typeof entry.answer !== "string" || !entry.answer.trim())) {
    throw new Error("प्रत्येक उदाहरणामध्ये prompt आणि answer मजकूर द्या.");
  }
  return parsed as Example[];
}

export default function AdvancedStudio({
  profile, token, setToken, section, setSection, examples, readyVideo, onUseFootage, onUseScript,
}: {
  profile: string;
  token: string;
  setToken: (value: string) => void;
  section: AdvancedSection;
  setSection: (value: AdvancedSection) => void;
  examples: Example[];
  readyVideo?: File;
  onUseFootage: (file: File, seconds: number) => void;
  onUseScript: (script: string) => void;
}) {
  const [code, setCode] = useState("");
  const [connected, setConnected] = useState<WorkspaceState>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [clipPrompt, setClipPrompt] = useState("");
  const [duration, setDuration] = useState(6);
  const [resolution, setResolution] = useState("720p");
  const [preview, setPreview] = useState<{ id: string; file: File; url: string }>();
  const [hashtag, setHashtag] = useState("");
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [insights, setInsights] = useState<Insights>();
  const [modelName, setModelName] = useState("");
  const [dataset, setDataset] = useState("");
  const [modelJob, setModelJob] = useState("");
  const [modelPrompt, setModelPrompt] = useState("");
  const [modelOutput, setModelOutput] = useState("");
  const [video, setVideo] = useState<File | undefined>(readyVideo);
  const [caption, setCaption] = useState("");
  const [mode, setMode] = useState<"schedule" | "now">("schedule");
  const [scheduleAt, setScheduleAt] = useState("");
  const requestId = useRef("");
  const updating = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);

  const call = useCallback(async (route: string, options: RequestInit = {}, extra?: Record<string, string>, access = token) => {
    const query = new URLSearchParams({ workspace: profile, ...extra });
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${access}`);
    const response = await fetch(`${endpoint}${route}?${query}`, {
      ...options, headers, signal: options.signal ?? AbortSignal.timeout(85_000), cache: "no-store",
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(result.error ?? `Advanced Studio विनंती अयशस्वी (HTTP ${response.status}).`);
    }
    return response;
  }, [profile, token]);

  function post(route: string, data: Record<string, unknown>) {
    return call(route, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspace: profile, ...data }),
    });
  }

  async function execute(action: () => Promise<void>) {
    if (updating.current) return;
    updating.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "काम पूर्ण झाले नाही."); }
    finally { updating.current = false; setBusy(false); }
  }

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    let loading = false;
    async function refresh() {
      if (updating.current || loading || document.visibilityState === "hidden") return;
      loading = true;
      try {
        const response = await call("/workspace", { signal: controller.signal });
        const current = await response.json() as WorkspaceState;
        if (controller.signal.aborted) return;
        setConnected(current);
        const waiting = current.jobs.filter((job) => job.kind !== "publish" && pending(job)).slice(0, 6);
        const statuses = await Promise.allSettled(waiting.map(async (job) => {
          const status = await call(`/jobs/${job.id}`, { signal: controller.signal });
          return await status.json() as Job;
        }));
        if (controller.signal.aborted) return;
        const refreshed = statuses.flatMap((status) => status.status === "fulfilled" ? [status.value] : []);
        if (refreshed.length) setConnected((latest) => latest ? {
          ...latest, jobs: latest.jobs.map((job) => refreshed.find((item) => item.id === job.id) ?? job),
        } : latest);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Workspace उघडता आला नाही.");
      } finally { loading = false; }
    }
    void refresh();
    const interval = window.setInterval(() => void refresh(), 10_000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [call, token]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  function addJob(job: Job) {
    setConnected((current) => current ? { ...current, jobs: [job, ...current.jobs.filter((item) => item.id !== job.id)] } : current);
  }
  async function fetchClip(job: Job) {
    if (preview?.id === job.id) return preview.file;
    const response = await call(`/footage/${job.id}/file`);
    const file = new File([await response.blob()], `ai-footage-${job.id.slice(0, 8)}.mp4`, { type: "video/mp4" });
    setPreview({ id: job.id, file, url: URL.createObjectURL(file) });
    return file;
  }
  const completedModels = connected?.jobs.filter((job) => job.kind === "training" && job.state === "completed") ?? [];
  const selectedModel = modelJob || completedModels[0]?.id || "";

  return <div className="tool-stack advanced-studio">
    {(!connected || !token) ? <form className="tool-panel tool-stack" onSubmit={(event) => {
      event.preventDefault();
      void execute(async () => {
        const response = await call("/workspace", {}, undefined, code.trim());
        setConnected(await response.json() as WorkspaceState);
        setToken(code.trim());
        setCode("");
      });
    }}>
      <h3>Advanced Studio जोडणी</h3>
      <p>{profile} चे Google आणि Instagram integrations उघडण्यासाठी server access code वापरा.</p>
      <label className="field-stack">Advanced Studio access code<input type="password" value={code} onChange={(event) => setCode(event.target.value)} required autoComplete="off" /></label>
      <button className="primary-button" disabled={busy}>जोडा</button>
    </form> : <>
      <nav className="tool-actions" aria-label="Advanced Studio विभाग">
        {(Object.keys(labels) as AdvancedSection[]).map((key) => <button key={key} type="button" aria-pressed={key === section}
          className={key === section ? "primary-button" : "secondary-button"} onClick={() => { setSection(key); setError(""); setNotice(""); }}>{labels[key]}</button>)}
        <button type="button" className="secondary-button" onClick={() => {
          activeRequest.current?.abort();
          setToken(""); setConnected(undefined); setError(""); setNotice(""); setPreview(undefined);
        }}>जोडणी बंद करा</button>
      </nav>

      {section === "footage" && <>
        <form className="tool-panel tool-stack" onSubmit={(event) => {
          event.preventDefault();
          void execute(async () => {
            const response = await post("/footage", { prompt: clipPrompt.trim(), seconds: duration, resolution });
            addJob(await response.json() as Job);
            setNotice("Footage generation सुरू झाली.");
          });
        }}>
          <h3>Gemini Omni · 9:16 AI Footage</h3>
          <p>दृश्य, कॅमेरा हालचाल आणि प्रकाश लिहा. तयार MP4 हे AI ने तयार केलेले दृश्य असेल.</p>
          {!connected.footage && <p>Server वर Gemini API key सेट केल्यावर generation उपलब्ध होईल.</p>}
          <label className="field-stack">Footage prompt<textarea required maxLength={2800} rows={5} value={clipPrompt} onChange={(event) => setClipPrompt(event.target.value)}
            placeholder="उदा. पहाटेच्या दाट धुक्यात सह्याद्रीच्या कड्यावरून हळू camera pan" /></label>
          <div className="editor-grid">
            <label className="field-stack">Clip कालावधी<input type="number" min={3} max={15} required value={duration} onChange={(event) => setDuration(event.target.valueAsNumber || 0)} /></label>
            <label className="field-stack">Resolution<select value={resolution} onChange={(event) => setResolution(event.target.value)}><option>720p</option><option>1080p</option></select></label>
          </div>
          <button className="primary-button" disabled={busy || !connected.footage}>Gemini वर footage तयार करा</button>
        </form>
        {connected.jobs.filter((job) => job.kind === "footage").map((job) => <article key={job.id} className="tool-panel tool-stack">
          <h3>{states[job.state] ?? job.state} · {formatDate(job.createdAt)}</h3><p>{job.prompt}</p>{job.message && <p>{job.message}</p>}
          {preview?.id === job.id && <video src={preview.url} controls playsInline className="rendered-reel" />}
          {job.state === "completed" && <div className="tool-actions">
            <button className="secondary-button" disabled={busy} onClick={() => void execute(async () => { await fetchClip(job); })}>Clip preview</button>
            <button className="secondary-button" disabled={busy} onClick={() => void execute(async () => { const file = await fetchClip(job); downloadBlob(file, file.name); })}>AI MP4 डाउनलोड करा</button>
            <button className="primary-button" disabled={busy} onClick={() => void execute(async () => onUseFootage(await fetchClip(job), job.seconds ?? 6))}>Clip Reel Builder मध्ये जोडा</button>
          </div>}
        </article>)}
      </>}

      {section === "trends" && <section className="tool-stack">
        <form className="tool-panel tool-stack" onSubmit={(event) => {
          event.preventDefault();
          void execute(async () => {
            const response = await call("/instagram/hashtag", {}, { tag: hashtag.trim() });
            const result = await response.json() as TagSummary;
            setTags((current) => [result, ...current.filter((item) => item.tag !== result.tag)].slice(0, 4));
          });
        }}>
          <h3>Instagram Hashtag Search</h3><p>Meta च्या recent आणि top samples मधले likes व comments तुलना करा.</p>
          {!connected.instagram && <p>या workspace साठी Instagram professional account आणि Meta User token सेट करा.</p>}
          <label className="field-stack">Instagram hashtag<input value={hashtag} required maxLength={100} onChange={(event) => setHashtag(event.target.value)} placeholder="#सह्याद्री" /></label>
          <div className="tool-actions">
            <button className="primary-button" disabled={busy || !connected.instagram}>Live hashtag शोधा</button>
            <button className="secondary-button" type="button" disabled={busy || !connected.instagram} onClick={() => void execute(async () => {
              const response = await call("/instagram/insights");
              setInsights(await response.json() as Insights);
            })}>माझ्या Reels चे Insights आणा</button>
          </div>
        </form>
        {tags.map((tag) => <article key={tag.tag} className="tool-panel tool-stack">
          <h3>#{tag.tag}</h3><p>Meta sample · {formatDate(tag.fetchedAt)}</p>
          <div className="editor-grid">{([["अलीकडच्या posts", tag.recent], ["Top posts", tag.top]] as const).map(([title, items]) => <div key={title}>
            <h4>{title} · {items.length}</h4>
            <ul>{items.map((item) => {
              const link = safePermalink(item.permalink);
              return <li key={item.id}>{link ? <a href={link} target="_blank" rel="noreferrer">{item.caption?.slice(0, 80) || "Instagram post"}</a> : item.caption?.slice(0, 80) || "Instagram post"}
                <br />Likes {item.like_count ?? "—"} · Comments {item.comments_count ?? "—"}</li>;
            })}</ul>
          </div>)}</div>
        </article>)}
        {insights && <article className="tool-panel tool-stack"><h3>माझ्या Reels चे Insights</h3>
          <p>{formatDate(insights.fetchedAt)}</p>
          {!insights.reels.length && <p>Meta response मध्ये Reels आढळले नाहीत.</p>}
          <ul>{insights.reels.map((reel) => <li key={reel.id}>
            <strong>{reel.caption?.slice(0, 100) ?? reel.id}</strong><br />
            Views {reel.metrics?.views ?? "—"} · Reach {reel.metrics?.reach ?? "—"} · Shares {reel.metrics?.shares ?? "—"} · Saves {reel.metrics?.saved ?? "—"}
            {reel.metrics === null && <span> · या Reel चे Insights उपलब्ध नाहीत.</span>}
          </li>)}</ul>
        </article>}
      </section>}

      {section === "training" && <>
        <form className="tool-panel tool-stack" onSubmit={(event) => {
          event.preventDefault();
          void execute(async () => {
            const response = await post("/training", { name: modelName.trim(), examples: asExamples(dataset) });
            addJob(await response.json() as Job);
            setNotice("Google Cloud tuning ची विनंती स्वीकारली. Job स्थिती खाली दिसेल.");
          });
        }}>
          <h3>Google Cloud · Supervised Fine-tuning</h3>
          <p>किमान 10 वेगळे prompts आणि तपासलेली उत्तरे द्या. निवडलेला data Cloud Storage आणि Google Cloud tuning मध्ये वापरला जाईल.</p>
          {connected.training ? <p>Base model · {connected.model}</p> : <p>Vertex project, tuning bucket आणि Google credentials सेट करा.</p>}
          <label className="field-stack">Model नाव<input value={modelName} onChange={(event) => setModelName(event.target.value)} required maxLength={60} /></label>
          <label className="field-stack">Training examples JSON<textarea rows={10} value={dataset} onChange={(event) => setDataset(event.target.value)} required
            placeholder={'[{"prompt":"या विषयासाठी hook लिहा","answer":"तपासलेले उत्तर"}]'} /></label>
          <div className="tool-actions">
            <button className="secondary-button" type="button" disabled={busy || !examples.length}
              onClick={() => setDataset(JSON.stringify(examples, null, 2))}>या workspace चे मसुदे घ्या</button>
            <button className="secondary-button" type="button" disabled={!dataset.trim()} onClick={() => void execute(async () => {
              const lines = asExamples(dataset).map(({ prompt, answer }) => JSON.stringify({
                contents: [{ role: "user", parts: [{ text: prompt }] }, { role: "model", parts: [{ text: answer }] }],
              })).join("\n");
              downloadBlob(new Blob([lines + "\n"], { type: "application/x-ndjson" }), "vertex-training.jsonl");
            })}>Vertex dataset डाउनलोड करा</button>
            <button className="primary-button" disabled={busy || !connected.training}>Google Cloud tuning सुरू करा</button>
          </div>
        </form>
        {connected.jobs.filter((job) => job.kind === "training").map((job) => <article className="tool-panel" key={job.id}>
          <h3>{job.name}</h3><p>{states[job.state] ?? job.state} · {formatDate(job.createdAt)}</p>{job.message && <p>{job.message}</p>}
        </article>)}
        {completedModels.length > 0 && <form className="tool-panel tool-stack" onSubmit={(event) => {
          event.preventDefault();
          void execute(async () => {
            const response = await post(`/training/${selectedModel}/generate`, { prompt: modelPrompt.trim() });
            const result = await response.json() as { content: string };
            setModelOutput(result.content);
          });
        }}>
          <h3>Trained model वापरा</h3>
          <label className="field-stack">तयार model<select value={selectedModel} onChange={(event) => setModelJob(event.target.value)}>
            {completedModels.map((job) => <option key={job.id} value={job.id}>{job.name}</option>)}
          </select></label>
          <label className="field-stack">Model prompt<textarea rows={4} required maxLength={3000} value={modelPrompt} onChange={(event) => setModelPrompt(event.target.value)} /></label>
          <button className="primary-button" disabled={busy}>Trained model ने लिहा</button>
          {modelOutput && <>
            <pre className="preserve-lines">{modelOutput}</pre>
            <button type="button" className="secondary-button" onClick={() => onUseScript(modelOutput)}>Reel Builder मध्ये script पाठवा</button>
          </>}
        </form>}
      </>}

      {section === "publish" && <>
        <form className="tool-panel tool-stack" onSubmit={(event) => {
          event.preventDefault();
          void execute(async () => {
            if (!video || !connected.account) throw new Error("Account आणि MP4 Reel निवडा.");
            const form = new FormData();
            if (!requestId.current) requestId.current = crypto.randomUUID();
            form.set("requestId", requestId.current);
            form.set("workspace", profile);
            form.set("account", connected.account);
            form.set("caption", caption);
            form.set("mode", mode);
            if (mode === "schedule") form.set("scheduleAt", new Date(scheduleAt).toISOString());
            form.set("video", video);
            const response = await call("/instagram/publish", { method: "POST", body: form, signal: AbortSignal.timeout(180_000) });
            addJob(await response.json() as Job);
            requestId.current = "";
            setNotice("Reel Instagram publishing queue मध्ये गेला.");
          });
        }}>
          <h3>Instagram Reel publish किंवा schedule</h3>
          <p>{profile} · {connected.publishing && connected.account ? `Instagram account ID ${connected.account}` : "Publishing साठी Meta Page token सेट करा"}</p>
          <label className="field-stack">Instagram MP4 Reel<input type="file" accept="video/mp4,.mp4" onChange={(event) => setVideo(event.target.files?.[0])} /></label>
          {video && <p className="file-name">{video.name}</p>}
          <label className="field-stack">Instagram caption<textarea rows={5} maxLength={2200} value={caption} onChange={(event) => setCaption(event.target.value)} /></label>
          <label className="field-stack">प्रकाशनाची वेळ<select value={mode} onChange={(event) => setMode(event.target.value as "schedule" | "now")}>
            <option value="schedule">तारीख आणि वेळ ठरवा</option><option value="now">आता</option>
          </select></label>
          {mode === "schedule" && <label className="field-stack">स्थानिक तारीख आणि वेळ<input type="datetime-local" required value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} /></label>}
          <button className="primary-button" disabled={busy || !video || !connected.publishing}>{mode === "now" ? "Instagram वर publish करा" : "Instagram Reel schedule करा"}</button>
        </form>
        {connected.jobs.filter((job) => job.kind === "publish").map((job) => <article className="tool-panel tool-stack" key={job.id}>
          <h3>{states[job.state] ?? job.state}{job.scheduleAt ? ` · ${formatDate(job.scheduleAt)}` : ""}</h3>
          {job.caption && <p className="preserve-lines">{job.caption}</p>}
          {job.mediaId && <p>Instagram media ID · {job.mediaId}</p>}{job.message && <p>{job.message}</p>}
          {job.state === "scheduled" && <button className="secondary-button" disabled={busy} onClick={() => void execute(async () => {
            const response = await post(`/instagram/publish/${job.id}/cancel`, {});
            addJob(await response.json() as Job);
            setNotice("Schedule रद्द केला.");
          })}>Schedule रद्द करा</button>}
        </article>)}
      </>}
    </>}
    {error && <p className="tool-feedback" role="alert">{error}</p>}
    {notice && <p className="tool-feedback" role="status">{notice}</p>}
  </div>;
}
