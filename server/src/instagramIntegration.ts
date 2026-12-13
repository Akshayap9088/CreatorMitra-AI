import { createReadStream } from "node:fs";
import { rm, stat } from "node:fs/promises";
import { AdvancedStore, IntegrationError, apiJson } from "./advancedStore.js";
import type { PublishJob, Workspace } from "./advancedStore.js";

type Account = { id: string; token: string; version: string };
type MetaMedia = { id: string; caption?: string; timestamp?: string; permalink?: string; media_type?: string; media_product_type?: string; media_url?: string; like_count?: number; comments_count?: number };
const metaId = /^\d{5,32}$/u;
const clipLimit = 100 * 1024 * 1024;

export function createInstagramIntegration(env: NodeJS.ProcessEnv, transport: typeof fetch, store: AdvancedStore) {
  function account(workspace: Workspace, access: "read" | "publish"): Account | undefined {
    const prefix = workspace === "Satara Bloggers" ? "INSTAGRAM_SATARA" : "INSTAGRAM_PUNERI";
    const id = env[`${prefix}_ID`]?.trim();
    const token = env[`${prefix}_${access === "publish" ? "PAGE" : "USER"}_TOKEN`]?.trim();
    const version = env.INSTAGRAM_API_VERSION?.trim() || "v27.0";
    return id && metaId.test(id) && token && /^v\d{1,3}\.\d{1,2}$/u.test(version) ? { id, token, version } : undefined;
  }

  function requireAccount(workspace: Workspace, access: "read" | "publish"): Account {
    const config = account(workspace, access);
    if (!config) throw new IntegrationError(`या workspace साठी Instagram account आणि Meta ${access === "publish" ? "Page" : "User"} access token सेट करा.`, 503);
    return config;
  }

  function graph<T>(config: Account, endpoint: string, params?: Record<string, string>, body?: Record<string, string | boolean>) {
    const url = new URL(`https://graph.facebook.com/${config.version}/${endpoint}`);
    if (params) url.search = new URLSearchParams(params).toString();
    return apiJson<T>(transport, url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }, "Instagram");
  }

  async function hashtag(workspace: Workspace, tag: string) {
    const config = requireAccount(workspace, "read");
    const found = await graph<{ data?: { id: string }[] }>(config, "ig_hashtag_search", { user_id: config.id, q: tag });
    const id = found.data?.[0]?.id;
    if (!id || !metaId.test(id)) return { tag, recent: [], top: [], fetchedAt: new Date().toISOString() };
    const params = { user_id: config.id, fields: "id,caption,timestamp,permalink,media_type,like_count,comments_count", limit: "10" };
    const [recent, top] = await Promise.all([
      graph<{ data?: MetaMedia[] }>(config, `${id}/recent_media`, params),
      graph<{ data?: MetaMedia[] }>(config, `${id}/top_media`, params),
    ]);
    return { tag, recent: recent.data ?? [], top: top.data ?? [], fetchedAt: new Date().toISOString() };
  }

  async function insights(workspace: Workspace) {
    const config = requireAccount(workspace, "read");
    const result = await graph<{ data?: MetaMedia[] }>(config, `${config.id}/media`, {
      fields: "id,caption,timestamp,permalink,media_product_type,like_count,comments_count",
      limit: "25",
    });
    const reels = (result.data ?? []).filter((media) => media.media_product_type === "REELS" && metaId.test(media.id)).slice(0, 6);
    const data = await Promise.all(reels.map(async (media) => {
      try {
        const measured = await graph<{ data?: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(
          config, `${media.id}/insights`, { metric: "views,reach,shares,saved" },
        );
        const metrics = Object.fromEntries((measured.data ?? []).flatMap((item) => {
          const value = item.total_value?.value ?? item.values?.[0]?.value;
          return typeof value === "number" ? [[item.name, value]] : [];
        }));
        return { ...media, metrics };
      } catch {
        return { ...media, metrics: null };
      }
    }));
    return { reels: data, fetchedAt: new Date().toISOString() };
  }

  async function ownedReels(workspace: Workspace) {
    const config = requireAccount(workspace, "read");
    const result = await graph<{ data?: MetaMedia[] }>(config, `${config.id}/media`, {
      fields: "id,caption,media_product_type,media_url",
      limit: "50",
    });
    return (result.data ?? []).filter((item) => metaId.test(item.id) && item.media_product_type === "REELS" && item.media_url);
  }

  async function reelClips(workspace: Workspace) {
    return (await ownedReels(workspace)).map(({ id, caption }) => ({ id, caption }));
  }

  async function reelFile(workspace: Workspace, id: string) {
    if (!metaId.test(id)) throw new IntegrationError("Reel ID तपासा.", 400);
    const reel = (await ownedReels(workspace)).find((item) => item.id === id);
    if (!reel?.media_url) throw new IntegrationError("या Instagram खात्यात Reel सापडली नाही.", 404);
    const url = URL.parse(reel.media_url);
    if (!url || url.protocol !== "https:" || url.port || url.username || url.password ||
      !/(?:^|\.)(?:cdninstagram\.com|fbcdn\.net)$/iu.test(url.hostname)) {
      throw new IntegrationError("Instagram ने मान्य video URL दिली नाही.", 502);
    }
    const response = await transport(url, { redirect: "error", signal: AbortSignal.timeout(45_000) });
    if (!response.ok || !response.body || response.headers.get("content-type")?.split(";")[0] !== "video/mp4") {
      await response.body?.cancel();
      throw new IntegrationError("Instagram वरून MP4 मिळाला नाही.", 502);
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    try {
      if (Number(response.headers.get("content-length")) > clipLimit) throw new IntegrationError("Reel 100 MB पेक्षा मोठी आहे.", 413);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        loaded += value.length;
        if (loaded > clipLimit) throw new IntegrationError("Reel 100 MB पेक्षा मोठी आहे.", 413);
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    if (!loaded) throw new IntegrationError("Instagram वरून रिकामी file मिळाली.", 502);
    return Buffer.concat(chunks, loaded);
  }

  async function processPublish(job: PublishJob, now: number) {
    const config = requireAccount(job.workspace, "publish");
    if (config.id !== job.account) {
      await store.save({ ...job, state: "attention", message: "Workspace चे Instagram account बदलले आहे. जुने schedule तपासा." });
      return;
    }
    if (job.state === "scheduled") {
      const file = store.file(job.id);
      const size = (await stat(file)).size;
      await store.save({ ...job, state: "uploading", startedAt: now });
      const container = await graph<{ id: string }>(config, `${config.id}/media`, undefined, {
        media_type: "REELS", upload_type: "resumable", caption: job.caption, share_to_feed: true,
      });
      if (!metaId.test(container.id)) throw new IntegrationError("Instagram container ID मिळाला नाही.");
      await store.save({ ...job, container: container.id, state: "uploading", startedAt: now });
      const uploaded = await apiJson<{ success?: boolean }>(transport,
        new URL(`https://rupload.facebook.com/ig-api-upload/${config.version}/${container.id}`),
        {
          method: "POST",
          headers: { Authorization: `OAuth ${config.token}`, offset: "0", file_size: String(size), "Content-Length": String(size), "Content-Type": "application/octet-stream" },
          body: createReadStream(file) as unknown as BodyInit,
          signal: AbortSignal.timeout(180_000),
          duplex: "half",
        } as RequestInit, "Instagram video upload",
      );
      if (!uploaded.success) throw new IntegrationError("Instagram ने upload पूर्ण केल्याची पुष्टी दिली नाही.");
      await store.save({ ...job, container: container.id, state: "processing", startedAt: now, nextCheck: now + 15_000 });
      return;
    }
    if (!job.container || !metaId.test(job.container)) throw new IntegrationError("Instagram container सापडला नाही.");
    const { status_code } = await graph<{ status_code?: string }>(config, job.container, { fields: "status_code" });
    if (job.state === "publishing") {
      await store.save({ ...job, state: status_code === "PUBLISHED" ? "published" : "attention",
        message: status_code === "PUBLISHED" ? "Instagram ने प्रकाशनाची पुष्टी केली." : "मागील प्रकाशनाचा निकाल अनिश्चित आहे. Instagram वर तपासा." });
      if (status_code === "PUBLISHED") await rm(store.file(job.id), { force: true }).catch(() => undefined);
      return;
    }
    if (status_code === "IN_PROGRESS" && now - (job.startedAt ?? now) < 30 * 60_000) {
      await store.save({ ...job, nextCheck: now + 30_000 });
      return;
    }
    if (status_code === "PUBLISHED") {
      await store.save({ ...job, state: "published", message: "Instagram ने प्रकाशनाची पुष्टी केली." });
      await rm(store.file(job.id), { force: true }).catch(() => undefined);
      return;
    }
    if (status_code !== "FINISHED") {
      await store.save({ ...job, state: "failed", message: `Instagram container प्रकाशित करण्यास तयार झाला नाही (${status_code === "ERROR" || status_code === "EXPIRED" ? status_code : "timeout"}).` });
      return;
    }
    await store.save({ ...job, state: "publishing", nextCheck: now + 30_000 });
    const published = await graph<{ id?: string }>(config, `${config.id}/media_publish`, undefined, { creation_id: job.container });
    if (!published.id || !metaId.test(published.id)) throw new IntegrationError("Instagram कडून published media ID मिळाला नाही.");
    await store.save({ ...job, state: "published", mediaId: published.id });
    await rm(store.file(job.id), { force: true }).catch(() => undefined);
  }

  async function tick(now = Date.now()) {
    const due = [...store.jobs.values()].filter((job): job is PublishJob => job.kind === "publish" && (
      job.state === "scheduled" && Date.parse(job.scheduleAt) <= now ||
      (job.state === "processing" || job.state === "publishing") && (job.nextCheck ?? 0) <= now ||
      job.state === "uploading"
    ) && !store.active.has(job.id)).sort((a, b) => Date.parse(a.scheduleAt) - Date.parse(b.scheduleAt));
    for (const next of due.slice(0, 5)) {
      if (store.active.has(next.id) || store.jobs.get(next.id) !== next) continue;
      await store.exclusive(next.id, async () => {
        if (next.state === "uploading") {
          await store.save({ ...next, state: "attention", message: "Upload दरम्यान server थांबला. Instagram मध्ये container तपासा." });
          return;
        }
        try { await processPublish(next, now); }
        catch (error) {
          const current = store.jobs.get(next.id) as PublishJob;
          if (current.state === "publishing") {
            const expired = now - (current.startedAt ?? now) >= 30 * 60_000;
            await store.save({ ...current, state: expired ? "attention" : "publishing", nextCheck: now + 30_000,
              message: expired ? "प्रकाशनाची पुष्टी मिळाली नाही. Instagram वर तपासा." : "Meta कडून प्रकाशनाची पुष्टी तपासत आहे." });
          } else if (current.state === "processing" && now - (current.startedAt ?? now) < 30 * 60_000 &&
            error instanceof IntegrationError && (!error.upstreamStatus || error.upstreamStatus >= 500 || error.upstreamStatus === 429)) {
            await store.save({ ...current, nextCheck: now + 60_000, message: "Meta status पुन्हा तपासला जाईल." });
          } else {
            await store.save({ ...current, state: "failed", message: error instanceof IntegrationError ? error.message : "Publishing प्रक्रिया पूर्ण झाली नाही." });
          }
        }
      });
    }
  }

  return { account, requireAccount, hashtag, insights, reelClips, reelFile, tick };
}
