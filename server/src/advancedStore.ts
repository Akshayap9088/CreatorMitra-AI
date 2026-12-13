import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export const workspaces = ["Satara Bloggers", "Puneri Khaugalli"] as const;
export type Workspace = typeof workspaces[number];

export function isWorkspace(value: unknown): value is Workspace {
  return workspaces.some((workspace) => workspace === value);
}

type JobBase = { id: string; workspace: Workspace; createdAt: string; message?: string };
export type FootageJob = JobBase & {
  kind: "footage"; state: "starting" | "running" | "completed" | "failed";
  prompt: string; seconds: number; operation?: string;
};
export type TrainingJob = JobBase & {
  kind: "training"; state: "starting" | "running" | "completed" | "failed" | "cancelled";
  name: string; operation?: string; endpoint?: string;
};
export type PublishJob = JobBase & {
  kind: "publish"; caption: string; scheduleAt: string; account: string;
  state: "scheduled" | "uploading" | "processing" | "publishing" | "published" | "failed" | "attention" | "cancelled";
  container?: string; nextCheck?: number; startedAt?: number; mediaId?: string;
};
export type AdvancedJob = FootageJob | TrainingJob | PublishJob;

export class AdvancedStore {
  readonly jobs = new Map<string, AdvancedJob>();
  readonly active = new Set<string>();
  readonly directory: string;

  constructor(directory: string) {
    this.directory = path.resolve(directory);
  }

  async open() {
    await mkdir(this.directory, { recursive: true });
    const files = await readdir(this.directory);
    for (const name of files.filter((file) => /^[0-9a-f-]{36}\.json$/u.test(file))) {
      const job = JSON.parse(await readFile(path.join(this.directory, name), "utf8")) as AdvancedJob;
      if (name !== `${job.id}.json` || !isWorkspace(job.workspace)) throw new Error("Invalid CreatorMitra job record");
      this.jobs.set(job.id, job);
    }
  }

  file(id: string) {
    return path.join(this.directory, `${id}.mp4`);
  }

  async save(job: AdvancedJob) {
    const target = path.join(this.directory, `${job.id}.json`);
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify(job), { mode: 0o600 });
      await rename(temporary, target);
      this.jobs.set(job.id, job);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async exclusive<T>(id: string, action: () => Promise<T>): Promise<T> {
    if (this.active.has(id)) throw new IntegrationError("हे काम सध्या चालू आहे. थोड्या वेळाने पुन्हा तपासा.", 409);
    this.active.add(id);
    try { return await action(); }
    finally { this.active.delete(id); }
  }
}

export class IntegrationError extends Error {
  constructor(message: string, readonly status = 502, readonly upstreamStatus?: number) { super(message); }
}

export async function apiJson<T>(transport: typeof fetch, url: URL, init: RequestInit, label: string): Promise<T> {
  let result: Response;
  try {
    result = await transport(url, { ...init, redirect: "error", signal: init.signal ?? AbortSignal.timeout(30_000) });
  } catch {
    throw new IntegrationError(`${label} शी जोडणी झाली नाही.`);
  }
  if (!result.ok) {
    await result.body?.cancel().catch(() => undefined);
    throw new IntegrationError(`${label} ने विनंती नाकारली (HTTP ${result.status}). Permissions, configuration आणि quota तपासा.`, 502, result.status);
  }
  try { return await result.json() as T; }
  catch { throw new IntegrationError(`${label} चा response वाचता आला नाही.`); }
}
