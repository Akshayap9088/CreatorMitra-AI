import { useEffect, useMemo, useRef, useState } from "react";
import { captionRange, cueStyle, defaultSubtitle, downloadBlob, loadReelVisual, newScene, parseSrt, planScenes, reelTimings, renderReel, sceneCues, splitScene, toSrt } from "./reel";
import type { CueStyle } from "./reel";
import type { Scene } from "./reel";
import { changeReelProject, readEditorProject, readReelProject, writeEditorProject, writeReelProject } from "./reelProject";
import type { ReelProject } from "./reelProject";
import { generateReelVoice, requestClonedSpeech } from "./reelVoice";
import { autoEditReel } from "./reelAutoEdit";
import { sourceInstagramClips } from "./reelSources";
import { categoryNames, guides } from "./creatorResearch";
import type { Category } from "./creatorResearch";
import type { TypingProps } from "./ResearchPanel";
import { transliterateMarathi } from "./marathi";
import ReelStage from "./ReelStage";
import ReelSubtitleTools, { bundledFonts } from "./ReelSubtitleTools";
import ReelTrackTools, { ReelLogoTools } from "./ReelTrackTools";
import SceneVisualTools from "./SceneVisualTools";
import { suggestSceneArt } from "./reelArt";
import type { ReelAudio } from "./reelAudio";
import CaptionTimelineTools from "./CaptionTimelineTools";
import { mergeFonts, useFontLibrary } from "./FontLibrary";
import { prepareMarathiFont } from "./bundledFont";
import AutoCaptionStudio from "./AutoCaptionStudio";
import TypographyStudio from "./TypographyStudio";
import { applyCaptionPreset } from "./captionPresets";
import { toAss, toVtt } from "./reelCaptions";
import ReelProjectTools, { ScriptStoryboard } from "./ReelProjectTools";
import type { ProjectAction } from "./ReelProjectTools";
import ReelVoiceTools from "./ReelVoiceTools";
import { defaultVoiceFilters } from "./voiceFilters";
import AdvancedStudio from "./AdvancedStudio";
import type { AdvancedSection } from "./AdvancedStudio";

