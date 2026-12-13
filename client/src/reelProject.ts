import type { ReelStyle, Scene } from "./reel";
import type { AudioTrack } from "./reelAudio";
import type { VoiceFilters } from "./voiceFilters";

export type EditorFont = { id: string; name: string; file: File };

export type ReelProject = {
  projectId?: string;
  projectName?: string;
  script: string;
  target: number;
  scenes: Scene[];
  style: ReelStyle;
  resolution: 720 | 1080 | 2160;
  voiceLanguage: "mr" | "hi" | "en";
  voice?: File;
  voiceFilters?: VoiceFilters;
  voiceClone?: { handle: string; requiresVerification: boolean };
  narration?: Record<string, Blob>;
  thumbnail?: Blob;
  music?: File;
  musicVolume: number;
  customFont?: File;
  fonts?: EditorFont[];
  tracks?: AudioTrack[];
};

function openProjects() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("creatormitra-reels", 1);
    request.onupgradeneeded = () => { request.result.createObjectStore("projects"); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readEditorProject<Project>(workspace: string) {
  const database = await openProjects();
  try {
    return await new Promise<Project | undefined>((resolve, reject) => {
      const request = database.transaction("projects", "readonly").objectStore("projects").get(workspace);
      request.onsuccess = () => resolve(request.result as Project | undefined);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

export async function writeEditorProject<Project>(workspace: string, project: Project) {
  const database = await openProjects();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("projects", "readwrite");
      transaction.objectStore("projects").put(project, workspace);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export const readReelProject = readEditorProject<ReelProject>;
export const writeReelProject = writeEditorProject<ReelProject>;

export type ReelProjectEntry = { id: string; name: string };

export function listReelProjects(workspace: string) {
  return readEditorProject<ReelProjectEntry[]>(`reel-library:${workspace}`);
}

export async function changeReelProject(workspace: string, current: ReelProject, name: string,
  action: { kind: "save" } | { kind: "new"; project: ReelProject } | { kind: "open"; id: string }) {
  const database = await openProjects();
  const prefix = `reel-library:${workspace}`;
  try {
    return await new Promise<{ project: ReelProject; entries: ReelProjectEntry[] }>((resolve, reject) => {
      const transaction = database.transaction("projects", "readwrite");
      const store = transaction.objectStore("projects");
      const listing = store.get(prefix);
      let failure: Error | undefined;
      let result: { project: ReelProject; entries: ReelProjectEntry[] };
      const named = name.trim();
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("Project जतन झाला नाही."));
      transaction.oncomplete = () => resolve(result);
      listing.onsuccess = () => {
        const entries = (listing.result as ReelProjectEntry[] | undefined) ?? [];
        const saved = { ...current, projectId: current.projectId ?? crypto.randomUUID(),
          projectName: named || current.projectName || current.script.trim().split(/\r?\n/u)[0].slice(0, 48) || "Untitled Reel" };
        function commit(project: ReelProject) {
          const next = [{ id: saved.projectId, name: saved.projectName }, ...entries.filter(({ id }) => id !== saved.projectId)];
          store.put(saved, `${prefix}:${saved.projectId}`);
          store.put(next, prefix);
          store.put(project, workspace);
          result = { project, entries: next };
        }
        if (action.kind === "save" || (action.kind === "open" && action.id === current.projectId)) commit(saved);
        else if (action.kind === "new") commit(action.project);
        else {
          const opened = store.get(`${prefix}:${action.id}`);
          opened.onsuccess = () => {
            const project = opened.result as ReelProject | undefined;
            const entry = entries.find(({ id }) => id === action.id);
            if (!project || !entry) {
              failure = new Error("Saved project सापडला नाही.");
              transaction.abort();
              return;
            }
            commit({ ...project, projectId: entry.id, projectName: entry.name });
          };
        }
      };
    });
  } finally {
    database.close();
  }
}
