import { useEffect, useRef, useState } from "react";
import { listReelProjects } from "./reelProject";
import type { ReelProject, ReelProjectEntry } from "./reelProject";
import type { Scene } from "./reel";
import type { TypingProps } from "./ResearchPanel";

export type ProjectAction = { kind: "save" | "new" } | { kind: "open"; id: string };

export default function ReelProjectTools({ workspace, project, typingProps, save }: {
  workspace: string; project: ReelProject; typingProps: TypingProps;
  save: (name: string, action: ProjectAction) => Promise<ReelProjectEntry[]>;
}) {
  const [entries, setEntries] = useState<ReelProjectEntry[]>([]);
  const [name, setName] = useState<string>();
  const [selected, setSelected] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    void listReelProjects(workspace).then((value) => { if (active && value) setEntries(value); }).catch(() => {
      if (active) setStatus("Saved projects उघडता आले नाहीत.");
    });
    return () => { active = false; };
  }, [workspace]);

  async function apply(action: ProjectAction) {
    try {
      setEntries(await save(name ?? project.projectName ?? "", action));
      setName(undefined);
      setSelected("");
      setStatus(action.kind === "new" ? "नवीन project तयार झाला." : action.kind === "open" ? "Saved project उघडला." : "Project जतन झाला.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Project जतन झाला नाही.");
    }
  }

  return <section className="tool-panel tool-stack" aria-label="Reel projects">
    <div className="tool-section-heading"><h3>Projects</h3><span>{project.projectName || "Untitled Reel"}</span></div>
    <div className="tool-actions">
      <label className="field-stack">Project नाव<input {...typingProps(name ?? project.projectName ?? "", setName)} maxLength={60} /></label>
      <button type="button" className="secondary-button" onClick={() => void apply({ kind: "save" })}>Save project</button>
      <button type="button" className="primary-button" onClick={() => void apply({ kind: "new" })}>New project</button>
    </div>
    <div className="tool-actions">
      <label className="field-stack">Saved projects<select value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">निवडा</option>
        {entries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
      <button type="button" className="secondary-button" disabled={!selected || selected === project.projectId}
        onClick={() => void apply({ kind: "open", id: selected })}>Open project</button>
    </div>
    {status && <p role="status">{status}</p>}
  </section>;
}

export function ScriptStoryboard({ scenes, script, onScene }: { scenes: Scene[]; script: string; onScene: (id: string) => void }) {
  const screen = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(35);
  const [size, setSize] = useState(28);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let previous = 0;
    let position = screen.current?.scrollTop ?? 0;
    const step = (now: number) => {
      const node = screen.current;
      if (!node) return;
      if (previous) position += speed * Math.min(0.05, (now - previous) / 1000);
      previous = now; node.scrollTop = position;
      if (position >= node.scrollHeight - node.clientHeight) { setPlaying(false); return; }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, size]);

  return <details className="tool-panel editor-details" onToggle={(event) => { if (!event.currentTarget.open) setPlaying(false); }}><summary>Storyboard आणि Marathi Teleprompter</summary><div className="tool-stack">
    <ol className="reel-storyboard">{scenes.map((scene, index) => <li key={scene.id}>
      <button type="button" className="secondary-button" onClick={() => onScene(scene.id)}>{index + 1} · {scene.seconds.toFixed(1)} s · {scene.caption || scene.cues?.[0]?.text || scene.media?.name || "दृश्य"}</button>
    </li>)}</ol>
    <div ref={screen} className="teleprompter-display" style={{ fontSize: size }} lang="mr" tabIndex={0}>{script || "Script लिहा."}</div>
    <div className="tool-actions">
      <button type="button" className="primary-button" disabled={!script.trim()} onClick={() => setPlaying(!playing)}>{playing ? "Teleprompter थांबवा" : "Teleprompter सुरू करा"}</button>
      <button type="button" className="secondary-button" onClick={() => { if (screen.current) screen.current.scrollTop = 0; }}>सुरुवातीला जा</button>
      <label className="field-stack">Scroll speed<input type="range" min="10" max="120" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></label>
      <label className="field-stack">Teleprompter अक्षर आकार<input type="range" min="18" max="62" value={size} onChange={(event) => setSize(Number(event.target.value))} /></label>
    </div>
  </div></details>;
}