export default function ReelBuilder({ workspace, seed, categories, typingProps, onUseSubtitles, incomingFootage, onImported, advancedToken, setAdvancedToken, incomingLogo, onLogoImported, onOpenLogo }: {
  workspace: string;
  seed: string;
  categories: Category[];
  typingProps: TypingProps;
  onUseSubtitles: (srt: string) => void;
  incomingFootage?: { file: File; seconds: number; subtitles?: string };
  onImported: () => void;
  advancedToken: string;
  setAdvancedToken: (token: string) => void;
  incomingLogo?: File;
  onLogoImported: () => void;
  onOpenLogo: () => void;
}) {
  const initial: ReelProject = {
    script: seed,
    target: 30,
    scenes: [],
    style: { font: bundledFonts[0][0], align: "center", position: "bottom", size: 44, fit: "cover", accent: workspace === "Puneri Khaugalli" ? "#f7b767" : "#ace2ad" },
    resolution: 1080,
    voiceLanguage: "mr",
    musicVolume: 0.18,
  };
  const [project, setProject] = useState(initial);
  const [hydrated, setHydrated] = useState(false);
  const [managingProject, setManagingProject] = useState(false);
  const [session, setSession] = useState(0);
  const [voiceProfile, setVoiceProfile] = useState<ReelProject["voiceClone"]>();
  const [useCloudVoice, setUseCloudVoice] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [cueId, setCueId] = useState("primary");
  const [srtImport, setSrtImport] = useState("");
  const library = useFontLibrary();
  const [voicePreview, setVoicePreview] = useState("");
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [fontLoaded, setFontLoaded] = useState<File>();
  const [proposal, setProposal] = useState<Scene[]>();
  const [undo, setUndo] = useState<{ project: Pick<ReelProject, "scenes" | "narration" | "voice" | "voiceLanguage" | "thumbnail" | "style">; selectedId: string }>();
  const [footage, setFootage] = useState<File[]>([]);
  const [autoLanguage, setAutoLanguage] = useState<ReelProject["voiceLanguage"]>();
  const [instagramSource, setInstagramSource] = useState(false);
  const [cloudTools, setCloudTools] = useState(false);
  const [cloudSection, setCloudSection] = useState<AdvancedSection>("footage");
  const [autoStatus, setAutoStatus] = useState("");
  const [task, setTask] = useState<"auto" | "voice" | "export" | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [storageFailed, setStorageFailed] = useState(false);
  const [result, setResult] = useState<{ url: string; extension: string; blob: Blob }>();
  const [finalizing, setFinalizing] = useState(false);
  const playhead = useRef(0);
  const dragScene = useRef<string>();
  const resultPanel = useRef<HTMLElement>(null);
  const currentTask = useRef<AbortController | null>(null);
  const latest = useRef(project);
  const activeSession = useRef(0);
  const saveTimer = useRef<number>();
  const switching = useRef(false);
  const voiceProfileKey = `reel-voice:${workspace}`;
  const initialSeed = useRef(seed);
  const initialFootage = useRef(incomingFootage);
  const initialLogo = useRef(incomingLogo);
  const onImportedRef = useRef(onImported);
  const onLogoImportedRef = useRef(onLogoImported);
  const selected = project.scenes.find((scene) => scene.id === selectedId) ?? project.scenes[0];
  const selectedIndex = selected ? project.scenes.indexOf(selected) : 0;
  const { starts, duration } = useMemo(() => reelTimings(project.scenes), [project.scenes]);
  const locked = task !== null || finalizing || !hydrated || managingProject;
  const fonts = mergeFonts(library.fonts, project.fonts ?? []);
  const customFile = project.style.font === "Imported subtitle font" ? project.customFont : fonts.find((font) => font.id === project.style.font)?.file;

  useEffect(() => {
    let active = true;
    void Promise.all([
      readReelProject(workspace),
      readEditorProject<{ clone?: ReelProject["voiceClone"] }>(voiceProfileKey),
    ]).catch(() => {
      if (active) setStorageFailed(true);
      return [undefined, undefined] as const;
    }).then(async ([saved, voice]) => {
      if (!voice && saved?.voiceClone) {
        await writeEditorProject(voiceProfileKey, { clone: saved.voiceClone }).catch(() => {
          if (active) setStorageFailed(true);
        });
      }
      if (!active) return;
      setVoiceProfile(voice ? voice.clone : saved?.voiceClone);
      const source = initialFootage.current;
      if (saved?.fonts?.length) library.addFonts(saved.fonts);
      const added = source ? { ...newScene("", source.seconds), media: source.file,
        cues: source.subtitles ? parseSrt(source.subtitles).filter((cue) => cue.start < source.seconds) : undefined } : undefined;
      const logoFile = initialLogo.current;
      if (saved || added || logoFile) setProject((current) => {
        const restored = saved ?? current;
        return {
          ...restored,
          script: initialSeed.current || restored.script,
          scenes: added ? [...restored.scenes, added] : restored.scenes,
          style: logoFile ? { ...restored.style, logo: { position: "top-right", size: 0.18, opacity: 0.9, ...restored.style.logo, file: logoFile } } : restored.style,
        };
      });
      if (added) {
        setSelectedId(added.id);
        setStatus(source?.subtitles ? "Video आणि subtitles timeline मध्ये जोडले." : "Video स्वतंत्र scene म्हणून timeline मध्ये जोडला.");
        initialFootage.current = undefined;
        onImportedRef.current();
      }
      if (logoFile) {
        initialLogo.current = undefined;
        onLogoImportedRef.current();
        setStatus("Logo Studio मधला लोगो Reel overlay मध्ये जोडला.");
      }
      setHydrated(true);
    });
    return () => { active = false; };
  }, [voiceProfileKey, workspace]);

  useEffect(() => {
    if (!hydrated) return;
    latest.current = project;
    const timer = window.setTimeout(() => {
      if (switching.current) return;
      void writeReelProject(workspace, project).catch(() => setStorageFailed(true));
    }, 300);
    saveTimer.current = timer;
    return () => clearTimeout(timer);
  }, [hydrated, project, workspace]);

  useEffect(() => {
    if (!hydrated) return;
    return () => {
      if (!switching.current) void writeReelProject(workspace, latest.current).catch(() => undefined);
    };
  }, [hydrated, workspace]);

  useEffect(() => () => {
    currentTask.current?.abort();
    currentTask.current = null;
  }, []);

  useEffect(() => {
    if (!result) return;
    resultPanel.current?.scrollIntoView({ block: "nearest" });
    return () => URL.revokeObjectURL(result.url);
  }, [result]);
  useEffect(() => () => { if (voicePreview) URL.revokeObjectURL(voicePreview); }, [voicePreview]);

  useEffect(() => {
    if (!customFile) return;
    let active = true;
    let face: FontFace | undefined;
    void (project.style.font === "Imported subtitle font" ? customFile.arrayBuffer().then(async (bytes) => {
      face = await new FontFace(project.style.font, bytes, { weight: "400 700" }).load();
      if (active) document.fonts.add(face);
    }) : prepareMarathiFont(project.style.font, 700)).then(() => {
      if (active) setFontLoaded(customFile);
    }).catch(() => { if (active) setStatus("Font file वाचता आली नाही. Unicode TTF, OTF किंवा WOFF2 निवडा."); });
    return () => { active = false; if (face) document.fonts.delete(face); };
  }, [customFile, project.style.font]);

  const style = useMemo(() => customFile && fontLoaded !== customFile
    ? { ...project.style, font: bundledFonts[0][0] } : project.style, [project.style, customFile, fontLoaded]);
  const audio: ReelAudio = useMemo(() => ({
    narration: new Map(Object.entries(project.narration ?? {})), voice: project.voice, music: project.music,
    musicVolume: project.musicVolume, tracks: project.tracks, voiceFilters: project.voiceFilters,
  }), [project.narration, project.voice, project.music, project.musicVolume, project.tracks, project.voiceFilters]);
  const syntheticVoice = project.scenes.map((scene) => project.narration?.[scene.id]).find(Boolean);

  function update(patch: Partial<ReelProject>) {
    setResult(undefined);
    setProject((previous) => ({ ...previous, ...patch }));
  }

  async function saveProject(name: string, action: ProjectAction) {
    if (switching.current || currentTask.current || voiceBusy) throw new Error("चालू काम पूर्ण झाल्यावर project बदला.");
    switching.current = true;
    clearTimeout(saveTimer.current);
    setManagingProject(true);
    try {
      const result = await changeReelProject(workspace, latest.current, name, action.kind === "new"
        ? { kind: "new", project: { ...initial, script: "" } } : action.kind === "open" ? action : { kind: "save" });
      latest.current = result.project;
      setProject(result.project);
      if (action.kind !== "save") {
        activeSession.current += 1;
        setSession(activeSession.current);
        setResult(undefined); setProposal(undefined); setUndo(undefined); setVoicePreview("");
        setAutoStatus(""); setStatus(""); setFootage([]); setAutoLanguage(undefined); setSrtImport("");
        selectScene(result.project.scenes[0]?.id ?? "");
        playhead.current = 0;
      }
      return result.entries;
    } finally {
      switching.current = false;
      setManagingProject(false);
    }
  }

  function saveVoiceProfile(clone: ReelProject["voiceClone"]) {
    setVoiceProfile(clone);
    if (!clone) setUseCloudVoice(false);
    void writeEditorProject(voiceProfileKey, { clone }).catch(() => setStorageFailed(true));
  }

  function updateScene(id: string, patch: Partial<Scene>) {
    setResult(undefined);
    const current = project.scenes.find((scene) => scene.id === id);
    const textChanged = patch.caption !== undefined && patch.caption !== current?.caption ||
      patch.cues !== undefined && patch.cues.map(({ text }) => text.trim()).filter(Boolean).join("\n") !==
      (current?.cues ?? []).map(({ text }) => text.trim()).filter(Boolean).join("\n");
    setProject((previous) => ({
      ...previous,
      scenes: previous.scenes.map((scene) => scene.id === id ? { ...scene, ...patch } : scene),
      narration: textChanged && previous.narration
        ? Object.fromEntries(Object.entries(previous.narration).filter(([key]) => key !== id)) : previous.narration,
    }));
    if (textChanged) setVoicePreview("");
  }

  function discardVoice() {
    update({ narration: undefined });
    setVoicePreview("");
  }

  function rememberTimeline() {
    const { scenes, narration, voice, voiceLanguage, thumbnail, style } = project;
    setUndo({ project: { scenes, narration, voice, voiceLanguage, thumbnail, style }, selectedId });
  }

  function applyTimeline(scenes: Scene[], preserve: boolean) {
    rememberTimeline();
    const next = preserve ? project.scenes.map((current, index) => {
      const planned = scenes[index];
      if (!planned) return current;
      const ratio = current.seconds / planned.seconds;
      const manual = (current.cues ?? []).filter((cue) => !cue.generated);
      const plannedCues = (planned.cues ?? []).map((cue) => ({ ...cue, start: cue.start * ratio, end: cue.end * ratio }));
      return { ...current, caption: planned.caption, art: planned.art, cues: [...manual, ...plannedCues],
        captionOut: planned.captionOut !== undefined ? planned.captionOut * ratio : (current.cues ?? []).some((cue) => cue.generated) ? undefined : current.captionOut };
    })
      .concat(scenes.slice(project.scenes.length)) : scenes;
    discardVoice();
    update({ scenes: next });
    setSelectedId(next[0].id);
    setCueId("primary");
    playhead.current = 0;
    setProposal(undefined);
    setResult(undefined);
    setStatus(preserve ? "Script अद्ययावत झाला. सध्याचे फोटो, clips, crop आणि scene वेळा जतन झाले."
      : `${next.length} motion scenes आणि subtitle clips तयार झाले.`);
  }

  function makeTimeline() {
    const category = categories[0] ?? "vlog";
    const scenes = planScenes(project.script, project.target).map((scene, index) =>
      ({ ...scene, art: suggestSceneArt(sceneCues(scene).map(({ text }) => text).join(" "), category, index) }));
    if (!scenes.length) { setStatus("आधी script किंवा narration लिहा."); return; }
    if (project.scenes.length) setProposal(scenes);
    else applyTimeline(scenes, false);
  }

  function importSubtitles() {
    const captions = parseSrt(srtImport);
    if (!captions.some((cue) => cue.start < duration)) { setStatus("Timeline च्या वेळेत येणारी वैध SRT captions द्या."); return; }
    rememberTimeline();
    update({ scenes: project.scenes.map((scene, index) => {
      const offset = starts[index];
      const cues = captions.filter((cue) => cue.start < offset + scene.seconds && cue.end > offset)
        .map((cue) => ({ ...cue, start: Math.max(0, cue.start - offset), end: Math.min(scene.seconds, cue.end - offset) }));
      return { ...scene, caption: "", captionIn: undefined, captionOut: undefined, captionStyle: undefined, cues };
    }), narration: undefined });
    setVoicePreview(""); setCueId("primary"); setSrtImport(""); setStatus("SRT captions scene timeline वर लावले.");
  }

  function moveScene(index: number, direction: number) {
    rememberTimeline();
    const scenes = [...project.scenes];
    const next = index + direction;
    [scenes[index], scenes[next]] = [scenes[next], scenes[index]];
    update({ scenes });
  }

  function splitAtPlayhead() {
    const index = project.scenes.findIndex((scene, at) => playhead.current >= starts[at] && playhead.current < starts[at] + scene.seconds);
    const scene = project.scenes[index];
    const split = scene && splitScene(scene, playhead.current - starts[index]);
    if (!split) { setStatus("कटसाठी playhead scene मध्ये हलवा. दोन्ही भाग किमान 1 सेकंद ठेवा."); return; }
    rememberTimeline();
    update({
      scenes: [...project.scenes.slice(0, index), ...split, ...project.scenes.slice(index + 1)],
      narration: project.narration && Object.fromEntries(Object.entries(project.narration).filter(([id]) => id !== scene.id)),
    });
    setSelectedId(split[1].id);
    setStatus("Playhead वर scene कट झाला.");
  }

  function assignFile(file: File | undefined, type: "media" | "audio", apply: (file: File) => void) {
    if (!file) return;
    const recognized = type === "audio" ? file.type.startsWith("audio/") : /^(image|video)\//.test(file.type);
    const limit = 100;
    if (!recognized || !file.size || file.size > limit * 1024 * 1024) {
      setStatus(`योग्य format मधील ${limit} MB पर्यंतची file निवडा.`);
      return;
    }
    apply(file);
    setStatus("");
  }

  function arrangeMedia(files: FileList | null) {
    const remaining = Array.from(files ?? []).filter((file) =>
      /^(image|video)\//.test(file.type) && file.size > 0 && file.size <= 100 * 1024 * 1024);
    const supplied = remaining.length;
    if (!supplied) {
      setStatus("100 MB पर्यंतचे फोटो किंवा clips निवडा.");
      return;
    }
    const scenes = project.scenes.map((scene) => {
      if (scene.media || !remaining.length) return scene;
      const caption = sceneCues(scene).map(({ text }) => text).join(" ").normalize("NFC").toLowerCase();
      const match = remaining.findIndex((file) => {
        const words = file.name.replace(/\.[^.]+$/, "").toLowerCase().normalize("NFC").match(/[\p{L}\p{M}]{3,}/gu) ?? [];
        return words.some((word) => caption.includes(word) || caption.includes(transliterateMarathi(word)));
      });
      const [media] = remaining.splice(Math.max(0, match), 1);
      return { ...scene, media, visualSource: undefined };
    });
    update({ scenes });
    setStatus(`${supplied - remaining.length} media files रिकाम्या scenes मध्ये लावल्या. ${remaining.length ? `उरलेल्या ${remaining.length} files साठी scene जोडा.` : ""}`.trim());
  }

  async function run(kind: "auto" | "voice" | "export") {
    if (currentTask.current || voiceBusy || !hydrated || (kind !== "auto" && (!project.scenes.length || duration > 90)) ||
      (kind === "export" && customFile && fontLoaded !== customFile)) return;
    const controller = new AbortController();
    currentTask.current = controller;
    setTask(kind);
    setProgress(0);
    setStatus("");
    try {
      if (kind === "auto") {
        const voiceLanguage = autoLanguage ?? project.voiceLanguage;
        const cloudVoice = useCloudVoice && voiceProfile
          ? (text: string, signal: AbortSignal) => requestClonedSpeech(workspace, voiceProfile.handle, text, advancedToken, signal)
          : undefined;
        if (instagramSource) setAutoStatus("जोडलेल्या Instagram खात्यात स्क्रिप्टशी जुळणाऱ्या Reels शोधत आहे…");
        const sources = instagramSource ? await sourceInstagramClips(workspace, project.script, advancedToken, controller.signal) : footage;
        const edited = await autoEditReel(sources, project.script, project.target, voiceLanguage, style, controller.signal, setAutoStatus, cloudVoice);
        rememberTimeline();
        update({ ...edited, voice: undefined, voiceLanguage });
        const first = edited.narration[edited.scenes[0].id];
        setVoicePreview(URL.createObjectURL(first));
        selectScene(edited.scenes[0].id);
        playhead.current = 0;
        setProposal(undefined);
        setAutoStatus(`${edited.scenes.length} cuts, Voice-over, subtitles आणि thumbnail तयार झाले.`);
      } else if (kind === "voice") {
        const clips = await generateReelVoice(project.scenes.map((scene) => ({ ...scene,
          caption: sceneCues(scene).map(({ text }) => text).join(" ") })), project.voiceLanguage, controller.signal);
        if (!clips.size) throw new Error("Voice-over तयार करण्यासाठी एखाद्या scene मध्ये मजकूर लिहा.");
        update({ voice: undefined, narration: Object.fromEntries(clips) });
        const first = clips.values().next().value;
        if (first) setVoicePreview(URL.createObjectURL(first));
        setStatus("Synthetic आवाज तयार झाला. Video export मध्ये प्रत्येक scene ला त्याचा Voice-over जोडला जाईल.");
      } else {
        let output = await renderReel({
          ...audio, scenes: project.scenes, style, width: project.resolution === 2160 ? 1080 : project.resolution,
          signal: controller.signal, onProgress: setProgress,
        });
        if (project.resolution === 2160) {
          setStatus("FFmpeg 1080p render वरून 4K MP4 तयार करत आहे…");
          try { output = { blob: await requestMp4(output, controller.signal, 2160), extension: "mp4" }; }
          catch (error) {
            controller.signal.throwIfAborted();
            setResult({ ...output, url: URL.createObjectURL(output.blob) });
            throw new Error(`${error instanceof Error ? error.message : "4K export अयशस्वी."} 1080p Reel उपलब्ध आहे.`);
          }
        }
        setResult({ ...output, url: URL.createObjectURL(output.blob) });
        setStatus(`${output.extension.toUpperCase()} video तयार झाला.`);
      }
    } catch (error) {
      if (currentTask.current === controller) {
        const message = controller.signal.aborted ? "काम थांबवले." : error instanceof Error ? error.message : "काम पूर्ण झाले नाही.";
        if (kind === "auto") setAutoStatus(message);
        else setStatus(message);
      }
    } finally {
      if (currentTask.current === controller) {
        currentTask.current = null;
        setTask(null);
      }
    }
  }

  const category = categories[0] ?? "vlog";
  const srt = toSrt(project.scenes);
  const timing = selected ? captionRange(selected) : undefined;
  function selectScene(id: string) { setSelectedId(id); setCueId("primary"); }
  const activeCue = selected && sceneCues(selected).find((cue) => cue.id === cueId);
  const selectedTypography = cueStyle(project.style, activeCue?.style ?? (cueId === "primary" ? selected?.captionStyle : undefined));

  function applyTypography(preset: CueStyle, all: boolean) {
    if (all || !selected) {
      rememberTimeline();
      update({ style: applyCaptionPreset(project.style, preset), scenes: project.scenes.map((scene) => ({ ...scene,
        captionStyle: undefined, cues: scene.cues?.map((cue) => ({ ...cue, style: undefined })) })) });
    } else if (cueId === "primary") updateScene(selected.id, { captionStyle: preset });
    else updateScene(selected.id, { cues: selected.cues?.map((cue) => cue.id === cueId ? { ...cue, style: preset } : cue) });
  }

  async function requestMp4(sourceVideo: { blob: Blob; extension: string }, signal: AbortSignal, resolution?: 2160) {
    const api = import.meta.env.VITE_API_BASE_URL ?? "";
    const source = new FormData(); source.append("video", sourceVideo.blob, `rendered-reel.${sourceVideo.extension}`);
    const sent = await fetch(`${api}/api/videos`, { method: "POST", body: source, signal });
    const asset = await sent.json();
    if (!sent.ok || !asset.id) throw new Error(asset.error ?? "Render upload अयशस्वी.");
    const reply = await fetch(`${api}/api/videos/${encodeURIComponent(asset.id)}/finalize-mp4`, { method: "POST", signal,
      ...(resolution ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resolution }) } : {}) });
    if (!reply.ok) throw new Error((await reply.json()).error ?? "FFmpeg export अयशस्वी.");
    return reply.blob();
  }

  async function finalizeMp4() {
    if (!result || finalizing || currentTask.current) return;
    const controller = new AbortController(); currentTask.current = controller;
    setFinalizing(true); setStatus("FFmpeg MP4 तयार करत आहे…");
    try {
      const blob = await requestMp4(result, controller.signal);
      setResult({ blob, extension: "mp4", url: URL.createObjectURL(blob) }); setStatus("FFmpeg MP4 तयार झाला.");
    } catch (error) { if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : "FFmpeg export अयशस्वी."); }
    finally { if (currentTask.current === controller) { currentTask.current = null; setFinalizing(false); } }
  }

  async function openCaptionVideo(file: File) {
    const requestSession = session;
    if (project.scenes.length >= 30) throw new Error("Timeline मध्ये 30 scenes आहेत. आधी जागा मोकळी करा.");
    if (!file.type.startsWith("video/") || !file.size || file.size > 100 * 1024 * 1024) throw new Error("100 MB पर्यंतचा video निवडा.");
    const cleanup: Array<() => void> = [];
    try {
      const video = await loadReelVisual(file, cleanup, new AbortController().signal);
      if (!(video instanceof HTMLVideoElement)) throw new Error("Video उघडता आला नाही.");
      if (!Number.isFinite(video.duration)) await new Promise<void>((resolve) => {
        const finish = () => { video.removeEventListener("durationchange", changed); video.removeEventListener("seeked", changed); clearTimeout(timer); resolve(); };
        const changed = () => { if (Number.isFinite(video.duration)) finish(); };
        const timer = window.setTimeout(finish, 3500);
        video.addEventListener("durationchange", changed); video.addEventListener("seeked", changed);
        video.currentTime = 91;
      });
      const length = video.duration;
      if (!Number.isFinite(length) || length < 1 || length > 90) throw new Error("1 ते 90 सेकंदांचा video निवडा.");
      if (switching.current || activeSession.current !== requestSession) return;
      const scene = { ...newScene("", length), media: file, sourceVolume: 1 };
      rememberTimeline(); update({ scenes: [...project.scenes, scene] }); selectScene(scene.id);
    } finally { cleanup.forEach((close) => close()); }
  }

  return <div className="reel-builder tool-stack">
    <div className="tool-panel builder-intro">
      <div><h3>Timeline Video Editor</h3><p>Script वरून scenes तयार करा, preview मध्ये play करा आणि 9:16 Reel export करा.</p></div>
      <span className="tool-badge">{project.scenes.length} scenes · {duration.toFixed(1)} s</span>
    </div>
    <fieldset disabled={locked} className="builder-fields">
      <ReelProjectTools workspace={workspace} project={project} typingProps={typingProps} save={saveProject} />
      <AutoCaptionStudio key={session} scene={selected} onVideo={openCaptionVideo} onCaptions={(id, file, cues) => {
        if (switching.current || activeSession.current !== session) return;
        const scene = project.scenes.find((item) => item.id === id && item.media === file);
        if (!scene) return;
        rememberTimeline(); updateScene(id, { caption: "", captionIn: undefined, captionOut: undefined, cues });
        setSelectedId(id); setCueId(cues[0].id);
      }} />
      <section className="tool-panel tool-stack reel-script-panel">
        <label className="field-stack">Reel script
          <textarea {...typingProps(project.script, (script) => update({ script }))} rows={4} maxLength={5000} placeholder="मराठी script paste करा. त्यावरून shots, motion आणि subtitles तयार होतील." />
        </label>
        <div className="tool-actions">
          <label className="field-stack">अंदाजित लांबी<select value={project.target} onChange={(event) => update({ target: Number(event.target.value) })}>
            <option value={15}>15 सेकंद</option><option value={30}>30 सेकंद</option><option value={60}>60 सेकंद</option>
          </select></label>
          <button type="button" className="primary-button" onClick={makeTimeline}>Script मधून scenes तयार करा</button>
          <button type="button" className="secondary-button" disabled={project.scenes.length >= 30} onClick={() => {
            rememberTimeline();
            const scene = newScene();
            update({ scenes: [...project.scenes, scene] });
            setSelectedId(scene.id);
          }}>रिकामा scene जोडा</button>
        </div>
        {proposal && <div className="timeline-proposal" role="group" aria-label="Script timeline बदल">
          <p>{proposal.length} scenes प्रस्तावित. सध्याचे media आणि वेळा ठेवून captions अपडेट करा किंवा संपूर्ण timeline बदला.</p>
          <div className="tool-actions">
            <button type="button" className="primary-button" onClick={() => applyTimeline(proposal, true)}>Media ठेवून script लावा</button>
            <button type="button" className="secondary-button" onClick={() => applyTimeline(proposal, false)}>नवीन timeline वापरा</button>
            <button type="button" className="secondary-button" onClick={() => setProposal(undefined)}>रद्द करा</button>
          </div>
        </div>}
      </section>
    </fieldset>
    <section className="tool-panel tool-stack" aria-labelledby="auto-edit-title">
      <h3 id="auto-edit-title">Video Auto Edit</h3>
      <p>Clips आणि वरच्या script वरून 9:16 cuts, crop, आवाज, subtitles आणि thumbnail तयार करा. तयार झालेला edit timeline मध्ये बदलता येईल.</p>
      <fieldset disabled={locked} className="builder-fields">
        <label className="inline-check"><input type="checkbox" checked={instagramSource}
          onChange={(event) => setInstagramSource(event.target.checked)} /> जोडलेल्या Instagram खात्यातून स्क्रिप्टशी जुळणाऱ्या Reels वापरा</label>
        <div className="editor-grid">
          {!instagramSource && <label className="field-stack">Auto Edit video clips
            <input key={session} type="file" accept="video/*" multiple onChange={(event) => {
              setFootage(Array.from(event.target.files ?? []));
              setAutoStatus("");
            }} />
          </label>}
          <label className="field-stack">Auto Edit आवाजाची भाषा<select value={autoLanguage ?? project.voiceLanguage}
            onChange={(event) => setAutoLanguage(event.target.value as ReelProject["voiceLanguage"])}>
            <option value="mr">मराठी</option><option value="hi">हिंदी</option><option value="en">English</option>
          </select></label>
        </div>
        {!instagramSource && footage.length > 0 && <p>{footage.map(({ name }) => name).join(" · ")}</p>}
        {voiceProfile && <label className="inline-check">
          <input type="checkbox" checked={useCloudVoice} onChange={(event) => setUseCloudVoice(event.target.checked)} /> Auto Edit साठी जतन केलेला ElevenLabs आवाज वापरा
        </label>}
        {(instagramSource || useCloudVoice) && <label className="field-stack">Auto Edit Server access code
          <input type="password" autoComplete="off" value={advancedToken} onChange={(event) => setAdvancedToken(event.target.value)} />
        </label>}
        <div className="tool-actions">
          <button type="button" className="primary-button" disabled={voiceBusy || (!instagramSource && !footage.length) || !project.script.trim()
            || ((instagramSource || useCloudVoice) && !advancedToken.trim())}
            onClick={() => void run("auto")}>Auto Edit तयार करा</button>
          {project.thumbnail && <button type="button" className="secondary-button"
            onClick={() => { if (project.thumbnail) downloadBlob(project.thumbnail, "reel-thumbnail.png"); }}>Thumbnail डाउनलोड करा</button>}
        </div>
      </fieldset>
      {autoStatus && <p role="status">{autoStatus}</p>}
      {task === "auto" && <div className="tool-actions">
        <button type="button" className="secondary-button" onClick={() => currentTask.current?.abort()}>Auto Edit थांबवा</button>
      </div>}
    </section>
    <fieldset key={session} disabled={locked} className="builder-fields">
      <details className="tool-panel editor-details" onToggle={(event) => setCloudTools(event.currentTarget.open)}>
        <summary>Google Cloud आणि Instagram Tools</summary>
        {cloudTools && <AdvancedStudio profile={workspace} token={advancedToken} setToken={setAdvancedToken}
          section={cloudSection} setSection={setCloudSection} examples={[]}
          onUseFootage={(file) => {
            if (switching.current || activeSession.current !== session) return;
            setFootage((current) => [...current.slice(-9), file]); setInstagramSource(false);
          }}
          onUseScript={(script) => { if (!switching.current && activeSession.current === session) update({ script }); }} />}
        <p><a href="https://antigravity.google/docs/overview/" target="_blank" rel="noreferrer">Google Antigravity · Developer tools ↗</a></p>
      </details>
      <ScriptStoryboard scenes={project.scenes} script={project.script} onScene={(id) => {
        selectScene(id); document.getElementById("timeline-title")?.scrollIntoView({ block: "nearest" });
      }} />

      {selected && <div className="reel-workbench">
        <ReelStage scenes={project.scenes} style={style} audio={audio} locked={locked || voiceBusy}
          selectedId={selected.id} onSelect={selectScene} cueId={cueId} onCue={(id, cue) => { setSelectedId(id); setCueId(cue); }}
          fontVersion={fonts.length} onLogo={(logo) => update({ style: { ...project.style, logo } })} playhead={playhead} />
        <div className="reel-inspector tool-stack">
        <section className="tool-panel tool-stack" aria-labelledby="timeline-title">
          <div className="tool-section-heading"><h3 id="timeline-title">Scene timeline</h3><span>{project.scenes.length} scenes · {duration.toFixed(1)} s</span></div>
          <label className="field-stack">फोटो आणि clips आपोआप लावा
            <input type="file" multiple accept="image/*,video/*" onChange={(event) => {
              arrangeMedia(event.target.files);
              event.currentTarget.value = "";
            }} />
          </label>
          <ol className="scene-list">{project.scenes.map((scene, index) => <li key={scene.id}
            draggable onDragStart={(event) => { dragScene.current = scene.id; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", scene.id); }}
            onDragEnd={() => { dragScene.current = undefined; }} onDragOver={(event) => { if (dragScene.current) event.preventDefault(); }}
            onDrop={(event) => {
              event.preventDefault();
              const sourceIndex = project.scenes.findIndex(({ id }) => id === dragScene.current);
              dragScene.current = undefined;
              if (sourceIndex < 0 || sourceIndex === index) return;
              rememberTimeline();
              const next = [...project.scenes];
              const [moving] = next.splice(sourceIndex, 1);
              next.splice(index, 0, moving);
              update({ scenes: next });
              setSelectedId(moving.id);
            }}>
            <button type="button" aria-pressed={selected.id === scene.id} className="scene-tab" onClick={() => selectScene(scene.id)}>
              <span>{String(index + 1).padStart(2, "0")}</span><span>{scene.caption || sceneCues(scene)[0]?.text || "रिकामा scene"}</span><span>{scene.seconds.toFixed(1)} s</span>
            </button>
          </li>)}</ol>
          <div className="tool-actions">
            <button type="button" className="secondary-button" onClick={splitAtPlayhead}>Playhead वर कट करा</button>
            <button type="button" className="secondary-button" disabled={!undo} onClick={() => {
              if (!undo) return;
              update(undo.project);
              setVoicePreview("");
              setAutoStatus("");
              setCueId("primary");
              playhead.current = 0;
              setSelectedId(undo.selectedId);
              setUndo(undefined);
            }}>Timeline बदल मागे घ्या</button>
          </div>
          <label className="field-stack">Scene subtitle
            <textarea {...typingProps(selected.caption, (caption) => updateScene(selected.id, { caption }))} rows={3} maxLength={180} />
          </label>
          <div className="editor-grid">
            <label className="field-stack">Scene लांबी (सेकंद)<input key={selected.id} type="number" min="1" max="90" step="0.1" defaultValue={selected.seconds}
              onChange={(event) => {
                if (event.target.validity.valid && event.target.value) updateScene(selected.id, { seconds: Number(event.target.value) });
              }} onBlur={(event) => { if (!event.target.validity.valid || !event.target.value) event.target.value = String(selected.seconds); }} /></label>
            <label className="field-stack">Effect<select value={selected.effect} onChange={(event) => updateScene(selected.id, { effect: event.target.value as Scene["effect"] })}>
              <option value="cut">कट</option><option value="fade">Fade</option><option value="zoom">Slow zoom</option><option value="mono">Black & white</option>
              <option value="pan">Slow pan</option><option value="warm">Warm grade</option><option value="cool">Cool grade</option>
              <option value="pullback">Pull back</option><option value="tilt">Vertical tilt</option><option value="drift">Diagonal drift</option>
              <option value="vintage">Vintage</option><option value="crisp">High contrast</option>
            </select></label>
            <label className="field-stack">Subtitle सुरू (सेकंद)<input type="number" min={0} max={selected.seconds} step=".1" value={timing?.start ?? 0}
              onChange={(event) => updateScene(selected.id, { captionIn: Math.max(0, Math.min(selected.seconds, Number(event.target.value))) })} /></label>
            <label className="field-stack">Subtitle शेवट (सेकंद)<input type="number" min={timing?.start ?? 0} max={selected.seconds} step=".1" value={selected.captionOut ?? ""}
              placeholder={String(selected.seconds)} onChange={(event) => updateScene(selected.id, { captionOut: event.target.value ? Number(event.target.value) : undefined })} /></label>
            <label className="field-stack">Media fit<select value={selected.fit ?? project.style.fit} onChange={(event) => updateScene(selected.id, { fit: event.target.value as "cover" | "contain" })}>
              <option value="cover">पूर्ण frame भरून</option><option value="contain">मूळ frame ठेवून</option>
            </select></label>
          </div>
          <label className="field-stack">Scene साठी फोटो किंवा video
            <input type="file" accept="image/*,video/*" onChange={(event) => {
              assignFile(event.target.files?.[0], "media", (media) => updateScene(selected.id, { media, start: 0, visualSource: undefined }));
              event.currentTarget.value = "";
            }} />
          </label>
          {selected.media && <div className="tool-actions">
            <span className="file-name">{selected.media.name}</span>{selected.visualSource === "ai" && <span className="tool-badge">AI चित्र</span>}
            <button type="button" className="secondary-button" onClick={() => updateScene(selected.id, { media: undefined })}>Media काढा</button>
          </div>}
          {!selected.media && selected.art && <p>Offline चित्र · {categoryNames[selected.art.theme]}</p>}
          {selected.media?.type.startsWith("video/") && <div className="editor-grid"><label className="field-stack">Clip कुठून सुरू करायचा (सेकंद)
            <input type="number" min="0" max="600" step="0.1" value={selected.start}
              onChange={(event) => updateScene(selected.id, { start: Math.min(600, Math.max(0, Number(event.target.value))) })} />
          </label><label className="field-stack">Clip चा मूळ आवाज<input type="range" min="0" max="1" step=".05" value={selected.sourceVolume ?? 0}
            onChange={(event) => updateScene(selected.id, { sourceVolume: Number(event.target.value) })} /></label></div>}
          <p>शूट कल्पना · {categoryNames[category]} · {guides[category].shots[selectedIndex % guides[category].shots.length]}</p>
          <div className="tool-actions">
            <button type="button" className="secondary-button" disabled={selectedIndex === 0} onClick={() => moveScene(selectedIndex, -1)}>Scene आधी न्या</button>
            <button type="button" className="secondary-button" disabled={selectedIndex === project.scenes.length - 1} onClick={() => moveScene(selectedIndex, 1)}>Scene नंतर न्या</button>
            <button type="button" className="secondary-button" onClick={() => {
              rememberTimeline();
              update({ scenes: project.scenes.filter((scene) => scene.id !== selected.id) });
            }}>Scene हटवा</button>
          </div>
        </section>
          <CaptionTimelineTools scene={selected} cueId={cueId} select={setCueId} update={(patch) => updateScene(selected.id, patch)}
            fonts={fonts} global={project.style} typingProps={typingProps} time={() => playhead.current - starts[selectedIndex]} />
          <TypographyStudio style={selectedTypography} fonts={fonts} apply={applyTypography} insertTitle={(text, preset) => {
            if (project.scenes.length >= 30) { setStatus("Timeline मध्ये 30 scenes आहेत."); return; }
            const title = { ...newScene(text, 3, "fade"), captionStyle: preset };
            rememberTimeline(); update({ scenes: [...project.scenes.slice(0, selectedIndex), title, ...project.scenes.slice(selectedIndex)] }); selectScene(title.id);
          }} />
          <details className="tool-panel editor-details"><summary>SRT captions import</summary><div className="tool-stack">
            <label className="field-stack">SRT file<input type="file" accept=".srt" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file && file.size <= 300000) void file.text().then(setSrtImport).catch(() => setStatus("SRT file वाचता आली नाही."));
              event.currentTarget.value = "";
            }} /></label>
            <label className="field-stack">SRT मजकूर<textarea value={srtImport} onChange={(event) => setSrtImport(event.target.value)} rows={3} maxLength={200000} /></label>
            <button type="button" className="secondary-button" disabled={!srtImport.trim()} onClick={importSubtitles}>Timeline captions SRT ने बदला</button>
          </div></details>
          <SceneVisualTools key={selected.id} scene={selected} scenes={project.scenes} index={selectedIndex} script={project.script}
            workspace={workspace} theme={category} token={advancedToken} setToken={setAdvancedToken}
            onScene={(patch) => updateScene(selected.id, patch)} onImage={(id, image) => {
              setResult(undefined);
              setProject((previous) => ({ ...previous, scenes: previous.scenes.map((scene) =>
                scene.id === id && !scene.media ? { ...scene, media: image, visualSource: "ai" } : scene) }));
            }} />
          <ReelSubtitleTools style={project.style} fonts={fonts} customFont={project.customFont}
            onStyle={(next) => update({ style: next })}
            onFonts={(entries, font) => {
              library.addFonts(entries);
              update({ style: { ...project.style, font, subtitle: { ...(project.style.subtitle ?? defaultSubtitle), weight: 700 } } });
            }} />
          <ReelLogoTools logo={project.style.logo} onLogo={(logo) => update({ style: { ...project.style, logo } })} onOpenLogo={onOpenLogo} />
          <ReelTrackTools tracks={project.tracks ?? []} duration={duration} position={() => playhead.current} onTracks={(tracks) => update({ tracks })} />
        </div>
      </div>}

      <section className="tool-panel tool-stack" aria-labelledby="export-title">
        <h3 id="export-title">आवाज आणि export</h3>
        <div className="editor-grid">
          <label className="field-stack">Synthetic आवाजाची भाषा<select value={project.voiceLanguage} onChange={(event) => {
            discardVoice(); update({ voiceLanguage: event.target.value as ReelProject["voiceLanguage"] });
          }}><option value="mr">मराठी</option><option value="hi">हिंदी</option><option value="en">English</option></select></label>
          <label className="field-stack">Video resolution<select value={project.resolution} onChange={(event) => update({ resolution: Number(event.target.value) as 720 | 1080 | 2160 })}>
            <option value={1080}>1080 × 1920</option><option value={720}>720 × 1280</option><option value={2160}>4K · FFmpeg upscale · 2160 × 3840</option>
          </select></label>
          <label className="field-stack">स्वतःचा Voice-over<input type="file" accept="audio/*" disabled={voiceBusy} onChange={(event) => {
            assignFile(event.target.files?.[0], "audio", (voice) => update({ voice })); event.currentTarget.value = "";
          }} /></label>
          <label className="field-stack">Background audio<input type="file" accept="audio/*" onChange={(event) => {
            assignFile(event.target.files?.[0], "audio", (music) => update({ music })); event.currentTarget.value = "";
          }} /></label>
        </div>
        {project.music && <div className="tool-actions">
          <button type="button" className="secondary-button file-name" onClick={() => update({ music: undefined })}>{project.music.name} काढा</button>
          <label className="field-stack">Background volume <input type="range" min="0" max="0.6" step="0.01" value={project.musicVolume} onChange={(event) => update({ musicVolume: Number(event.target.value) })} /></label>
        </div>}
        <ReelVoiceTools key={session} settings={project.voiceFilters ?? defaultVoiceFilters} voice={project.voice} synthetic={syntheticVoice}
          onSettings={(voiceFilters) => update({ voiceFilters })} onVoice={(voice) => update({ voice })}
          onRemove={() => update({ voice: undefined })} onDeleteSynthetic={discardVoice}
          onDuplicate={() => {
            const file = project.voice;
            if (!file) return;
            const start = Math.min(Math.max(0, duration - 0.1), Math.round(playhead.current * 10) / 10);
            update({ tracks: [...(project.tracks ?? []), { id: crypto.randomUUID(), label: `${file.name} · प्रत`, file, start, trim: 0, gain: 0.75, voice: true }] });
          }}
          onRecording={setVoiceBusy} workspace={workspace} script={project.script || project.scenes.flatMap(sceneCues).map(({ text }) => text).join(" ")}
          clone={voiceProfile} onClone={saveVoiceProfile} token={advancedToken} setToken={setAdvancedToken} />
        {voicePreview && <audio className="audio-preview" controls src={voicePreview} aria-label="पहिल्या scene चा synthetic आवाज" />}
        <div className="tool-actions">
          <button type="button" className="secondary-button" onClick={() => void run("voice")} disabled={voiceBusy || !srt || duration > 90}>Synthetic आवाज तयार करा</button>
          <button type="button" className="secondary-button" disabled={!srt} onClick={() => downloadBlob(new Blob([srt], { type: "text/plain;charset=utf-8" }), "reel-subtitles.srt")}>SRT डाउनलोड करा</button>
          <button type="button" className="secondary-button" disabled={!srt} onClick={() => downloadBlob(new Blob([toVtt(project.scenes)], { type: "text/vtt;charset=utf-8" }), "reel-subtitles.vtt")}>VTT डाउनलोड करा</button>
          <button type="button" className="secondary-button" disabled={!srt} onClick={() => downloadBlob(new Blob([toAss(project.scenes, style)], { type: "text/plain;charset=utf-8" }), "reel-subtitles.ass")}>ASS डाउनलोड करा</button>
          <button type="button" className="secondary-button" disabled={!srt} onClick={() => onUseSubtitles(srt)}>SRT Video editor मध्ये उघडा</button>
          <button type="button" className="primary-button" disabled={!selected || voiceBusy || duration > 90} onClick={() => void run("export")}>9:16 Reel export करा</button>
        </div>
        <p>पहिल्या voice तयार करताना सुमारे 18 MB चे speech engine लागते. Browser च्या encoder नुसार MP4 किंवा WebM मिळेल.</p>
        {duration > 90 && <p className="tool-feedback">Export साठी timeline 90 सेकंदांपर्यंत कमी करा.</p>}
      </section>
    </fieldset>
    {!hydrated && <p role="status">Project उघडत आहे…</p>}
    {storageFailed && <p className="tool-feedback" role="status">या device वर project जतन करता आला नाही. चालू editor आणि export उपलब्ध आहेत.</p>}
    {task && task !== "auto" && <div className="tool-panel tool-actions">
      <span role="status">{task === "export" ? "Video render होत आहे…" : "Synthetic आवाज तयार होत आहे…"}</span>
      {task === "export" && <progress max={100} value={progress} aria-label="Video export progress" />}
      <button type="button" className="secondary-button" onClick={() => currentTask.current?.abort()}>काम थांबवा</button>
    </div>}
    {status && <p className="tool-feedback" role="status">{status}</p>}
    {result && <section ref={resultPanel} className="tool-panel tool-stack">
      <h3>तयार Reel</h3>
      <video className="rendered-reel" src={result.url} preload="metadata" controls playsInline aria-label="Export केलेला Reel" />
      <a className="reel-download" href={result.url} download={`creatormitra-reel.${result.extension}`}>Reel डाउनलोड करा · {result.extension.toUpperCase()}</a>
      <button type="button" className="secondary-button" disabled={finalizing} onClick={() => void finalizeMp4()}>{finalizing ? "FFmpeg चालू आहे…" : "FFmpeg ने MP4 final करा"}</button>
    </section>}
  </div>;
}
