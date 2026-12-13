import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import express from "express";
import { createAdvancedRouter } from "../src/advanced.js";

const secret = "architecturally-isolated-test-studio-access";
const igAccount = "17841401000100000";
const workspace = "Satara Bloggers";
const project = "creator-test";
const region = "us";
const tuneName = `projects/${project}/locations/${region}/tuningJobs/555999`;
const sample = Buffer.from("000000186674797069736f6d0000020069736f6d6d703431", "hex");
const apiEnv = {
  CREATOR_ADVANCED_TOKEN: secret, GEMINI_API_KEY: "mock-gemini", ELEVENLABS_API_KEY: "mock-elevenlabs",
  INSTAGRAM_SATARA_ID: igAccount, INSTAGRAM_SATARA_USER_TOKEN: "mock-meta-read", INSTAGRAM_SATARA_PAGE_TOKEN: "mock-meta-publish",
  VERTEX_PROJECT: project, VERTEX_REGION: region, VERTEX_TUNING_BUCKET: "mock-tuning",
  PINTEREST_ACCESS_TOKEN: "mock-pinterest", PINTEREST_SEARCH_COUNTRY: "GB",
};

test("advanced routes enforce access and round-trip providers, workspace scoping and durable publishing", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "creator-advanced-test-"));
  const requests: string[] = [];
  let publishCount = 0;
  let failNextPublish = true;
  let fileChecks = 0;
  const voiceRequests: string[] = [];
  const transport: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    requests.push(`${init?.method ?? "GET"} ${url.hostname}${url.pathname}`);
    if (url.hostname === "api.elevenlabs.io") {
      assert.equal(new Headers(init?.headers).get("xi-api-key"), "mock-elevenlabs");
      voiceRequests.push(`${init?.method} ${url.pathname}`);
      if (url.pathname === "/v1/voices/add") {
        const form = init?.body as FormData;
        assert.equal((form.get("files[]") as File).type, "audio/wav");
        return Response.json({ voice_id: "voice_test_123", requires_verification: true });
      }
      if (url.pathname === "/v1/text-to-speech/voice_test_123") {
        assert.equal(JSON.parse(String(init?.body)).text, "नमस्कार");
        return new Response("mock-mp3", { headers: { "Content-Type": "audio/mpeg" } });
      }
      if (url.pathname === "/v1/voices/voice_test_123" && init?.method === "DELETE") return Response.json({ status: "ok" });
    }
    if (url.hostname === "generativelanguage.googleapis.com" && url.pathname === "/v1beta/interactions") {
      const body = JSON.parse(String(init?.body));
      if (body.response_format.type === "image") {
        assert.equal(body.model, "gemini-nano-banana-2.1");
        assert.equal(body.response_format.aspect_ratio, "9:16");
        assert.match(body.input, /मिसळ/u);
        return Response.json({ steps: [{ content: [{ type: "image", mime_type: "image/jpeg", data: "/9j/2Q==" }] }] });
      }
      assert.equal(body.model, "gemini-omni-1.2-flash");
      assert.equal(body.response_format.aspect_ratio, "9:16");
      assert.equal(body.response_format.duration, "6s");
      return Response.json({ id: "v1_demo", status: "in_progress" });
    }
    if (url.hostname === "api.pinterest.com") {
      assert.equal(url.pathname, "/v5/search/partner/pins");
      assert.equal(url.searchParams.get("term"), "मिसळ");
      assert.equal(url.searchParams.get("country_code"), "GB");
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer mock-pinterest");
      return Response.json({ items: [{ id: "381774", title: "Food reference",
        media: { images: { "150x150": { url: "https://i.pinimg.com/150x150/safe.jpg" } } } }] });
    }
    if (url.hostname === "generativelanguage.googleapis.com" && url.pathname === "/v1beta/interactions/v1_demo") {
      return Response.json({ id: "v1_demo", status: "completed", steps: [{ content: [{
        type: "video", uri: "https://generativelanguage.googleapis.com/v1beta/files/test123:download?alt=media",
      }] }] });
    }
    if (url.hostname === "generativelanguage.googleapis.com" && url.pathname.endsWith("/test123:download")) {
      return new Response(null, { status: 302, headers: { Location: "https://storage.googleapis.com/media/sample.mp4" } });
    }
    if (url.hostname === "generativelanguage.googleapis.com" && url.pathname.endsWith("/files/test123")) {
      fileChecks++;
      return Response.json({ state: fileChecks === 1 ? "PROCESSING" : "ACTIVE" });
    }
    if (url.hostname === "storage.googleapis.com" && url.pathname === "/media/sample.mp4") {
      assert.equal(new Headers(init?.headers).get("x-goog-api-key"), null);
      return new Response(new Uint8Array(sample));
    }
    if (url.hostname === "storage.googleapis.com" && url.pathname.startsWith("/upload/")) {
      const lines = String(init?.body).trim().split("\n").map((line) => JSON.parse(line));
      assert.equal(lines.length, 10);
      assert.equal(lines[0].contents[1].role, "model");
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer mock-adc");
      return Response.json({ name: "test-training.jsonl" });
    }
    if (url.hostname.endsWith(".rep.googleapis.com")) {
      if (url.pathname.endsWith("/tuningJobs")) {
        assert.match(JSON.parse(String(init?.body)).supervisedTuningSpec.trainingDatasetUri, /^gs:\/\/mock-tuning\//u);
        return Response.json({ name: tuneName, state: "JOB_STATE_RUNNING" });
      }
      if (url.pathname.endsWith("/tuningJobs/555999")) {
        return Response.json({ name: tuneName, state: "JOB_STATE_SUCCEEDED", tunedModel: { endpoint: `projects/${project}/locations/${region}/endpoints/778899` } });
      }
      if (url.pathname.endsWith("/endpoints/778899:generateContent")) {
        return Response.json({ candidates: [{ content: { parts: [{ text: "सह्याद्रीची भटकंती" }] } }] });
      }
    }
    if (url.hostname === "rupload.facebook.com") {
      assert.equal(new Headers(init?.headers).get("Authorization"), "OAuth mock-meta-publish");
      assert.equal(new Headers(init?.headers).get("file_size"), String(sample.length));
      const chunks: Uint8Array[] = [];
      for await (const part of init?.body as unknown as AsyncIterable<Uint8Array>) chunks.push(part);
      assert.deepEqual(Buffer.concat(chunks), sample);
      return Response.json({ success: true });
    }
    if (url.hostname === "graph.facebook.com") {
      const read = url.pathname.endsWith("/insights") || url.pathname.endsWith("/recent_media") || url.pathname.endsWith("/top_media") ||
        url.pathname.endsWith("/ig_hashtag_search") || (url.pathname.endsWith("/media") && init?.method === "GET");
      assert.equal(new Headers(init?.headers).get("Authorization"), read ? "Bearer mock-meta-read" : "Bearer mock-meta-publish");
      if (url.pathname.endsWith("/ig_hashtag_search")) {
        assert.equal(url.searchParams.get("q"), "सह्याद्री");
        return Response.json({ data: [{ id: "178001" }] });
      }
      if (url.pathname.endsWith("/recent_media") || url.pathname.endsWith("/top_media")) {
        return Response.json({ data: [{ id: "178002", like_count: 13, comments_count: 3 }] });
      }
      if (url.pathname.endsWith("/media") && init?.method === "GET") {
        return Response.json({ data: [
          { id: "178003", media_product_type: "REELS", caption: "राजगड", media_url: "https://scontent.example.cdninstagram.com/clip.mp4" },
          { id: "178009", media_product_type: "REELS", media_url: "https://example.invalid/clip.mp4" },
        ] });
      }
      if (url.pathname.endsWith("/insights")) {
        return Response.json({ data: [{ name: "views", values: [{ value: 95 }] }] });
      }
      if (url.pathname.endsWith("/media")) {
        assert.equal(JSON.parse(String(init?.body)).upload_type, "resumable");
        return Response.json({ id: "178004" });
      }
      if (url.pathname.endsWith("/media_publish")) {
        publishCount++;
        assert.equal(JSON.parse(String(init?.body)).creation_id, "178004");
        if (failNextPublish) { failNextPublish = false; throw new Error("simulated disconnect after Meta accepted"); }
        return Response.json({ id: "178005" });
      }
      if (url.pathname.endsWith("/178004")) {
        return Response.json({ status_code: publishCount ? "PUBLISHED" : "FINISHED" });
      }
    }
    if (url.hostname === "scontent.example.cdninstagram.com") {
      assert.equal(new Headers(init?.headers).get("Authorization"), null);
      assert.equal(init?.redirect, "error");
      return new Response(new Uint8Array(sample), { headers: { "Content-Type": "video/mp4" } });
    }
    throw new Error(`Unmocked request ${url.hostname}${url.pathname}`);
  };
  const integration = await createAdvancedRouter({ directory, env: apiEnv, transport, accessToken: async () => "mock-adc" });
  const app = express().use(integration.router);
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    function call(route: string, body?: Record<string, unknown> | FormData, profile = workspace) {
      const multipart = body instanceof FormData;
      return fetch(`${origin}${route}?${new URLSearchParams({ workspace: profile })}`, {
        method: body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${secret}`, ...(body && !multipart ? { "Content-Type": "application/json" } : {}) },
        body: multipart ? body : body ? JSON.stringify(body) : undefined,
      });
    }
    async function waitForState(id: string, target: string) {
      for (let i = 0; i < 40; i++) {
        const status = await call(`/jobs/${id}`);
        assert.ok(status.ok, await status.clone().text());
        const job = await status.json();
        if (job.state === target) return job;
        assert.notEqual(job.state, "failed", job.message);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.fail(`Job did not reach ${target}`);
    }

    assert.equal((await fetch(`${origin}/workspace`)).status, 401);
    const voiceSample = new FormData();
    voiceSample.set("workspace", workspace);
    voiceSample.set("sample", new Blob(["mock-wav"], { type: "audio/wav" }), "sample.wav");
    assert.equal((await fetch(`${origin}/voice-clone`, { method: "POST", body: voiceSample })).status, 401);
    assert.equal((await call("/voice-clone", voiceSample)).status, 400);
    voiceSample.set("consent", "true");
    const voiceCreated = await call("/voice-clone", voiceSample);
    assert.equal(voiceCreated.status, 201);
    const { handle, requiresVerification } = await voiceCreated.json();
    assert.equal(requiresVerification, true);
    assert.equal((await call("/voice-clone/speech", { workspace: "Puneri Khaugalli", handle, text: "नमस्कार" })).status, 404);
    assert.equal((await call("/voice-clone/speech", { workspace, handle: handle + "x", text: "नमस्कार" })).status, 404);
    assert.equal(await (await call("/voice-clone/speech", { workspace, handle, text: "नमस्कार" })).text(), "mock-mp3");
    assert.equal((await fetch(`${origin}/voice-clone`, { method: "DELETE",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ workspace, handle }) })).status, 204);
    assert.deepEqual(voiceRequests, ["POST /v1/voices/add", "POST /v1/text-to-speech/voice_test_123", "DELETE /v1/voices/voice_test_123"]);
    const caps = await (await call("/workspace")).json();
    assert.equal(caps.footage, true);
    assert.equal(caps.account, igAccount);
    assert.equal((await fetch(`${origin}/scene-image`, { method: "POST" })).status, 401);
    const image = await call("/scene-image", { workspace, prompt: "पुणेरी मिसळ" });
    assert.equal(image.headers.get("content-type"), "image/jpeg");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), Buffer.from("/9j/2Q==", "base64"));
    const pins = await fetch(`${origin}/pinterest/references?${new URLSearchParams({ workspace, term: "मिसळ" })}`,
      { headers: { Authorization: `Bearer ${secret}` } });
    assert.equal((await pins.json()).items[0].link, "https://www.pinterest.com/pin/381774/");
    assert.equal((await call("/footage", { workspace, prompt: "सह्याद्री", seconds: 99, resolution: "720p" })).status, 400);
    const footage = await call("/footage", { workspace, prompt: "सह्याद्री", seconds: 6, resolution: "720p" });
    assert.equal(footage.status, 202);
    const { id: footageId } = await footage.json();
    assert.equal((await call(`/jobs/${footageId}`, undefined, "Puneri Khaugalli")).status, 404);
    await waitForState(footageId, "completed");
    assert.deepEqual(Buffer.from(await (await call(`/footage/${footageId}/file`)).arrayBuffer()), sample);
    assert.equal(fileChecks, 2);

    const examples = Array.from({ length: 10 }, (_, i) => ({ prompt: `Prompt ${i}`, answer: `उत्तर ${i}` }));
    assert.equal((await call("/training", { workspace, name: "Invalid dataset", examples: examples.slice(0, 2) })).status, 400);
    const training = await call("/training", { workspace, name: "माझा model", examples });
    assert.equal(training.status, 202);
    const { id: modelId } = await training.json();
    await waitForState(modelId, "completed");
    const inference = await call(`/training/${modelId}/generate`, { prompt: "Reel script" });
    assert.equal((await inference.json()).content, "सह्याद्रीची भटकंती");

    const tagResult = await fetch(`${origin}/instagram/hashtag?${new URLSearchParams({ workspace, tag: "#सह्याद्री" })}`, { headers: { Authorization: `Bearer ${secret}` } });
    assert.equal((await tagResult.json()).recent[0].like_count, 13);
    assert.equal((await (await call("/instagram/insights")).json()).reels[0].metrics.views, 95);
    const reels = await (await call("/instagram/reel-clips")).json();
    assert.deepEqual(reels.clips[0], { id: "178003", caption: "राजगड" });
    assert.deepEqual(Buffer.from(await (await call("/instagram/reel-clips/178003")).arrayBuffer()), sample);
    assert.equal((await call("/instagram/reel-clips/178008")).status, 404);
    assert.equal((await call("/instagram/reel-clips/178009")).status, 502);

    const schedule = Date.now() + 60_000;
    function scheduleForm(id: string, account = igAccount) {
      const form = new FormData();
      form.set("workspace", workspace);
      form.set("requestId", id);
      form.set("account", account);
      form.set("mode", "schedule");
      form.set("scheduleAt", new Date(schedule).toISOString());
      form.set("caption", "सह्याद्रीची सकाळ");
      form.set("video", new Blob([new Uint8Array(sample)], { type: "video/mp4" }), "reel.mp4");
      return form;
    }
    assert.equal((await call("/instagram/publish", scheduleForm(randomUUID(), "12345"))).status, 409);
    const cancelled = randomUUID();
    assert.equal((await call("/instagram/publish", scheduleForm(cancelled))).status, 202);
    assert.equal((await (await call(`/instagram/publish/${cancelled}/cancel`, {})).json()).state, "cancelled");
    const scheduled = randomUUID();
    const queued = await call("/instagram/publish", scheduleForm(scheduled));
    assert.equal(queued.status, 202);
    assert.equal((await call("/instagram/publish", scheduleForm(scheduled))).status, 202);

    const restarted = await createAdvancedRouter({ directory, env: apiEnv, transport });
    await restarted.tick(schedule - 1);
    assert.equal(publishCount, 0);
    await restarted.tick(schedule + 1);
    await restarted.tick(schedule + 20_000);
    assert.equal(publishCount, 1);
    await restarted.tick(schedule + 55_000);
    await restarted.tick(schedule + 90_000);
    assert.equal(publishCount, 1);
    const persisted = JSON.parse(await (await import("node:fs/promises")).readFile(path.join(directory, "advanced", `${scheduled}.json`), "utf8"));
    assert.equal(persisted.state, "published");
    assert.ok(requests.some((request) => request.includes("rupload.facebook.com")));
  } finally {
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }
});
