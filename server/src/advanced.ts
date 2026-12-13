import express from "express";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { open, rename, rm } from "node:fs/promises";
import path from "node:path";
import { AdvancedStore, IntegrationError, apiJson, isWorkspace } from "./advancedStore.js";
import type { AdvancedJob, FootageJob, PublishJob, TrainingJob, Workspace } from "./advancedStore.js";
import { createGoogleIntegration } from "./googleIntegration.js";
import type { TrainingExample } from "./googleIntegration.js";
import { createInstagramIntegration } from "./instagramIntegration.js";
import { createVoiceCloneRouter } from "./voiceClone.js";

const jobId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u;
const fingerprint = (credential: string) => createHash("sha256").update(credential).digest();

function workspaceOf(value: unknown): Workspace {
  if (!isWorkspace(value)) throw new IntegrationError("योग्य workspace निवडा.", 400);
  return value;
}

function textField(raw: unknown, limit: number, label: string) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > limit) throw new IntegrationError(`${label} लिहा (कमाल ${limit} अक्षरे).`, 400);
  return raw.trim();
}

function trainingExamples(raw: unknown): TrainingExample[] {
  if (!Array.isArray(raw) || raw.length < 10 || raw.length > 1000) {
    throw new IntegrationError("Training साठी 10 ते 1000 तपासलेली उदाहरणे द्या.", 400);
  }
  const examples = raw.map((example: unknown) => {
    if (!example || typeof example !== "object") throw new IntegrationError("प्रत्येक उदाहरणामध्ये prompt आणि answer अपेक्षित आहेत.", 400);
    const value = example as Partial<TrainingExample>;
    return { prompt: textField(value.prompt, 3000, "Training prompt"), answer: textField(value.answer, 3000, "Training answer") };
  });
  if (new Set(examples.map(({ prompt }) => prompt.normalize("NFC"))).size !== examples.length) {
    throw new IntegrationError("एकाच prompt ची पुनरावृत्ती काढा.", 400);
  }
  return examples;
}

function view(job: AdvancedJob) {
  const common = { id: job.id, workspace: job.workspace, createdAt: job.createdAt, state: job.state, message: job.message };
  if (job.kind === "footage") return { ...common, kind: job.kind, prompt: job.prompt, seconds: job.seconds };
  if (job.kind === "training") return { ...common, kind: job.kind, name: job.name };
  return { ...common, kind: job.kind, caption: job.caption, scheduleAt: job.scheduleAt, mediaId: job.mediaId, account: job.account };
}

