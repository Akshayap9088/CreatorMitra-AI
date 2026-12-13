import { GoogleAuth } from "google-auth-library";
import { rename, rm, writeFile } from "node:fs/promises";
import { AdvancedStore, IntegrationError, apiJson } from "./advancedStore.js";
import type { FootageJob, TrainingJob } from "./advancedStore.js";

type VideoOutput = { type?: string; data?: string; uri?: string };
type Interaction = { id?: string; status?: string; output_video?: VideoOutput; steps?: { content?: VideoOutput[] }[] };
type Tune = { name?: string; state?: string; tunedModel?: { endpoint?: string } };
export type TrainingExample = { prompt: string; answer: string };
const geminiOrigin = "https://generativelanguage.googleapis.com";
const resourceId = /^[A-Za-z0-9_.-]{1,160}$/u;
const footageLimit = 100 * 1024 * 1024;

export function createGoogleIntegration(env: NodeJS.ProcessEnv, transport: typeof fetch, store: AdvancedStore, accessToken?: () => Promise<string>) {
  const project = env.VERTEX_PROJECT?.trim() ?? "";
  const region = env.VERTEX_REGION?.trim() || "us";
  const bucket = env.VERTEX_TUNING_BUCKET?.trim() ?? "";
  const baseModel = env.VERTEX_TUNING_MODEL?.trim() || "gemini-3.5-flash";
  const trainingConfigured = /^[A-Za-z0-9-]{4,63}$/u.test(project) && /^[a-z0-9-]{2,40}$/u.test(region) &&
    /^(?=.{3,63}$)[a-z0-9][a-z0-9._-]*[a-z0-9]$/u.test(bucket) && resourceId.test(baseModel);
  const footageKey = env.GEMINI_API_KEY?.trim();
  const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
  const parent = `projects/${project}/locations/${region}`;
  const host = region === "global" ? "aiplatform.googleapis.com"
    : region === "us" || region === "eu" ? `aiplatform.${region}.rep.googleapis.com` : `${region}-aiplatform.googleapis.com`;
  const geminiHeaders = { "x-goog-api-key": footageKey ?? "", "Content-Type": "application/json" };

  async function vertexToken() {
    try {
      const token = accessToken ? await accessToken() : await auth.getAccessToken();
      if (token) return token;
    } catch { /* Authentication errors can contain local credential paths. */ }
    throw new IntegrationError("Google Cloud Application Default Credentials मिळाली नाहीत.", 503);
  }

  function vertex<T>(resource: string, token: string, body?: unknown) {
    return apiJson<T>(transport, new URL(`https://${host}/v1/${resource}`), {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(85_000),
    }, "Google Cloud");
  }

  function ownResource(value: string | undefined, kind: "tuningJobs" | "endpoints") {
    if (!value) return false;
    const parts = value.split("/");
    // Google may return the numeric project number in place of the configured project ID.
    return parts.length === 6 && parts[0] === "projects" &&
      (parts[1] === project || /^\d{5,24}$/u.test(parts[1])) &&
      parts[2] === "locations" && parts[3] === region && parts[4] === kind && resourceId.test(parts[5]);
  }

  async function pullVideo(uri: string) {
    const path = uri.startsWith("files/") ? uri : new URL(uri).pathname.replace(/^\/v1beta\//u, "");
    if (!/^files\/[A-Za-z0-9_-]{1,120}(?::download)?$/u.test(path)) throw new IntegrationError("Gemini video reference ओळखता आली नाही.");
    const id = path.replace(/^files\//u, "").replace(/:download$/u, "");
    const metadata = await apiJson<{ state?: string }>(transport, new URL(`/v1beta/files/${id}`, geminiOrigin), {
      headers: geminiHeaders,
    }, "Gemini Files");
    if (metadata.state === "FAILED") return "failed" as const;
    if (metadata.state !== "ACTIVE") return "processing" as const;
    let url = new URL(`/v1beta/files/${id}:download?alt=media`, geminiOrigin);
    for (let index = 0; index < 3; index++) {
      const sameService = url.origin === geminiOrigin;
      const storage = url.protocol === "https:" && !url.username && !url.password && !url.port &&
        (url.hostname === "storage.googleapis.com" || url.hostname.endsWith(".googleusercontent.com"));
      if (!sameService && !storage) throw new IntegrationError("Gemini ने ओळखता न आलेला download host दिला.");
      const response = await transport(url, {
        headers: sameService ? { "x-goog-api-key": footageKey ?? "" } : undefined,
        redirect: "manual", signal: AbortSignal.timeout(120_000),
      });
      const redirect = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && redirect) {
        await response.body?.cancel().catch(() => undefined);
        url = new URL(redirect, url);
        continue;
      }
      if (!response.ok || !response.body) throw new IntegrationError("Gemini video डाउनलोड झाला नाही.");
      const buffers: Uint8Array[] = [];
      let size = 0;
      const reader = response.body.getReader();
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.byteLength;
          if (size > footageLimit) throw new IntegrationError("Gemini video 100 MB पेक्षा मोठा आहे.");
          buffers.push(chunk.value);
        }
        return Buffer.concat(buffers);
      } finally {
        await reader.cancel().catch(() => undefined);
      }
    }
    throw new IntegrationError("Gemini video download redirects पूर्ण झाले नाहीत.");
  }

  async function applyFootage(job: FootageJob, result: Interaction) {
    const video = result.output_video ?? result.steps?.flatMap((step) => step.content ?? []).find((item) => item.type === "video");
    const operation = result.id && resourceId.test(result.id) ? result.id : job.operation;
    if (result.status === "failed" || result.status === "cancelled") {
      await store.save({ ...job, operation, state: "failed", message: "Gemini footage generation पूर्ण झाली नाही. Google AI Studio मध्ये job तपासा." });
      return;
    }
    if (video?.uri || video?.data) {
      if (video.data && video.data.length > Math.ceil(footageLimit / 3) * 4) throw new IntegrationError("Gemini video 100 MB पेक्षा मोठा आहे.");
      if (operation && !job.operation) await store.save({ ...job, operation, state: "running" });
      const bytes = video.data ? Buffer.from(video.data, "base64") : await pullVideo(video.uri!);
      if (bytes === "processing") {
        if (!operation) throw new IntegrationError("Gemini interaction ID मिळाला नाही.");
        await store.save({ ...job, operation, state: "running", message: "Gemini video file processing सुरू आहे." });
        return;
      }
      if (bytes === "failed") {
        await store.save({ ...job, operation, state: "failed", message: "Gemini video file processing अयशस्वी झाली." });
        return;
      }
      if (bytes.length < 12 || bytes.subarray(4, 8).toString("ascii") !== "ftyp") throw new IntegrationError("Gemini ने वैध MP4 दिला नाही.");
      const filename = store.file(job.id);
      const temporary = `${filename}.part`;
      try {
        await writeFile(temporary, bytes, { mode: 0o600 });
        await rename(temporary, filename);
      } finally { await rm(temporary, { force: true }); }
      await store.save({ ...job, operation, state: "completed", message: undefined });
    } else if (operation && result.status !== "completed") {
      await store.save({ ...job, operation, state: "running" });
    } else {
      await store.save({ ...job, operation, state: "failed", message: "Gemini response मध्ये video मिळाला नाही." });
    }
  }

  async function startFootage(job: FootageJob, seconds: number, resolution: string) {
    const result = await apiJson<Interaction>(transport, new URL("/v1beta/interactions", geminiOrigin), {
      method: "POST", headers: geminiHeaders, signal: AbortSignal.timeout(180_000),
      body: JSON.stringify({
        model: env.GEMINI_FOOTAGE_MODEL?.trim() || "gemini-omni-1.2-flash",
        input: `Create realistic illustrative footage for a vertical creator Reel. ${job.prompt}`,
        response_format: { type: "video", aspect_ratio: "9:16", duration: `${seconds}s`, resolution, delivery: "uri" },
      }),
    }, "Gemini Omni");
    await applyFootage(job, result);
  }

  async function generateSceneImage(prompt: string) {
    if (!footageKey) throw new IntegrationError("Scene image साठी server वर Gemini API key सेट करा.", 503);
    type Still = { type?: string; mime_type?: string; data?: string };
    const result = await apiJson<{ output_image?: Still; steps?: { content?: Still[] }[] }>(
      transport, new URL("/v1beta/interactions", geminiOrigin), {
        method: "POST", headers: { ...geminiHeaders, "Api-Revision": "2026-05-20" }, signal: AbortSignal.timeout(100_000),
        body: JSON.stringify({
          model: env.GEMINI_IMAGE_MODEL?.trim() || "gemini-nano-banana-2.1",
          input: `Create one original photorealistic B-roll still for a Marathi creator Reel. Keep the main subject within the central 75%, leave room for captions, and omit text and logos. Scene: ${prompt}`,
          response_format: { type: "image", mime_type: "image/jpeg", aspect_ratio: "9:16", image_size: "1K" },
        }),
      }, "Gemini image generation",
    );
    const image = result.output_image ?? result.steps?.flatMap((step) => step.content ?? []).find((part) => part.type === "image");
    if (!image?.data || image.data.length > 14_000_000) throw new IntegrationError("Gemini response मध्ये वापरता येईल असे चित्र मिळाले नाही.");
    const bytes = Buffer.from(image.data, "base64");
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const webp = bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
    if (!jpeg && !png && !webp) throw new IntegrationError("Gemini कडून वैध image file मिळाली नाही.");
    return { bytes, type: jpeg ? "image/jpeg" : png ? "image/png" : "image/webp" };
  }

  async function refreshFootage(job: FootageJob) {
    if (!job.operation || !resourceId.test(job.operation) || !footageKey) return;
    const result = await apiJson<Interaction>(transport, new URL(`/v1beta/interactions/${job.operation}`, geminiOrigin), {
      headers: geminiHeaders, signal: AbortSignal.timeout(90_000),
    }, "Gemini Omni");
    await applyFootage(job, result);
  }

  async function startTraining(job: TrainingJob, examples: TrainingExample[]) {
    const token = await vertexToken();
    const objectName = `creatormitra/training/${job.id}.jsonl`;
    const jsonl = examples.map(({ prompt, answer }) => JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }, { role: "model", parts: [{ text: answer }] }],
    })).join("\n") + "\n";
    const storage = new URL(`https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(bucket)}/o`);
    storage.search = new URLSearchParams({ uploadType: "media", name: objectName, ifGenerationMatch: "0" }).toString();
    await apiJson(transport, storage, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-ndjson" }, body: jsonl,
    }, "Google Cloud Storage");
    const result = await vertex<Tune>(`${parent}/tuningJobs`, token, {
      baseModel,
      tunedModelDisplayName: job.name,
      supervisedTuningSpec: { trainingDatasetUri: `gs://${bucket}/${objectName}` },
    });
    if (!ownResource(result.name, "tuningJobs")) throw new IntegrationError("Google Cloud tuning job ID मिळाला नाही.");
    await applyTraining({ ...job, operation: result.name }, result);
  }

  async function applyTraining(job: TrainingJob, result: Tune) {
    if (result.state === "JOB_STATE_SUCCEEDED" && ownResource(result.tunedModel?.endpoint, "endpoints")) {
      await store.save({ ...job, state: "completed", endpoint: result.tunedModel?.endpoint });
    } else if (result.state === "JOB_STATE_FAILED" || result.state === "JOB_STATE_EXPIRED" || result.state === "JOB_STATE_SUCCEEDED") {
      await store.save({ ...job, state: "failed", message: "Training job किंवा tuned endpoint तपासण्यासाठी Google Cloud console उघडा." });
    } else if (result.state === "JOB_STATE_CANCELLED") {
      await store.save({ ...job, state: "cancelled" });
    } else {
      await store.save({ ...job, state: "running" });
    }
  }

  async function refreshTraining(job: TrainingJob) {
    if (!job.operation || !ownResource(job.operation, "tuningJobs")) return;
    await applyTraining(job, await vertex<Tune>(job.operation, await vertexToken()));
  }

  async function generateTrained(job: TrainingJob, prompt: string) {
    if (!job.endpoint || !ownResource(job.endpoint, "endpoints") || job.state !== "completed") throw new IntegrationError("Trained model अजून तयार नाही.", 409);
    const result = await vertex<{ candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] }>(
      `${job.endpoint}:generateContent`, await vertexToken(),
      { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 4096 } },
    );
    const output = result.candidates?.[0]?.content?.parts?.filter((part) => !part.thought).map((part) => part.text ?? "").join("").trim();
    if (!output) throw new IntegrationError("Trained model कडून मजकूर मिळाला नाही.");
    return output;
  }

  return { footageConfigured: Boolean(footageKey), trainingConfigured, baseModel, startFootage, refreshFootage, startTraining, refreshTraining, generateTrained, generateSceneImage };
}
