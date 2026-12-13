import { createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import { IntegrationError, isWorkspace } from "./advancedStore.js";

const voiceId = /^[a-zA-Z0-9_-]{8,100}$/u;

export function createVoiceCloneRouter(env: NodeJS.ProcessEnv, transport: typeof fetch) {
  const router = Router();
  const sample = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 3, fieldSize: 250 },
  }).single("sample");
  const key = env.ELEVENLABS_API_KEY?.trim();

  function workspace(value: unknown) {
    if (!isWorkspace(value)) throw new IntegrationError("योग्य workspace निवडा.", 400);
    return value;
  }
  function signature(id: string, owner: string) {
    return createHmac("sha256", key!).update(`voice-clone:${owner}:${id}`).digest("base64url");
  }
  function ownedVoice(value: unknown, owner: string) {
    const [id, proof, extra] = typeof value === "string" ? value.split(".") : [];
    if (!id || !voiceId.test(id) || !proof || !/^[\w-]{43}$/u.test(proof) || extra !== undefined ||
      !timingSafeEqual(Buffer.from(proof), Buffer.from(signature(id, owner)))) {
      throw new IntegrationError("या workspace मध्ये voice clone सापडला नाही.", 404);
    }
    return id;
  }

  async function provider(path: string, init: RequestInit, allowMissing = false) {
    const headers = new Headers(init.headers);
    headers.set("xi-api-key", key!);
    const response = await transport(`https://api.elevenlabs.io/v1/${path}`, { ...init, headers, signal: AbortSignal.timeout(60_000) });
    if (!response.ok && !(allowMissing && response.status === 404)) {
      throw new IntegrationError(
        response.status === 429 ? "ElevenLabs ची मर्यादा पूर्ण झाली. थोड्या वेळाने पुन्हा प्रयत्न करा."
          : response.status === 401 || response.status === 403 ? "ElevenLabs key, plan किंवा voice verification तपासा."
          : "ElevenLabs ला विनंती पूर्ण करता आली नाही. नमुना आणि account तपासा.",
        response.status === 429 ? 429 : 502,
      );
    }
    return response;
  }

  const route = (action: (request: Request, response: Response) => Promise<void>) =>
    (request: Request, response: Response, next: NextFunction) => { void action(request, response).catch(next); };

  router.use((_request, response, next) => {
    if (key) next();
    else response.status(503).json({ error: "Voice cloning साठी server मध्ये ELEVENLABS_API_KEY सेट करा." });
  });
  router.post("/", sample, route(async (request, response) => {
    const owner = workspace(request.body?.workspace);
    if (request.body?.consent !== "true") throw new IntegrationError("आवाज वापरण्याची परवानगी निश्चित करा.", 400);
    const file = request.file;
    if (!file?.size || !/^audio\/(?:wav|x-wav|wave|mpeg|mp3|mp4|x-m4a|aac|ogg|webm|flac|x-flac)$/u.test(file.mimetype)) {
      throw new IntegrationError("15 MB पर्यंतची WAV, MP3, M4A, OGG, WebM किंवा FLAC sample file निवडा.", 400);
    }
    const body = new FormData();
    body.set("name", `CreatorMitra · ${owner}`);
    body.append("files[]", new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);
    const result = await (await provider("voices/add", { method: "POST", body })).json() as { voice_id?: string; requires_verification?: boolean };
    if (!result.voice_id || !voiceId.test(result.voice_id)) throw new IntegrationError("ElevenLabs कडून voice ID मिळाला नाही.", 502);
    if (response.destroyed) {
      await provider(`voices/${result.voice_id}`, { method: "DELETE" }, true).catch(() => {
        console.warn("CreatorMitra could not remove a voice clone after the requesting client disconnected.");
      });
      return;
    }
    response.status(201).json({
      handle: `${result.voice_id}.${signature(result.voice_id, owner)}`,
      requiresVerification: Boolean(result.requires_verification),
    });
  }));
  router.post("/speech", route(async (request, response) => {
    const id = ownedVoice(request.body?.handle, workspace(request.body?.workspace));
    const text = request.body?.text;
    if (typeof text !== "string" || !text.trim() || text.length > 2500) {
      throw new IntegrationError("2,500 अक्षरांपर्यंतचा voice-over मजकूर द्या.", 400);
    }
    const speech = await provider(`text-to-speech/${id}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text: text.trim(), model_id: env.ELEVENLABS_VOICE_MODEL?.trim() || "eleven_v3" }),
    });
    const audio = Buffer.from(await speech.arrayBuffer());
    if (!audio.length || !speech.headers.get("content-type")?.startsWith("audio/")) {
      throw new IntegrationError("ElevenLabs कडून audio मिळाला नाही.", 502);
    }
    response.type("audio/mpeg").send(audio);
  }));
  router.delete("/", route(async (request, response) => {
    const id = ownedVoice(request.body?.handle, workspace(request.body?.workspace));
    await provider(`voices/${id}`, { method: "DELETE" }, true);
    response.sendStatus(204);
  }));
  router.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
    if (error instanceof multer.MulterError) response.status(400).json({ error: "15 MB पर्यंतची एक audio sample file निवडा." });
    else next(error);
  });
  return router;
}