export async function createAdvancedRouter({
  directory, env = process.env, transport = fetch, accessToken, maxUploadBytes = 100 * 1024 * 1024,
}: {
  directory: string;
  env?: NodeJS.ProcessEnv;
  transport?: typeof fetch;
  accessToken?: () => Promise<string>;
  maxUploadBytes?: number;
}) {
  const router = express.Router();
  const secret = env.CREATOR_ADVANCED_TOKEN?.trim();
  const credential = secret && secret.length >= 32 ? fingerprint(secret) : undefined;
  const store = new AdvancedStore(path.join(directory, "advanced"));
  if (credential) await store.open();
  const google = createGoogleIntegration(env, transport, store, accessToken);
  const instagram = createInstagramIntegration(env, transport, store);
  const upload = multer({
    dest: store.directory,
    limits: { fileSize: maxUploadBytes, files: 1, fields: 6, fieldSize: 9_000 },
  }).single("video");

  router.use((request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    if (!credential) { response.status(503).json({ error: "Server मध्ये CREATOR_ADVANCED_TOKEN सेट करा (किमान 32 अक्षरे)." }); return; }
    const header = request.get("Authorization") ?? "";
    if (!header.startsWith("Bearer ") || !timingSafeEqual(credential, fingerprint(header.slice(7)))) {
      response.status(401).json({ error: "Advanced Studio access code तपासा." });
      return;
    }
    next();
  });
  router.use(express.json({ limit: "5mb" }));
  router.use("/voice-clone", createVoiceCloneRouter(env, transport));

  const route = (action: (request: Request, response: Response) => unknown) =>
    (request: Request, response: Response, next: NextFunction) => {
      void Promise.resolve().then(() => action(request, response)).catch(next);
    };

  function lookup(request: Request, kind?: AdvancedJob["kind"]) {
    const workspace = workspaceOf(request.query.workspace);
    const id = String(request.params.id ?? "");
    const job = jobId.test(id) ? store.jobs.get(id) : undefined;
    if (!job || job.workspace !== workspace || (kind && job.kind !== kind)) throw new IntegrationError("या workspace मध्ये job सापडला नाही.", 404);
    return job;
  }

  async function launch(job: FootageJob | TrainingJob, work: () => Promise<void>, response: Response) {
    await store.save(job);
    const operation = store.exclusive(job.id, work).catch(async (error) => {
      const current = store.jobs.get(job.id) ?? job;
      if (current.state !== "starting" && current.state !== "running") return;
      try {
        await store.save({ ...current, state: "failed", message: error instanceof IntegrationError ? error.message : "Provider job सुरू किंवा पूर्ण करता आला नाही." });
      } catch { console.error("CreatorMitra could not persist a provider job failure."); }
    });
    void operation;
    response.status(202).json(view(job));
  }

  router.get("/workspace", route((request, response) => {
    const workspace = workspaceOf(request.query.workspace);
    const account = instagram.account(workspace, "read");
    const publishing = instagram.account(workspace, "publish");
    response.json({
      footage: google.footageConfigured,
      training: google.trainingConfigured,
      model: google.trainingConfigured ? google.baseModel : undefined,
      instagram: Boolean(account),
      publishing: Boolean(publishing),
      account: publishing?.id ?? account?.id,
      jobs: [...store.jobs.values()].filter((job) => job.workspace === workspace)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100).map(view),
    });
  }));

  router.get("/jobs/:id", route(async (request, response) => {
    const job = lookup(request);
    if (!store.active.has(job.id)) {
      if (job.state === "starting") {
        await store.exclusive(job.id, async () => {
          await store.save({ ...job, state: "failed", message: "Job सुरू असताना server बंद झाला. Provider dashboard मध्ये स्थिती तपासा." });
        });
      } else if (job.state === "running" && (job.kind === "footage" || job.kind === "training")) {
        await store.exclusive(job.id, async () => {
          if (job.kind === "footage") await google.refreshFootage(job);
          else await google.refreshTraining(job);
        });
      }
    }
    response.json(view(store.jobs.get(job.id) ?? job));
  }));

  router.post("/footage", route(async (request, response) => {
    const workspace = workspaceOf(request.body?.workspace);
    if (!google.footageConfigured) throw new IntegrationError("Gemini API key सेट करा.", 503);
    const prompt = textField(request.body.prompt, 2800, "Footage prompt");
    const seconds = request.body.seconds;
    const resolution = request.body.resolution;
    if (!Number.isInteger(seconds) || seconds < 3 || seconds > 15 || !["720p", "1080p"].includes(resolution)) {
      throw new IntegrationError("Footage साठी 3–15 सेकंद आणि योग्य resolution निवडा.", 400);
    }
    const job: FootageJob = { id: randomUUID(), workspace, createdAt: new Date().toISOString(), kind: "footage", state: "starting", prompt, seconds };
    await launch(job, () => google.startFootage(job, seconds, resolution), response);
  }));

  router.post("/scene-image", route(async (request, response) => {
    workspaceOf(request.body?.workspace);
    const prompt = textField(request.body?.prompt, 2600, "Scene image prompt");
    const image = await google.generateSceneImage(prompt);
    response.type(image.type).send(image.bytes);
  }));

  router.get("/pinterest/references", route(async (request, response) => {
    workspaceOf(request.query.workspace);
    const term = textField(request.query.term, 150, "Pinterest search");
    const token = env.PINTEREST_ACCESS_TOKEN?.trim();
    const country = env.PINTEREST_SEARCH_COUNTRY?.trim().toUpperCase();
    if (!token || !country || !["AU", "CA", "GB", "IE", "NZ", "US"].includes(country)) {
      throw new IntegrationError("Pinterest previews साठी मंजूर Partner Search token आणि समर्थित देश सेट करा.", 503);
    }
    const url = new URL("https://api.pinterest.com/v5/search/partner/pins");
    url.search = new URLSearchParams({ term, country_code: country, limit: "8" }).toString();
    type Pin = { id: string; title?: string; media?: { images?: Record<string, { url?: string }> } };
    const found = await apiJson<{ items?: Pin[] }>(transport, url, { headers: { Authorization: `Bearer ${token}` } }, "Pinterest");
    response.json({ items: (found.items ?? []).flatMap((pin) => {
      if (!/^\d+$/u.test(pin.id)) return [];
      const thumbs = pin.media?.images;
      const image = thumbs?.["400x300"]?.url ?? thumbs?.["150x150"]?.url;
      return [{ id: pin.id, title: pin.title ?? "Pinterest Pin", link: `https://www.pinterest.com/pin/${pin.id}/`,
        thumbnail: image?.startsWith("https://i.pinimg.com/") ? image : undefined }];
    }) });
  }));

  router.get("/footage/:id/file", route((request, response) => {
    const job = lookup(request, "footage");
    if (job.state !== "completed") throw new IntegrationError("Footage अजून तयार नाही.", 409);
    response.type("mp4").sendFile(store.file(job.id), (error) => {
      if (error && !response.headersSent) response.status(404).json({ error: "Footage file सापडली नाही." });
    });
  }));

  router.post("/training", route(async (request, response) => {
    const workspace = workspaceOf(request.body?.workspace);
    if (!google.trainingConfigured) throw new IntegrationError("Vertex AI project, tuning bucket आणि credentials सेट करा.", 503);
    const name = textField(request.body.name, 60, "Model नाव");
    const examples = trainingExamples(request.body.examples);
    const job: TrainingJob = { id: randomUUID(), workspace, createdAt: new Date().toISOString(), kind: "training", state: "starting", name };
    await launch(job, () => google.startTraining(job, examples), response);
  }));

  router.post("/training/:id/generate", route(async (request, response) => {
    const job = lookup(request, "training");
    if (job.kind !== "training") throw new IntegrationError("Training job सापडला नाही.", 404);
    const prompt = textField(request.body?.prompt, 3000, "Model prompt");
    response.json({ content: await google.generateTrained(job, prompt) });
  }));

  router.get("/instagram/hashtag", route(async (request, response) => {
    const workspace = workspaceOf(request.query.workspace);
    const tag = textField(request.query.tag, 100, "Instagram hashtag").normalize("NFC").replace(/^#/u, "");
    if (!/^[\p{L}\p{M}\p{N}_]+$/u.test(tag)) throw new IntegrationError("एकच hashtag द्या. Spaces आणि emoji काढा.", 400);
    response.json(await instagram.hashtag(workspace, tag));
  }));

  router.get("/instagram/insights", route(async (request, response) => {
    response.json(await instagram.insights(workspaceOf(request.query.workspace)));
  }));

  router.get("/instagram/reel-clips", route(async (request, response) => {
    response.json({ clips: await instagram.reelClips(workspaceOf(request.query.workspace)) });
  }));

  router.get("/instagram/reel-clips/:id", route(async (request, response) => {
    response.type("mp4").send(await instagram.reelFile(workspaceOf(request.query.workspace), String(request.params.id ?? "")));
  }));

  router.post("/instagram/publish", upload, route(async (request, response) => {
    const incoming = request.file?.path;
    try {
      const workspace = workspaceOf(request.body?.workspace);
      const { id: account } = instagram.requireAccount(workspace, "publish");
      if (request.body.account !== account) throw new IntegrationError("प्रकाशनासाठी निवडलेले Instagram account पुन्हा तपासा.", 409);
      const id = String(request.body.requestId ?? "");
      if (!jobId.test(id)) throw new IntegrationError("Publishing request ID योग्य नाही.", 400);
      if (typeof request.body.caption !== "string" || Array.from(request.body.caption).length > 2200) {
        throw new IntegrationError("Caption 2,200 अक्षरांपर्यंत ठेवा.", 400);
      }
      const now = Date.now();
      const when = request.body.mode === "now" ? now : request.body.mode === "schedule" ? Date.parse(request.body.scheduleAt) : NaN;
      if (!incoming) throw new IntegrationError("Reel साठी MP4 file निवडा.", 400);
      const file = await open(incoming, "r");
      const header = Buffer.alloc(12);
      try { await file.read(header, 0, header.length, 0); }
      finally { await file.close(); }
      if (header.subarray(4, 8).toString("ascii") !== "ftyp") throw new IntegrationError("Instagram Reel साठी वैध MP4 file निवडा.", 400);
      await store.exclusive(id, async () => {
        const existing = store.jobs.get(id);
        if (existing?.workspace === workspace && existing.kind === "publish") { response.status(202).json(view(existing)); return; }
        if (existing) throw new IntegrationError("ही publishing विनंती आधीपासून वापरली आहे.", 409);
        if (!Number.isFinite(when) || when < now) throw new IntegrationError("प्रकाशनासाठी पुढची वैध तारीख आणि वेळ निवडा.", 400);
        const media = store.file(id);
        const job: PublishJob = {
          kind: "publish", id, workspace, account, createdAt: new Date(now).toISOString(),
          state: "scheduled", caption: request.body.caption, scheduleAt: new Date(when).toISOString(),
        };
        await rename(incoming, media);
        try { await store.save(job); }
        catch (error) { await rm(media, { force: true }); throw error; }
        response.status(202).json(view(job));
      });
    } finally {
      if (incoming) await rm(incoming, { force: true });
    }
  }));

  router.post("/instagram/publish/:id/cancel", route(async (request, response) => {
    const item = lookup(request, "publish");
    await store.exclusive(item.id, async () => {
      const job = store.jobs.get(item.id);
      if (job?.kind !== "publish" || job.state !== "scheduled") throw new IntegrationError("फक्त upload न सुरू झालेले schedule रद्द करता येते.", 409);
      const cancelled = { ...job, state: "cancelled" as const };
      await store.save(cancelled);
      await rm(store.file(job.id), { force: true });
      response.json(view(cancelled));
    });
  }));

  router.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
    if (response.headersSent) { next(error); return; }
    if (error instanceof multer.MulterError) { response.status(400).json({ error: "MP4 upload मर्यादा किंवा form fields तपासा." }); return; }
    if (error instanceof IntegrationError) { response.status(error.status).json({ error: error.message }); return; }
    if (error instanceof SyntaxError) { response.status(400).json({ error: "वैध JSON द्या." }); return; }
    if (error && typeof error === "object" && "status" in error && error.status === 413) {
      response.status(413).json({ error: "Dataset 5 MB पर्यंत ठेवा." }); return;
    }
    console.error("CreatorMitra advanced operation failed.");
    response.status(500).json({ error: "Advanced Studio चे काम पूर्ण करता आले नाही." });
  });

  async function tick(now = Date.now()) {
    if (credential) await instagram.tick(now);
  }
  return { router, tick, enabled: Boolean(credential) };
}
