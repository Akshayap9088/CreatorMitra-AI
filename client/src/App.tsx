import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, KeyboardEvent } from "react";
import { transliterateMarathi } from "./marathi";
import ResearchPanel from "./ResearchPanel";
import ReelBuilder from "./ReelBuilder";
import LogoStudio from "./LogoStudio";
import { categoryNames, guides, matchingText, metaBestPractices } from "./creatorResearch";
import type { Category } from "./creatorResearch";
import { createVoiceOverScript } from "./voiceOverScript";
import { generateReelVoice } from "./reelVoice";
import { bundledFonts } from "./ReelSubtitleTools";
import { useFontLibrary } from "./FontLibrary";
import { prepareMarathiFont } from "./bundledFont";

type Profile = "Satara Bloggers" | "Puneri Khaugalli";
type Status = "मसुदा" | "नियोजित" | "शेड्यूल" | "प्रकाशित";
type CalendarItem = {
  id: string;
  profile: Profile;
  title: string;
  date: string;
  status: Status;
  content?: string;
};
type Provider = "auto" | "demo" | "openai" | "gemini";
type Health = {
  status: string;
  aiConfigured: boolean;
  aiProviders: { openai: boolean; gemini: boolean };
  metaConfigured: boolean;
  maxUploadMb: number;
  maxRenderDurationSeconds: number;
};
type VideoAsset = { id: string; name: string; size: number; mimeType: string };
type AudioAsset = { id: string; name: string; size: number; mimeType: string };
type ContentLanguage = "Marathi" | "English" | "Bilingual";
type ThumbnailTemplate = "forest" | "saffron" | "royal";
type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";
const STORAGE_KEY = "creatormitra-calendar-v1";
const profiles: Profile[] = ["Satara Bloggers", "Puneri Khaugalli"];
const statusOptions: Status[] = ["मसुदा", "नियोजित", "शेड्यूल", "प्रकाशित"];
const dashboard = "डॅशबोर्ड";
const researchTab = "विषय संशोधन";
const reelTab = "Reel Builder";
const searchTab = "सर्वत्र शोधा";
const logoTab = "Logo Studio";
const navItems = [dashboard, "AI स्टुडिओ", researchTab, reelTab, logoTab, "व्हिडिओ", "Thumbnail", "Voice-over", "कॅलेंडर", "Instagram सेटअप"];
const navIcons = ["⌂", "✳", "⌕", "◆", "✿", "▷", "▧", "♫", "▦", "◎"];
const moduleKeywords: Record<string, string> = {
  [dashboard]: "home dashboard आकडे सुरुवात",
  "AI स्टुडिओ": "AI studio लेखन script caption prompt hashtags keyword कंटेंट",
  [researchTab]: "research topic facts references Wikipedia माहिती शोध trend hooks tagline",
  [reelTab]: "offline reel builder editor effects clips srt subtitles video export Marathi AI Auto Subtitle Caption Typography Fonts Project Templates Teleprompter",
  [logoTab]: "logo brand sticker Marathi calligraphy AMS Infinity Pinterest मराठी लोगो अक्षररचना",
  "व्हिडिओ": "video upload render FFmpeg subtitle transcript",
  Thumbnail: "thumbnail cover image photo फोटो",
  "Voice-over": "voice over mic audio recording आवाज narration",
  "कॅलेंडर": "calendar schedule drafts मसुदे पोस्ट",
  "Instagram सेटअप": "Instagram setup Meta professional API connection insights",
};
type TypingMode = "english" | "marathi" | "phonetic";
type TextField = HTMLInputElement | HTMLTextAreaElement;

function readCalendar(): CalendarItem[] | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    const items: unknown = value ? JSON.parse(value) : [];
    return Array.isArray(items) ? items as CalendarItem[] : null;
  } catch {
    return null;
  }
}

export default function App() {
  const { fonts } = useFontLibrary();
  const [creatorFont, setCreatorFont] = useState(() => localStorage.getItem("creatormitra:creator-font") || "Noto Sans Devanagari");
  const [thumbnailFont, setThumbnailFont] = useState("");
  const creatorFamilies = [...bundledFonts.map(([name]) => ({ id: name, name })), ...fonts];
  useEffect(() => {
    localStorage.setItem("creatormitra:creator-font", creatorFont);
    void prepareMarathiFont(creatorFont, 700).catch(() => undefined);
  }, [creatorFont, fonts.length]);
  const [profile, setProfile] = useState<Profile>(profiles[0]);
  const [activeTab, setActiveTab] = useState(dashboard);
  const [query, setQuery] = useState("");
  const [globalQuery, setGlobalQuery] = useState("");
  const [workspaceMenu, setWorkspaceMenu] = useState(false);
  const [calendarStatus, setCalendarStatus] = useState<Status | "all">("all");
  const [openedDraftId, setOpenedDraftId] = useState("");
  const [categories, setCategories] = useState<Category[]>(["fort"]);
  const [researchFilter, setResearchFilter] = useState("");
  const [reelSeed, setReelSeed] = useState("");
  const [incomingLogo, setIncomingLogo] = useState<File>();
  const [advancedToken, setAdvancedToken] = useState("");
  const [incomingFootage, setIncomingFootage] = useState<{ file: File; seconds: number; subtitles?: string }>();
  const [typingMode, setTypingMode] = useState<TypingMode>("english");
  const [refreshing, setRefreshing] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [provider, setProvider] = useState<Provider>("auto");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [calendar, setCalendar] = useState<CalendarItem[]>(() => readCalendar() ?? []);
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState("");
  const [language, setLanguage] = useState<ContentLanguage>("Marathi");
  const [hookStyle, setHookStyle] = useState("");
  const [reelDuration, setReelDuration] = useState(30);
  const [place, setPlace] = useState("");
  const [business, setBusiness] = useState("");
  const [price, setPrice] = useState("");
  const [creatorNotes, setCreatorNotes] = useState("");
  const [studioTitle, setStudioTitle] = useState("");
  const [script, setScript] = useState("");
  const [scriptDetails, setScriptDetails] = useState<{ title: string; concept: string; tone: string } | null>(null);
  const [autoAudio, setAutoAudio] = useState(false);
  const [studioAudio, setStudioAudio] = useState("");
  const [creatingAudio, setCreatingAudio] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");
  const [video, setVideo] = useState<VideoAsset | null>(null);
  const [videoPreview, setVideoPreview] = useState("");
  const uploadedVideo = useRef<File>();
  const [videoMeta, setVideoMeta] = useState("");
  const [transcript, setTranscript] = useState("");
  const [subtitles, setSubtitles] = useState("");
  const [keepSubtitlesOnUpload, setKeepSubtitlesOnUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reelTitle, setReelTitle] = useState("");
  const [rendering, setRendering] = useState(false);
  const [editedVideoUrl, setEditedVideoUrl] = useState("");
  const [voiceOverText, setVoiceOverText] = useState("");
  const [voiceOverMode, setVoiceOverMode] = useState<"mix" | "replace">("mix");
  const [voiceOver, setVoiceOver] = useState<AudioAsset | null>(null);
  const [voiceOverPreviewUrl, setVoiceOverPreviewUrl] = useState("");
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [savingVoice, setSavingVoice] = useState(false);
  const [thumbnailImageUrl, setThumbnailImageUrl] = useState("");
  const [thumbnailTitle, setThumbnailTitle] = useState("");
  const [thumbnailSubtitle, setThumbnailSubtitle] = useState("");
  const [thumbnailTemplate, setThumbnailTemplate] = useState<ThumbnailTemplate>("forest");
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState("");
  const [creatingThumbnail, setCreatingThumbnail] = useState(false);
  const videoRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);
  const thumbnailImageRef = useRef<HTMLInputElement>(null);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const workflowRef = useRef<HTMLDialogElement>(null);
  const scriptResultRef = useRef<HTMLDivElement>(null);
  const refreshRequest = useRef<AbortController | null>(null);
  const generationRequest = useRef<AbortController | null>(null);
  const audioRequest = useRef<AbortController | null>(null);
  const workflowOpen = activeTab !== dashboard;
  const makeReelPage = location.pathname.replace(/\/$/u, "") === "/make-reel";

  const refreshWorkspace = useCallback(async () => {
    if (refreshRequest.current) return;
    const controller = new AbortController();
    refreshRequest.current = controller;
    setRefreshing(true);
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(`${API_BASE}/api/health`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("API unavailable");
      const status = await response.json() as Health;
      if (refreshRequest.current === controller) setHealth(status);
    } catch {
      if (refreshRequest.current === controller) setHealth(null);
    } finally {
      clearTimeout(timeout);
      if (refreshRequest.current === controller) {
        refreshRequest.current = null;
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void refreshWorkspace();
    const reconnect = () => void refreshWorkspace();
    window.addEventListener("online", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      refreshRequest.current?.abort();
      refreshRequest.current = null;
    };
  }, [refreshWorkspace]);

  useEffect(() => () => {
    if (studioAudio) URL.revokeObjectURL(studioAudio);
  }, [studioAudio]);

  useEffect(() => {
    if (scriptDetails) scriptResultRef.current?.scrollIntoView({ block: "nearest" });
  }, [scriptDetails]);

  useEffect(() => {
    const syncCalendar = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== STORAGE_KEY && event.key !== null)) return;
      const stored = readCalendar();
      if (stored) setCalendar(stored);
    };
    const clearSearch = () => { setQuery(""); setGlobalQuery(""); };
    window.addEventListener("storage", syncCalendar);
    window.addEventListener("pagehide", clearSearch);
    window.addEventListener("pageshow", clearSearch);
    return () => {
      window.removeEventListener("storage", syncCalendar);
      window.removeEventListener("pagehide", clearSearch);
      window.removeEventListener("pageshow", clearSearch);
    };
  }, []);

  useEffect(() => {
    document.title = makeReelPage ? `Make Reel · ${profile}` : `${profile} · CreatorMitra`;
    document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.setAttribute("href",
      makeReelPage ? "/make-reel.webmanifest" : "/manifest.webmanifest");
  }, [makeReelPage, profile]);

  useEffect(() => {
    const dialog = workflowRef.current;
    if (workflowOpen && dialog && !dialog.open) dialog.showModal();
  }, [workflowOpen]);

  useEffect(() => {
    if (activeTab === searchTab) workflowRef.current?.querySelector<HTMLInputElement>(".global-search-panel input")?.focus();
  }, [activeTab]);

  useEffect(() => {
    const searchShortcut = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" || event.isComposing) return;
      event.preventDefault();
      setQuery("");
      setGlobalQuery("");
      setMessage("");
      setWorkspaceMenu(false);
      setActiveTab(searchTab);
    };
    window.addEventListener("keydown", searchShortcut);
    return () => window.removeEventListener("keydown", searchShortcut);
  }, []);

  useEffect(() => {
    const captureInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", captureInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", captureInstallPrompt);
  }, []);

  useEffect(() => {
    return () => {
      if (videoPreview) URL.revokeObjectURL(videoPreview);
    };
  }, [videoPreview]);

  useEffect(() => {
    return () => {
      if (editedVideoUrl) URL.revokeObjectURL(editedVideoUrl);
    };
  }, [editedVideoUrl]);

  useEffect(() => {
    return () => {
      if (voiceOverPreviewUrl) URL.revokeObjectURL(voiceOverPreviewUrl);
    };
  }, [voiceOverPreviewUrl]);

  useEffect(() => {
    return () => {
      if (thumbnailImageUrl) URL.revokeObjectURL(thumbnailImageUrl);
    };
  }, [thumbnailImageUrl]);

  useEffect(() => {
    return () => {
      if (thumbnailPreviewUrl) URL.revokeObjectURL(thumbnailPreviewUrl);
    };
  }, [thumbnailPreviewUrl]);

  useEffect(() => () => {
    if (voiceRecorderRef.current?.state === "recording") {
      voiceRecorderRef.current.ondataavailable = null;
      voiceRecorderRef.current.onstop = null;
      voiceRecorderRef.current.onerror = null;
      voiceRecorderRef.current.stop();
    }
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const visibleCalendar = useMemo(
    () => calendar.filter((item) => item.profile === profile),
    [calendar, profile],
  );
  const searchTerms = [query, typingMode === "phonetic" ? transliterateMarathi(query) : query]
    .map((value) => value.trim().normalize("NFC").toLowerCase()).filter(Boolean);
  const matchingCalendar = searchTerms.length
    ? visibleCalendar.filter((item) => {
      const searchable = [item.title, item.status, item.date];
      if (typingMode === "phonetic") searchable.push(transliterateMarathi(item.title));
      return searchable.some((value) => {
        const normalized = value.normalize("NFC").toLowerCase();
        return searchTerms.some((term) => normalized.includes(term));
      });
    })
    : visibleCalendar;
  const filteredCalendar = calendarStatus === "all" ? matchingCalendar : matchingCalendar.filter((item) => item.status === calendarStatus);
  const openedDraft = visibleCalendar.find((item) => item.id === openedDraftId);

  function updateCalendar(update: (items: CalendarItem[]) => CalendarItem[]): boolean {
    const next = update(readCalendar() ?? calendar);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setCalendar(next);
      return true;
    } catch {
      setMessage("कॅलेंडर जतन करता आले नाही. Browser storage तपासा.");
      return false;
    }
  }

  function changeTab(nextTab: string) {
    if (nextTab === dashboard) {
      resetStudio();
      workflowRef.current?.close();
    }
    if (nextTab !== activeTab) {
      setQuery("");
      setGlobalQuery("");
      setMessage("");
    }
    setWorkspaceMenu(false);
    if (nextTab === "कॅलेंडर") {
      setCalendarStatus("all");
      setOpenedDraftId("");
    }
    if (nextTab === researchTab) setResearchFilter("");
    if (nextTab === reelTab) setReelSeed("");
    setActiveTab(nextTab);
  }

  function typingProps(value: string, setValue: (value: string) => void) {
    const phonetic = typingMode === "phonetic";
    return {
      value,
      lang: typingMode === "english" ? "en" : "mr",
      autoComplete: "off",
      spellCheck: !phonetic,
      onChange: (event: ChangeEvent<TextField>) => {
        const field = event.currentTarget;
        const incoming = field.value;
        const cursor = field.selectionStart;
        if (!phonetic || (event.nativeEvent as InputEvent).isComposing || cursor === null ||
          !/[\s,!?;।]/u.test(incoming[cursor - 1] ?? "") || incoming.length <= value.length) {
          setValue(incoming);
          return;
        }
        const prefix = transliterateMarathi(incoming.slice(0, cursor), false);
        const converted = prefix + incoming.slice(cursor);
        setValue(converted);
        if (converted !== incoming) requestAnimationFrame(() => {
          if (field.value === converted && document.activeElement === field) {
            field.setSelectionRange(prefix.length, prefix.length);
          }
        });
      },
      onBlur: (event: React.FocusEvent<TextField>) => {
        if (phonetic) setValue(transliterateMarathi(event.currentTarget.value));
      },
      onKeyDown: (event: KeyboardEvent<TextField>) => {
        if (!phonetic || event.key !== "Enter" || event.nativeEvent.isComposing) return;
        const converted = transliterateMarathi(event.currentTarget.value);
        if (converted !== value) {
          event.preventDefault();
          setValue(converted);
        }
      },
    };
  }

  function switchProfile(nextProfile: Profile) {
    if (nextProfile === profile) return;
    resetStudio();
    setQuery("");
    setGlobalQuery("");
    setOpenedDraftId("");
    setCalendarStatus("all");
    setWorkspaceMenu(false);
    setReelSeed("");
    setIncomingLogo(undefined);
    setIncomingFootage(undefined);
    setCategories([nextProfile === "Satara Bloggers" ? "fort" : "food"]);
    if (keepSubtitlesOnUpload) setSubtitles("");
    setKeepSubtitlesOnUpload(false);
    setProfile(nextProfile);
    setThumbnailTemplate(nextProfile === "Satara Bloggers" ? "forest" : "saffron");
    setReelTitle("");
    setThumbnailTitle("");
    setThumbnailSubtitle("");
    setThumbnailPreviewUrl("");
    setMessage("");
  }

  function clearStudioAudio() {
    audioRequest.current?.abort();
    audioRequest.current = null;
    setCreatingAudio(false);
    setStudioAudio("");
  }

  function resetStudio() {
    generationRequest.current?.abort();
    generationRequest.current = null;
    clearStudioAudio();
    setGenerating(false);
    setTopic("");
    setStudioTitle("");
    setPlace("");
    setBusiness("");
    setPrice("");
    setCreatorNotes("");
    setScript("");
    setScriptDetails(null);
  }

  async function createStudioAudio(narration: string, videoSeconds: number) {
    clearStudioAudio();
    const controller = new AbortController();
    audioRequest.current = controller;
    setCreatingAudio(true);
    try {
      const voiceLanguage = /[\u0900-\u097F]/u.test(narration) ? "mr" : "en";
      const words = narration.trim().split(/\s+/u).length;
      const speed = Math.min(185, Math.max(125, Math.ceil((words * 60) / videoSeconds)));
      const clips = await generateReelVoice([{ id: "studio", caption: narration }], voiceLanguage, controller.signal, speed);
      const wav = clips.get("studio");
      if (wav && !controller.signal.aborted) setStudioAudio(URL.createObjectURL(wav));
    } catch {
      if (!controller.signal.aborted) setMessage("Offline आवाज तयार करता आला नाही. पुन्हा प्रयत्न करा.");
    } finally {
      if (audioRequest.current === controller) {
        audioRequest.current = null;
        setCreatingAudio(false);
      }
    }
  }

  async function generateContent(event: React.FormEvent) {
    event.preventDefault();
    if (!topic.trim() || generationRequest.current) return;
    const controller = new AbortController();
    generationRequest.current = controller;
    clearStudioAudio();
    setGenerating(true);
    setMessage("");
    const local = createVoiceOverScript({
      topic, title: studioTitle, tone, language, hookStyle, seconds: reelDuration,
      business, place, price, notes: creatorNotes,
    });
    const title = topic.trim();
    const applyScript = (narration: string, concept: string, source: string) => {
      if (controller.signal.aborted) return;
      setScript(narration);
      setScriptDetails({ title, concept, tone: local.tone });
      setMessage(source);
      if (autoAudio) void createStudioAudio(narration, reelDuration);
    };
    try {
      const useLive = navigator.onLine && provider !== "demo" &&
        (provider !== "auto" || health?.aiProviders.openai || health?.aiProviders.gemini);
      if (!useLive) {
        applyScript(local.narration, local.concept, "Script या device वर तयार झाली.");
        return;
      }
      const response = await fetch(`${API_BASE}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]),
        body: JSON.stringify({
          topic,
          platform: "Instagram",
          tone: local.tone,
          profile,
          contentFormat: "Reel script",
          voiceOverOnly: true,
          language,
          hookStyle,
          reelDuration,
          videoTitle: studioTitle,
          provider,
          facts: { place, business, price, notes: creatorNotes },
        }),
      });
      const result = (await response.json()) as { content?: string; mode?: string; provider?: Provider };
      const narration = extractNarration(result.content ?? "");
      if (!response.ok || result.mode !== "live" || !narration) throw new Error("Live voice-over unavailable");
      const concept = result.content?.match(/^Concept\s*:\s*([^\n]+)/im)?.[1]?.trim() || local.concept;
      applyScript(narration, concept, `${result.provider === "gemini" ? "Gemini" : "OpenAI"} ने script तयार केली.`);
    } catch {
      applyScript(local.narration, local.concept, "Live AI उपलब्ध नसल्यामुळे script या device वर तयार झाली.");
    } finally {
      if (generationRequest.current === controller) {
        generationRequest.current = null;
        setGenerating(false);
      }
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  function saveDraft() {
    if (!script.trim() || !scriptDetails) return;
    const saved = updateCalendar((items) => [
      {
        id: crypto.randomUUID(),
        profile,
        title: scriptDetails.title.slice(0, 80),
        date: localDateString(),
        status: "मसुदा",
        content: `Voice-over script\n${script.trim()}\n\nConcept: ${scriptDetails.concept}`,
      },
      ...items,
    ]);
    if (saved) setMessage("मसुदा या browser मध्ये जतन झाला.");
  }

  async function uploadVideo(file: File) {
    uploadedVideo.current = file;
    setUploading(true);
    setMessage("");
    setTranscript("");
    if (!keepSubtitlesOnUpload) setSubtitles("");
    setVideo(null);
    setVideoPreview(URL.createObjectURL(file));
    setVideoMeta(`${(file.size / (1024 * 1024)).toFixed(1)} MB · ${file.type || "video"} · ${new Date().toLocaleDateString("mr-IN")} · ${await inspectVideo(file)}`);
    try {
      const body = new FormData();
      body.append("video", file);
      const response = await fetch(`${API_BASE}/api/videos`, { method: "POST", body });
      const result = (await response.json()) as VideoAsset & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Video upload अयशस्वी.");
      setVideo(result);
      setKeepSubtitlesOnUpload(false);
      setMessage("Video upload झाला. Transcription साठी server वर OpenAI key आवश्यक आहे.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Video upload अयशस्वी.");
    } finally {
      setUploading(false);
    }
  }

  async function transcribeVideo() {
    if (!video) return;
    setUploading(true);
    setMessage("");
    try {
      const response = await fetch(`${API_BASE}/api/videos/${encodeURIComponent(video.id)}/transcribe`, {
        method: "POST",
      });
      const result = (await response.json()) as { text?: string; srt?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Transcription अयशस्वी.");
      setTranscript(result.text ?? "");
      setSubtitles(result.srt ?? "");
      setMessage("Transcription आणि SRT subtitles तयार झाले.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Transcription अयशस्वी.");
    } finally {
      setUploading(false);
    }
  }

  async function renderVideo() {
    if (!video) return;
    setRendering(true);
    setMessage("");
    try {
      const response = await fetch(`${API_BASE}/api/videos/${encodeURIComponent(video.id)}/render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: reelTitle,
          subtitles,
          voiceOverId: voiceOver?.id,
          voiceOverMode,
        }),
      });
      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        throw new Error(result.error ?? "MP4 render अयशस्वी.");
      }
      const rendered = await response.blob();
      if (!rendered.size || rendered.type !== "video/mp4") {
        throw new Error("Server कडून वैध MP4 मिळाली नाही.");
      }
      setEditedVideoUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return URL.createObjectURL(rendered);
      });
      setMessage("FFmpeg MP4 तयार. Preview तपासा आणि मग download करा.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "MP4 render अयशस्वी.");
    } finally {
      setRendering(false);
    }
  }

  function downloadEditedVideo() {
    if (!editedVideoUrl) return;
    const anchor = document.createElement("a");
    anchor.href = editedVideoUrl;
    anchor.download = `${safeFileName(reelTitle || topic || "creatormitra-reel")}.mp4`;
    anchor.click();
  }

  async function uploadVoiceOver(file: Blob, filename: string) {
    setSavingVoice(true);
    setMessage("");
    try {
      const body = new FormData();
      body.append("audio", file, filename);
      const response = await fetch(`${API_BASE}/api/audio`, { method: "POST", body });
      const result = (await response.json()) as AudioAsset & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Voice-over upload अयशस्वी.");
      const previewUrl = URL.createObjectURL(file);
      setVoiceOverPreviewUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return previewUrl;
      });
      setVoiceOver(result);
      setMessage("तुमचा narration server वर तयार आहे; render करताना audio जोडला जाईल.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Voice-over upload अयशस्वी.");
    } finally {
      setSavingVoice(false);
    }
  }

  async function startVoiceRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setMessage("या browser मध्ये microphone recording उपलब्ध नाही. HTTPS किंवा localhost वर Android Chrome वापरा.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = new MediaRecorder(stream, preferredType ? { mimeType: preferredType } : undefined);
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) voiceChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setMessage("Microphone recording मध्ये त्रुटी आली.");
        stream.getTracks().forEach((track) => track.stop());
        voiceStreamRef.current = null;
        setRecordingVoice(false);
      };
      recorder.onstop = () => {
        const audio = new Blob(voiceChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        stream.getTracks().forEach((track) => track.stop());
        voiceStreamRef.current = null;
        setRecordingVoice(false);
        if (!audio.size) {
          setMessage("रिकामी recording झाली; पुन्हा बोलून record करा.");
          return;
        }
        const extension = recorder.mimeType.includes("mp4") ? "m4a" : "webm";
        void uploadVoiceOver(audio, `creator-voiceover.${extension}`);
      };
      recorder.start();
      voiceRecorderRef.current = recorder;
      setRecordingVoice(true);
      setMessage("तयार केलेला voice-over मजकूर वाचा. थांबवल्यावर recording सुरक्षित upload होईल.");
    } catch (error) {
      setMessage(error instanceof Error ? `Microphone सुरू झाले नाही: ${error.message}` : "Microphone परवानगी मिळाली नाही.");
    }
  }

  function stopVoiceRecording() {
    if (voiceRecorderRef.current?.state === "recording") voiceRecorderRef.current.stop();
  }

  function useGeneratedVoiceOver() {
    if (!script.trim()) return;
    changeTab("Voice-over");
    setVoiceOverText(script.trim());
    setMessage("AI script मधील Voice-over मजकूर record करण्यासाठी आणला.");
  }

  function clearVoiceOver() {
    setVoiceOver(null);
    setVoiceOverPreviewUrl((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return "";
    });
    setMessage("निवडलेला voice-over या render मधून काढला.");
  }

  function selectThumbnailImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("Thumbnail background साठी image file निवडा.");
      return;
    }
    setThumbnailImageUrl((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return URL.createObjectURL(file);
    });
  }

  async function createThumbnail() {
    if (!thumbnailImageUrl && !videoPreview) {
      setMessage("Thumbnail साठी video upload करा किंवा background image निवडा.");
      return;
    }
    const title = (thumbnailTitle || reelTitle || topic).trim();
    if (!title) {
      setMessage("Thumbnail साठी title लिहा.");
      return;
    }
    setCreatingThumbnail(true);
    setMessage("");
    try {
      const source = thumbnailImageUrl
        ? await loadThumbnailImage(thumbnailImageUrl)
        : await loadThumbnailVideoFrame(videoPreview);
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Thumbnail canvas सुरू करता आले नाही.");
      const family = thumbnailFont || creatorFont;
      await Promise.all([prepareMarathiFont(family, 700), prepareMarathiFont("Noto Sans Devanagari", 700)]);
      drawThumbnail(context, source, profile, title, thumbnailSubtitle, thumbnailTemplate, family);
      const imageBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PNG तयार करता आला नाही.")), "image/png");
      });
      setThumbnailPreviewUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return URL.createObjectURL(imageBlob);
      });
      setMessage("1080 × 1350 PNG thumbnail तयार.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Thumbnail तयार करता आला नाही.");
    } finally {
      setCreatingThumbnail(false);
    }
  }

  function downloadThumbnail() {
    if (!thumbnailPreviewUrl) return;
    const anchor = document.createElement("a");
    anchor.href = thumbnailPreviewUrl;
    anchor.download = `${safeFileName(thumbnailTitle || reelTitle || topic || profile)}-thumbnail.png`;
    anchor.click();
  }
  function startDraftFromTranscript() {
    setTopic(transcript.slice(0, 3000));
    changeTab("AI स्टुडिओ");
    setMessage("");
  }

  function downloadSubtitles() {
    const url = URL.createObjectURL(new Blob([subtitles], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${video?.name ?? "captions"}.srt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function openReelBuilder(script: string) {
    changeTab(reelTab);
    setReelSeed(script.slice(0, 5000));
  }

  function openCalendar(status: Status | "all") {
    changeTab("कॅलेंडर");
    setCalendarStatus(status);
  }

  function openDraft(item: CalendarItem) {
    switchProfile(item.profile);
    changeTab("कॅलेंडर");
    setOpenedDraftId(item.id);
  }

  const puneri = profile === profiles[1];
  const workspaceLabel = puneri ? "पुणेरी खाऊगल्ली" : "सातारा ब्लॉगर्स";
  const workspacePicker = (label: string) => (
    <label className="profile-switch">
      <span className="profile-avatar" aria-hidden="true">{puneri ? "पु" : "सा"}</span>
      <span className="profile-control">
        <span>{workspaceLabel}</span>
        <select aria-label={label} value={profile} onChange={(event) => switchProfile(event.target.value as Profile)}>
          {profiles.map((item) => <option key={item}>{item}</option>)}
        </select>
      </span>
      <span className="chevron" aria-hidden="true">⌄</span>
    </label>
  );
  const typingPicker = (label: string) => (
    <label className="typing-picker">
      <span>टायपिंग</span>
      <select aria-label={label} value={typingMode} onChange={(event) => setTypingMode(event.target.value as TypingMode)}>
        <option value="english">English</option>
        <option value="marathi">मराठी कीबोर्ड</option>
        <option value="phonetic">English → मराठी</option>
      </select>
    </label>
  );
  const typingHint = typingMode === "phonetic" ? "उदा. rajgad → राजगड. शब्द पूर्ण करण्यासाठी Space किंवा Enter दाबा."
    : typingMode === "marathi" ? "तुमच्या device चा मराठी कीबोर्ड निवडा किंवा मराठी मजकूर paste करा." : "";
  const calendarSearch = (location: string) => (
    <div className="search-tools" role="search" aria-label={location}>
      <label className="search-field">
        <span>मसुदे शोधा</span>
        <input type="search" placeholder="शीर्षक, स्थिती किंवा तारीख" {...typingProps(query, setQuery)} />
      </label>
      {typingPicker("शोधासाठी टायपिंग")}
      {query && <button className="secondary-button clear-search" type="button" onClick={() => setQuery("")}>शोध साफ करा</button>}
      {typingHint && <p className="typing-hint">{typingHint}</p>}
    </div>
  );
  const matchesGlobal = (value: string) => matchingText(value, globalQuery) ||
    (typingMode === "phonetic" && matchingText(value, transliterateMarathi(globalQuery)));
  const globalModules = navItems.filter((name) => matchesGlobal(`${name} ${moduleKeywords[name] ?? ""}`));
  const globalDrafts = globalQuery.trim()
    ? calendar.filter((item) => matchesGlobal([item.title, item.profile, item.status, item.date, item.content ?? ""].join(" "))).slice(0, 20)
    : [];
  const globalGuides = globalQuery.trim()
    ? (Object.keys(guides) as Category[]).filter((category) => matchesGlobal([
      categoryNames[category], ...guides[category].keywords, ...guides[category].shots,
    ].join(" "))) : [];
  const renderCalendarRows = (items: CalendarItem[], full = false) => items.map((item) => (
    <div className={`calendar-row${full ? " full-row" : ""}${item.id === openedDraftId ? " opened-draft" : ""}`} key={item.id}>
      <div className="calendar-date">
        <strong>{new Date(`${item.date}T00:00:00`).toLocaleDateString("mr-IN", { day: "2-digit" })}</strong>
        <small>{new Date(`${item.date}T00:00:00`).toLocaleDateString("mr-IN", { month: "short" })}</small>
      </div>
      <div className="calendar-title"><button type="button" className="draft-link" onClick={() => openDraft(item)}><strong>{item.title}</strong></button><small>Instagram · {item.profile}</small></div>
      <select className={`status-select status-${item.status}`} aria-label={`${item.title} स्थिती`} value={item.status}
        onChange={(event) => {
          const status = event.target.value as Status;
          updateCalendar((entries) => entries.map((entry) => entry.id === item.id ? { ...entry, status } : entry));
        }}>
        {statusOptions.map((status) => <option key={status}>{status}</option>)}
      </select>
    </div>
  ));

  const editor = <>
    <div className="typing-toolbar">{typingPicker("मजकुरासाठी टायपिंग")}{typingHint && <p className="typing-hint">{typingHint}</p>}</div>
    <ReelBuilder key={profile} workspace={profile} seed={reelSeed} categories={categories} typingProps={typingProps}
      advancedToken={advancedToken} setAdvancedToken={setAdvancedToken}
      incomingLogo={incomingLogo} onLogoImported={() => setIncomingLogo(undefined)}
      onOpenLogo={() => changeTab(logoTab)}
      incomingFootage={incomingFootage} onImported={() => setIncomingFootage(undefined)}
      onUseSubtitles={(srt) => { setSubtitles(srt); setKeepSubtitlesOnUpload(true); changeTab("व्हिडिओ"); }} />
  </>;
  if (makeReelPage && !workflowOpen) {
    return <main className="make-reel-page" data-workspace={puneri ? "puneri" : "satara"} data-creator-type
      style={{ "--creator-type": `"${creatorFont}"` } as CSSProperties}>
      <header className="tool-panel tool-actions">
        <div><p>CreatorMitra</p><h1>Make Reel</h1></div>
        {workspacePicker("Make Reel workspace निवडा")}
        {installPrompt && <button type="button" className="secondary-button" onClick={() => void installApp()}>Make Reel install करा</button>}
        <a className="secondary-button" href="/">Creator Dashboard</a>
      </header>
      {editor}
    </main>;
  }

  return (
    <div className="app-shell" data-workspace={puneri ? "puneri" : "satara"} data-creator-type style={{ "--creator-type": `"${creatorFont}"` } as CSSProperties}>
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); changeTab(dashboard); }}>
          <img className="brand-mark" src="/icons/icon.svg" alt="" width="44" height="44" />
          <span><strong>CreatorMitra</strong><small>तुमचा content साथी</small></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-menu">
          <button type="button" className="workspace-trigger" aria-label="Workspace निवडा" aria-expanded={workspaceMenu}
            aria-controls="workspace-options" onClick={() => setWorkspaceMenu((open) => !open)}>
            <span className="profile-avatar" aria-hidden="true">{puneri ? "पु" : "सा"}</span>
            <span><strong>{profile}</strong><small>{workspaceLabel}</small></span><span aria-hidden="true">⌄</span>
          </button>
          <div id="workspace-options" className="workspace-options" role="group" aria-label="उपलब्ध workspaces" hidden={!workspaceMenu}>
            {profiles.map((item) => <button key={item} type="button" aria-pressed={item === profile}
              onClick={() => { switchProfile(item); setWorkspaceMenu(false); }}>{item}</button>)}
          </div>
        </div>
        <div className="workspace-label nav-label">MENU</div>
        <nav>
          <a className="nav-item" href="/make-reel"><span className="nav-icon" aria-hidden="true">↗</span>Make Reel</a>
          {navItems.map((item, index) => (
            <button
              className={`nav-item ${activeTab === item ? "active" : ""}`}
              key={item}
              aria-current={activeTab === item ? "page" : undefined}
              onClick={() => changeTab(item)}
            >
              <span className="nav-icon" aria-hidden="true">{navIcons[index]}</span>{item}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <label className="sidebar-font field-stack">CreatorMitra मजकूर font<select value={creatorFont} onChange={(event) => setCreatorFont(event.target.value)}>
            {creatorFamilies.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <button type="button" className="help-card" onClick={() => changeTab("Instagram सेटअप")}><span className="help-icon">?</span><span><strong>सेटअप मार्गदर्शक</strong><small>Instagram आणि AI connection</small></span><span>↗</span></button>
          <div className="user-card"><div className="user-avatar">अ</div><div><strong>Creator</strong><small>{profile}</small></div></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>{profile}</span><strong>{activeTab}</strong></div>
          <button type="button" className="global-search-trigger" onClick={() => changeTab(searchTab)} aria-keyshortcuts="Control+k Meta+k">
            <span aria-hidden="true">⌕</span><span>सर्वत्र शोधा</span><kbd>Ctrl K</kbd>
          </button>
          <div className="top-actions">
            {installPrompt && <button className="install-button" onClick={installApp}>＋ App install</button>}
          </div>
        </header>
        <div className="page-content">
          <section className="welcome-row">
            <div><h1>Creator Dashboard</h1><p>{profile} · लेखन, शूटिंग आणि Reel export</p></div>
            <span className="date-pill">आज, {new Date().toLocaleDateString("mr-IN", { day: "numeric", month: "long" })}</span>
          </section>

          <section className="hero-card">
            <div className="hero-content">
              <span className="hero-kicker">{profile}</span>
              <h2>कल्पनेपासून <em>Reel पर्यंत.</em></h2>
              <p>विषय शोधा, तुमच्या भाषेत script लिहा आणि 9:16 Reel export करा.</p>
              <div className="hero-actions">
                <button className="hero-button" onClick={() => changeTab("AI स्टुडिओ")}>माझा content तयार करा <span aria-hidden="true">↗</span></button>
                <button className="hero-button hero-secondary" onClick={() => changeTab(reelTab)}>Offline Reel Builder <span aria-hidden="true">↗</span></button>
              </div>
            </div>
            <ol className="hero-steps">
              {[["विषय शोधा", researchTab], ["Script तयार करा", "AI स्टुडिओ"], ["Reel संपादित करा", reelTab]].map(([label, tab], index) =>
                <li key={tab}><button type="button" onClick={() => changeTab(tab)}><span>{index + 1}</span>{label}<span aria-hidden="true">↗</span></button></li>)}
            </ol>
          </section>

          <section className="section-heading">
            <div><h2>Content स्थिती</h2><p>तपशील उघडण्यासाठी card निवडा.</p></div>
            <button className="text-button" onClick={() => openCalendar("all")}>संपूर्ण calendar <span>↗</span></button>
          </section>
          <section className="stats-grid">
            <StatCard label="एकूण content" value={String(visibleCalendar.length).padStart(2, "0")} unit="पोस्ट्स" icon="▤" accent="lavender" note="संपूर्ण calendar" onClick={() => openCalendar("all")} />
            <StatCard label="शेड्यूल केलेले" value={String(visibleCalendar.filter((item) => item.status === "शेड्यूल").length).padStart(2, "0")} unit="पोस्ट्स" icon="◷" accent="mint" note="शेड्यूल पहा" onClick={() => openCalendar("शेड्यूल")} />
            <StatCard label="प्रकाशित content" value={String(visibleCalendar.filter((item) => item.status === "प्रकाशित").length).padStart(2, "0")} unit="पोस्ट्स" icon="↗" accent="peach" note="प्रकाशित पोस्ट्स पहा" onClick={() => openCalendar("प्रकाशित")} />
            <StatCard label="AI सहाय्यक" value={health?.aiConfigured ? "Live" : "Offline"} unit="स्थिती" icon="✳" accent="yellow" note="AI Studio उघडा" onClick={() => changeTab("AI स्टुडिओ")} />
          </section>

          <section className="lower-grid">
            <div className="panel calendar-panel">
              <div className="panel-heading"><div><span className="panel-icon calendar-icon">▦</span><div><h3>Content calendar</h3><p>{profile} · तुमचे अलीकडचे drafts</p></div></div></div>
              {calendarSearch("Dashboard मधील मसुदे")}
              {matchingCalendar.length ? <div className="calendar-list">{renderCalendarRows(matchingCalendar.slice(0, 4))}</div>
                : <div className="empty-calendar"><strong>{query.trim() ? "जुळणारे मसुदे सापडले नाहीत" : "अजून content नाही"}</strong>
                  {!query.trim() && <button onClick={() => changeTab("AI स्टुडिओ")}>मसुदा तयार करा ↗</button>}
                </div>}
              {message && <p className="inline-message" role="status">{message}</p>}
              <button className="panel-footer" onClick={() => changeTab("कॅलेंडर")}>संपूर्ण calendar पहा <span>→</span></button>
            </div>
            <div className="panel quick-panel">
              <div className="panel-heading"><div><span className="panel-icon quick-icon">✳</span><div><h3>झटपट सुरुवात</h3><p>थेट संबंधित module उघडा</p></div></div></div>
              <button className="quick-action" onClick={() => changeTab("AI स्टुडिओ")}><span className="quick-action-icon purple">✳</span><span><strong>AI content तयार करा</strong><small>Caption, script आणि hashtags</small></span><b>↗</b></button>
              <button className="quick-action" onClick={() => changeTab(researchTab)}><span className="quick-action-icon green">⌕</span><span><strong>विषय आणि hooks शोधा</strong><small>शूटिंग मार्गदर्शक, संदर्भ आणि गाण्यांच्या कल्पना</small></span><b>↗</b></button>
              <button className="quick-action" onClick={() => changeTab(reelTab)}><span className="quick-action-icon purple">◆</span><span><strong>Script पासून Reel तयार करा</strong><small>Timeline, audio, subtitles आणि 9:16 export</small></span><b>↗</b></button>
              <button className="quick-action" onClick={() => changeTab(logoTab)}><span className="quick-action-icon orange">✿</span><span><strong>मराठी लोगो तयार करा</strong><small>Calligraphy, stickers आणि PNG</small></span><b>↗</b></button>
              <button className="quick-action" onClick={() => changeTab("व्हिडिओ")}><span className="quick-action-icon orange">▷</span><span><strong>नवीन video जोडा</strong><small>Upload, transcript आणि subtitles</small></span><b>↗</b></button>
              <button className="quick-action" onClick={() => changeTab("कॅलेंडर")}><span className="quick-action-icon green">▦</span><span><strong>पोस्ट schedule करा</strong><small>तुमचा content plan करा</small></span><b>↗</b></button>
            </div>
          </section>
          <footer className="footer"><span>✳ &nbsp;CreatorMitra AI <span className="footer-muted">· महाराष्ट्राच्या creators साठी</span></span><span role="status" className={`api-status ${health ? "connected" : ""}`}><i />{refreshing ? "API जोडत आहे…" : health ? "API connected" : "API जोडलेली नाही"}</span></footer>
        </div>
      </main>

      {workflowOpen && (
        <dialog ref={workflowRef} className={`workflow-card${[reelTab, researchTab, logoTab].includes(activeTab) ? " workflow-wide" : ""}`} aria-labelledby="workflow-title"
          onCancel={(event) => { event.preventDefault(); changeTab(dashboard); }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              changeTab(dashboard);
            }
          }}
          onClick={(event) => { if (event.target === event.currentTarget) changeTab(dashboard); }}>
          <div className="workflow-surface">
            <header className="workflow-head">
              <div className="workflow-title"><span className="eyebrow">{profile}</span><h2 id="workflow-title">{activeTab}</h2></div>
              <button className="close-button" onClick={() => changeTab(dashboard)} aria-label="बंद करा">×</button>
              <div className="workflow-controls">
                {workspacePicker("Workflow workspace निवडा")}
                <label className="module-picker"><span>Module</span>
                  <select aria-label="Module बदला" value={activeTab} onChange={(event) => changeTab(event.target.value)}>
                    {[...navItems, searchTab].map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <button type="button" className="workflow-search" onClick={() => changeTab(searchTab)} aria-label="सर्वत्र शोधा">⌕</button>
              </div>
            </header>
            <div className="workflow-body" key={activeTab}>
            {activeTab === searchTab && <div className="tool-stack global-search-panel">
              <div className="tool-panel search-tools" role="search" aria-label="सर्व workspace शोध">
                <label className="search-field"><span>Module, मसुदा किंवा मार्गदर्शक</span>
                  <input type="search" {...typingProps(globalQuery, setGlobalQuery)} placeholder="उदा. subtitles, राजगड, food" autoFocus />
                </label>
                {typingPicker("Global search टायपिंग")}
              </div>
              {!!globalModules.length && <section className="tool-panel"><h3>Modules</h3><div className="search-result-grid">
                {globalModules.map((name) => <button key={name} className="search-result" type="button" onClick={() => changeTab(name)}>{name}<span aria-hidden="true">↗</span></button>)}
              </div></section>}
              {!!globalDrafts.length && <section className="tool-panel"><h3>जतन केलेले मसुदे</h3><div className="search-result-grid">
                {globalDrafts.map((item) => <button key={item.id} className="search-result" type="button" onClick={() => openDraft(item)}><span>{item.title}<small>{item.profile}</small></span><span aria-hidden="true">↗</span></button>)}
              </div></section>}
              {!!globalGuides.length && <section className="tool-panel"><h3>शूटिंग मार्गदर्शक</h3><div className="search-result-grid">
                {globalGuides.map((category) => <button key={category} className="search-result" type="button" onClick={() => {
                  changeTab(researchTab); setResearchFilter(categoryNames[category]);
                }}>{categoryNames[category]}<span aria-hidden="true">↗</span></button>)}
              </div></section>}
              {!globalModules.length && !globalDrafts.length && !globalGuides.length && <p role="status">जुळणारे निकाल सापडले नाहीत.</p>}
            </div>}
            {activeTab === researchTab && <>
              <div className="typing-toolbar">{typingPicker("मजकुरासाठी टायपिंग")}{typingHint && <p className="typing-hint">{typingHint}</p>}</div>
              <ResearchPanel initialSubject={topic} initialFilter={researchFilter} categories={categories} onCategories={setCategories} typingProps={typingProps}
                onUse={(subject) => { setTopic(subject); changeTab("AI स्टुडिओ"); }} />
            </>}
            {activeTab === reelTab && <>
              <div className="tool-actions"><a className="secondary-button" href="/make-reel">Make Reel स्वतंत्रपणे उघडा</a></div>
              {editor}
            </>}
            {activeTab === logoTab && <>
              <div className="typing-toolbar">{typingPicker("मजकुरासाठी टायपिंग")}{typingHint && <p className="typing-hint">{typingHint}</p>}</div>
              <LogoStudio key={profile} workspace={profile} seed="" typingProps={typingProps} token={advancedToken}
                onReel={(file) => { changeTab(reelTab); setIncomingLogo(file); }} />
            </>}
            {activeTab === "AI स्टुडिओ" && <form className="studio-form" onSubmit={generateContent}>
              <div className="typing-toolbar">
                <label className="typing-picker">
                  <span>टायपिंगची भाषा / Input language</span>
                  <select value={typingMode === "english" ? "english" : "marathi"} onChange={(event) => setTypingMode(event.target.value === "english" ? "english" : "phonetic")}>
                    <option value="english">English</option>
                    <option value="marathi">मराठी</option>
                  </select>
                </label>
                {typingMode !== "english" && <label className="typing-picker">
                  <span>मराठी कशी टाइप कराल?</span>
                  <select aria-describedby="studio-typing-hint" value={typingMode} onChange={(event) => setTypingMode(event.target.value === "phonetic" ? "phonetic" : "marathi")}>
                    <option value="phonetic">English अक्षरे → मराठी</option>
                    <option value="marathi">मराठी कीबोर्ड</option>
                  </select>
                </label>}
                {typingHint && <p id="studio-typing-hint" className="typing-hint">{typingHint}</p>}
              </div>
              <label>विषय<textarea {...typingProps(topic, setTopic)} maxLength={3000} placeholder={typingMode === "english"
                ? (profile === profiles[0] ? "e.g. 30 temples in 30 days" : "e.g. Trying misal in Pune")
                : (profile === profiles[0] ? "उदा. ३० दिवस, ३० मंदिरं" : "उदा. पुण्यातील मिसळचा अनुभव")} required /></label>
              <label>Reel duration<select value={reelDuration} onChange={(event) => setReelDuration(Number(event.target.value))}><option value={15}>15 seconds</option><option value={30}>30 seconds</option><option value={45}>45 seconds</option><option value={60}>60 seconds</option></select></label>
              <label className="inline-check"><input type="checkbox" checked={autoAudio} onChange={(event) => setAutoAudio(event.target.checked)} /> Script सोबत आवाजही तयार करा</label>
              <details className="fact-details"><summary>Script पर्याय</summary>
              <div className="studio-fields">
                <label>AI Engine<select value={provider} onChange={(event) => setProvider(event.target.value as Provider)}><option value="auto">Auto</option><option value="demo">Offline · या device वर</option><option value="openai" disabled={!health?.aiProviders.openai}>OpenAI {health?.aiProviders.openai ? "" : "· API key आवश्यक"}</option><option value="gemini" disabled={!health?.aiProviders.gemini}>Gemini {health?.aiProviders.gemini ? "" : "· API key आवश्यक"}</option></select></label>
                <label>Tone<select value={tone} onChange={(event) => setTone(event.target.value)}><option value="">Auto · विषयानुसार</option><option>मैत्रीपूर्ण</option><option>माहितीपूर्ण</option><option>मजेशीर</option><option>उत्साही</option></select></label>
                <label>Script ची भाषा / Output language<select value={language} onChange={(event) => setLanguage(event.target.value as ContentLanguage)}><option value="Marathi">मराठी</option><option value="English">English</option><option value="Bilingual">मराठी + English</option></select></label>
                <label>Hook style<select value={hookStyle} onChange={(event) => setHookStyle(event.target.value)}><option value="">Auto · विषयानुसार</option><option value="Curiosity">Curiosity / उत्सुकता</option><option value="Question">Question / प्रश्न</option><option value="Challenge">Challenge / आव्हान</option><option value="Story">Story / गोष्ट</option></select></label>
                <label>Reel वर title<input {...typingProps(studioTitle, setStudioTitle)} maxLength={70} /></label>
              </div>
              </details>
              <details className="fact-details"><summary>खात्रीचे तपशील जोडा <span>नाव, ठिकाण, किंमत — ऐच्छिक</span></summary><div className="studio-fields">
                <label>दुकान / ठिकाण<input {...typingProps(business, setBusiness)} maxLength={500} /></label>
                <label>परिसर / पत्ता<input {...typingProps(place, setPlace)} maxLength={500} /></label>
                <label>किंमत<input {...typingProps(price, setPrice)} maxLength={500} placeholder="उदा. ₹80" /></label>
                <label>माझ्या video मधील खास तपशील<input {...typingProps(creatorNotes, setCreatorNotes)} maxLength={500} /></label>
              </div></details>
              <div className="tool-actions">
                <button className="primary-button" disabled={generating}>{generating ? "तयार होत आहे…" : "Voice-over script तयार करा"}</button>
                <button className="secondary-button" type="button" onClick={() => changeTab(researchTab)}>विषयाचे संदर्भ शोधा</button>
              </div>
              {message && <p className="inline-message" role="status">{message}</p>}
              {scriptDetails && (
                <div ref={scriptResultRef} className="generated-result">
                  <div className="result-label">Reel concept <span>{scriptDetails.tone}</span></div>
                  <p>{scriptDetails.concept}</p>
                  <label>Voice-over script<textarea {...typingProps(script, (value) => { clearStudioAudio(); setScript(value); })} maxLength={5000} rows={6} disabled={generating} /></label>
                  <div className="tool-actions">
                    <button className="secondary-button" type="button" disabled={!script.trim() || creatingAudio || generating} onClick={() => void createStudioAudio(script, reelDuration)}>{creatingAudio ? "आवाज तयार होत आहे…" : "Offline आवाज तयार करा"}</button>
                    <button className="secondary-button" type="button" disabled={!script.trim() || generating} onClick={saveDraft}>Calendar मध्ये मसुदा जतन करा</button>
                    <button className="secondary-button" type="button" disabled={!script.trim() || generating} onClick={() => openReelBuilder(script.trim())}>Reel Builder मध्ये script पाठवा</button>
                    <button className="secondary-button" type="button" disabled={!script.trim() || generating} onClick={useGeneratedVoiceOver}>स्वतःचा आवाज रेकॉर्ड करा</button>
                  </div>
                  {studioAudio && <div className="tool-actions"><audio className="audio-preview" src={studioAudio} controls /><a className="secondary-button" href={studioAudio} download="creatormitra-voice-over.wav">WAV डाउनलोड करा</a></div>}
                </div>
              )}
            </form>}
            {activeTab === "व्हिडिओ" && <div className="video-workflow">
              <button type="button" className="secondary-button" onClick={() => changeTab(reelTab)}>Timeline Video Editor उघडा</button>
              <div className="typing-toolbar">{typingPicker("मजकुरासाठी टायपिंग")}{typingHint && <p className="typing-hint">{typingHint}</p>}</div>
              <p>Video upload → transcript → FFmpeg वापरून 9:16 MP4 title/subtitle render. Original video बदलत नाही.</p>
              <div className="analysis-limit"><strong>Render मर्यादा</strong>Server वर FFmpeg + FFprobe configure असणे आवश्यक आहे. एका video ची मर्यादा {health?.maxRenderDurationSeconds ?? 90} seconds आणि {health?.maxUploadMb ?? 100} MB आहे. Noise reduction, voice filters आणि voice cloning साठी Reel Builder उघडा.</div>
              <input className="file-input" ref={videoRef} type="file" accept="video/*" onChange={(event) => event.target.files?.[0] && uploadVideo(event.target.files[0])} />
              <button className="upload-zone" onClick={() => videoRef.current?.click()} disabled={uploading || rendering}>
                <span>⇧</span><strong>{uploading ? "काम सुरू आहे..." : video ? video.name : "Video निवडा किंवा upload करा"}</strong>
                <small>Upload जास्तीत जास्त {health?.maxUploadMb ?? 100} MB · Transcription जास्तीत जास्त 25 MB</small>
              </button>
              {video && <label className="subtitle-editor">पहिल्या 4 seconds साठी Reel title<input {...typingProps(reelTitle, setReelTitle)} maxLength={70} placeholder="उदा. साताऱ्याची भन्नाट मिसळ!" /></label>}
              {videoPreview && <video className="video-preview" src={videoPreview} controls preload="metadata" />}
              {videoMeta && <div className="video-meta"><strong>Video माहिती</strong><span>{videoMeta}</span></div>}
              {video && <div className="video-actions">
                <button className="primary-button" onClick={transcribeVideo} disabled={uploading || rendering}>Transcript आणि SRT subtitles तयार करा</button>
                <button className="secondary-button" onClick={renderVideo} disabled={uploading || rendering || recordingVoice || savingVoice}>{rendering ? "FFmpeg MP4 render सुरू आहे..." : "9:16 MP4 render करा"}</button>
              </div>}
              {videoPreview && <button type="button" className="secondary-button" disabled={uploading} onClick={() => {
                const file = uploadedVideo.current;
                if (!file) return;
                void loadThumbnailVideoFrame(videoPreview).then((source) => {
                  const seconds = Number.isFinite(source.duration) ? Math.min(90, source.duration) : 0;
                  if (seconds < 1) { setMessage("Timeline साठी किमान एक सेकंदाचा video हवा."); return; }
                  changeTab(reelTab); setIncomingFootage({ file, seconds, subtitles });
                }).catch(() => setMessage("Timeline साठी video वाचता आला नाही."));
              }}>Video आणि subtitles Timeline Editor मध्ये उघडा</button>}
              {(video || subtitles) && <label className="subtitle-editor">SRT subtitles · render मध्ये burn-in<textarea {...typingProps(subtitles, setSubtitles)} maxLength={50000} rows={7} placeholder={"Subtitle workflow वापरून SRT तयार करा किंवा वैध SRT इथे paste करा.\n\n00:00:00,000 --> 00:00:03,000\nतुमचा मराठी subtitle"} /></label>}
              {transcript && <div className="generated-result"><div className="result-label">Transcript</div><pre>{transcript}</pre><div className="subtitle-actions"><button className="secondary-button" onClick={downloadSubtitles}>SRT subtitles download करा</button><button className="secondary-button" onClick={startDraftFromTranscript}>Transcript वरून script तयार करा</button></div></div>}
              {editedVideoUrl && <div className="generated-result"><div className="result-label">Edited Reel preview <span>9:16 · MP4</span></div><video className="video-preview" src={editedVideoUrl} controls /><button className="secondary-button" onClick={downloadEditedVideo}>Edited MP4 download करा</button></div>}
              {message && <p className="inline-message">{message}</p>}
            </div>}
            {activeTab === "Thumbnail" && <div className="creator-tool">
              <div className="typing-toolbar">{typingPicker("मजकुरासाठी टायपिंग")}{typingHint && <p className="typing-hint">{typingHint}</p>}</div>
              <p>व्हिडिओमधील frame किंवा स्वतःची image वापरून मराठी title असलेले Instagram cover PNG बनवा.</p>
              <input className="file-input" ref={thumbnailImageRef} type="file" accept="image/*" onChange={(event) => selectThumbnailImage(event.target.files?.[0])} />
              <div className="studio-fields">
                <button className="secondary-button" type="button" onClick={() => thumbnailImageRef.current?.click()}>Background image निवडा</button>
                <span className="analysis-limit">{videoPreview ? "अपलोड केलेल्या video मधील frame देखील वापरता येईल." : "Video pane मधून video upload करा किंवा image निवडा."}</span>
              </div>
              <label className="subtitle-editor">Thumbnail title<input {...typingProps(thumbnailTitle, setThumbnailTitle)} maxLength={60} placeholder={reelTitle || "उदा. सह्याद्रीचा हा नजारा पाहिलाय?"} /></label>
              <label className="subtitle-editor">लहान ओळ · ऐच्छिक<input {...typingProps(thumbnailSubtitle, setThumbnailSubtitle)} maxLength={50} placeholder={profile === "Satara Bloggers" ? "साताऱ्यातील खास जागा" : "पुण्याची चवदार गल्ली"} /></label>
              <label className="subtitle-editor">Thumbnail font<select value={thumbnailFont} onChange={(event) => setThumbnailFont(event.target.value)}>
                <option value="">CreatorMitra font</option>{creatorFamilies.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select></label>
              <label className="subtitle-editor">रंगसंगती<select value={thumbnailTemplate} onChange={(event) => setThumbnailTemplate(event.target.value as ThumbnailTemplate)}><option value="forest">सह्याद्री हिरवा</option><option value="saffron">पुणेरी केशरी</option><option value="royal">रॉयल जांभळा</option></select></label>
              <button className="primary-button" onClick={createThumbnail} disabled={creatingThumbnail}>{creatingThumbnail ? "Thumbnail बनवत आहे..." : "मराठी Thumbnail तयार करा · PNG"}</button>
              {thumbnailPreviewUrl && <div className="generated-result"><div className="result-label">Thumbnail preview <span>1080 × 1350 · PNG</span></div><img className="thumbnail-preview" src={thumbnailPreviewUrl} alt={`${thumbnailTitle || reelTitle || profile} thumbnail`} /><button className="secondary-button" onClick={downloadThumbnail}>PNG डाउनलोड करा</button></div>}
              {message && <p className="inline-message">{message}</p>}
            </div>}
            {activeTab === "Voice-over" && <div className="creator-tool">
              <div className="typing-toolbar">{typingPicker("मजकुरासाठी टायपिंग")}{typingHint && <p className="typing-hint">{typingHint}</p>}</div>
              <p>Voice-over मजकूर वाचा किंवा आधीची recording upload करा (कमाल 25 MB); तयार झालेला audio MP4 render मध्ये जोडला जाईल.</p>
              <label className="subtitle-editor">तुमचा narration text<textarea {...typingProps(voiceOverText, setVoiceOverText)} maxLength={5000} rows={6} placeholder="AI script मधील voice-over इथे paste करा आणि record करताना वाचा." /></label>
              <div className="video-actions">
                {recordingVoice
                  ? <button className="secondary-button" onClick={stopVoiceRecording}>■ Recording थांबवा</button>
                  : <button className="primary-button" onClick={startVoiceRecording} disabled={savingVoice}>{savingVoice ? "Audio upload होत आहे..." : "● माझा voice-over record करा"}</button>}
                <button className="secondary-button" onClick={() => audioRef.current?.click()} disabled={recordingVoice || savingVoice}>Audio file निवडा</button>
              </div>
              <input className="file-input" ref={audioRef} type="file" accept="audio/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadVoiceOver(file, file.name); event.currentTarget.value = ""; }} />
              {voiceOverText && <div className="generated-result"><div className="result-label">वाचण्यासाठी script · {voiceOverText.length} अक्षरे</div><pre>{voiceOverText}</pre></div>}
              {voiceOver && <div className="generated-result"><div className="result-label">तयार Voice-over <span>{(voiceOver.size / 1024 / 1024).toFixed(1)} MB</span></div><audio className="audio-preview" src={voiceOverPreviewUrl} controls /><label className="subtitle-editor">मूळ video audio<select value={voiceOverMode} onChange={(event) => setVoiceOverMode(event.target.value as "mix" | "replace")}><option value="mix">Mix करा · original audio कमी आवाजात</option><option value="replace">Replace करा · narration only</option></select></label><button className="voice-delete" onClick={clearVoiceOver}>Voice-over काढा</button></div>}
              <div className="analysis-limit"><strong>Voice cloning नाही</strong>ही recording फक्त तुमचा आधीच बोललेला narration track आहे; script चे automatic text-to-speech किंवा voice profile/cloning नाही. Voice file backend upload directory मध्ये राहते; cloud deployment आधी retention policy लावा.</div>
              {!video && <p className="truth-note">Audio जोडून MP4 export करण्यासाठी आधी व्हिडिओ pane मधून मूळ video upload करा.</p>}
              {video && <button className="primary-button" onClick={() => { changeTab("व्हिडिओ"); setMessage("Voice-over जोडलेला आहे; MP4 render करा."); }}>Video render workflow उघडा</button>}
              {message && <p className="inline-message">{message}</p>}
            </div>}
            {activeTab === "कॅलेंडर" && <div className="calendar-workflow">
              {calendarSearch("कॅलेंडरमधील मसुदे")}
              <div className="calendar-workflow-head">
                <label className="field-stack">स्थितीनुसार पहा
                  <select value={calendarStatus} onChange={(event) => { setCalendarStatus(event.target.value as Status | "all"); setOpenedDraftId(""); }}>
                    <option value="all">सर्व स्थिती</option>{statusOptions.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </label>
                <span role="status">{filteredCalendar.length} मसुदे</span>
              </div>
              {openedDraft && <article className="tool-panel tool-stack draft-detail">
                <h3>{openedDraft.title}</h3>
                <label className="field-stack">प्रकाशनासाठी नियोजित तारीख
                  <input type="date" value={openedDraft.date} onChange={(event) => {
                    const date = event.target.value;
                    if (date) updateCalendar((items) => items.map((item) => item.id === openedDraft.id ? { ...item, date } : item));
                  }} />
                </label>
                {openedDraft.content && <>
                  <pre className="preserve-lines">{openedDraft.content}</pre>
                  <button type="button" className="secondary-button" onClick={() => openReelBuilder(extractNarration(openedDraft.content ?? "") || openedDraft.title)}>हा मसुदा Reel Builder मध्ये उघडा</button>
                </>}
              </article>}
              {filteredCalendar.length ? renderCalendarRows(filteredCalendar, true)
                : <div className="empty-calendar"><strong>{query.trim() || calendarStatus !== "all" ? "जुळणारे मसुदे सापडले नाहीत" : "तुमचा calendar रिकामा आहे"}</strong>
                  {!query.trim() && <small>AI स्टुडिओमधून मसुदे तयार करून येथे जतन करा.</small>}
                </div>}
              {message && <p className="inline-message" role="status">{message}</p>}
            </div>}
            {activeTab === "Instagram सेटअप" && <div className="tool-stack">
              <section className="tool-panel tool-stack">
                <h3>Services स्थिती</h3>
                <div className="editor-grid">
                  <div><strong>CreatorMitra API</strong><p>{health ? "जोडलेली" : "Offline"}</p></div>
                  <div><strong>OpenAI</strong><p>{health?.aiProviders.openai ? "Configured" : "API key आवश्यक"}</p></div>
                  <div><strong>Gemini</strong><p>{health?.aiProviders.gemini ? "Configured" : "API key आवश्यक"}</p></div>
                  <div><strong>Meta app settings</strong><p>{health?.metaConfigured ? "App ID आणि redirect सेट आहेत" : "App ID आणि redirect आवश्यक"}</p></div>
                </div>
                <button type="button" className="secondary-button" onClick={() => void refreshWorkspace()} disabled={refreshing}>जोडणी तपासा</button>
              </section>
              <section className="tool-panel">
                <h3>Instagram संदर्भ</h3>
                <div className="source-links"><a href={metaBestPractices} target="_blank" rel="noreferrer">Instagram Best Practices ↗</a><a href="https://developers.facebook.com/docs/instagram-platform/" target="_blank" rel="noreferrer">Meta API documentation ↗</a></div>
              </section>
            </div>}
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}

function StatCard({ label, value, unit, icon, accent, note, onClick }: { label: string; value: string; unit: string; icon: string; accent: string; note: string; onClick: () => void }) {
  return <button type="button" className="stat-card" onClick={onClick}><span className="stat-top"><span>{label}</span><span className={`stat-icon ${accent}`} aria-hidden="true">{icon}</span></span><span className="stat-value">{value}<small>{unit}</small></span><span className="stat-note">{note}<span aria-hidden="true">↗</span></span></button>;
}

function extractNarration(value: string) {
  const text = value.replace(/\r\n/g, "\n");
  return text.match(/(?:^|\n)[ \t]*(?:🎙️\s*|#+\s*)?\*{0,2}(?:Voice[- ]over(?: script)?|आवाजासाठी मजकूर)\*{0,2}:?[\s*]*([\s\S]*?)(?=\n(?:\n|📱|📝|📣|🏷️|🔎|🖼️|❓|#)|$)/i)?.[1]?.trim().replace(/^[“"]|[”"]$/g, "") ?? "";
}

function inspectVideo(file: File): Promise<string> {
  const source = URL.createObjectURL(file);
  const element = document.createElement("video");
  element.preload = "metadata";
  return new Promise((resolve) => {
    const cleanUp = () => URL.revokeObjectURL(source);
    element.onloadedmetadata = () => {
      const duration = Number.isFinite(element.duration)
        ? `${Math.floor(element.duration / 60)}:${String(Math.floor(element.duration % 60)).padStart(2, "0")}`
        : "कालावधी उपलब्ध नाही";
      cleanUp();
      resolve(`${duration} · ${element.videoWidth}×${element.videoHeight}`);
    };
    element.onerror = () => {
      cleanUp();
      resolve("metadata उपलब्ध नाही");
    };
    element.src = source;
  });
}

function loadThumbnailImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Thumbnail background image उघडता आली नाही."));
    image.src = url;
  });
}

function loadThumbnailVideoFrame(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => {
      if (!video.videoWidth || !video.videoHeight) {
        reject(new Error("Video मधून thumbnail frame मिळाला नाही."));
        return;
      }
      const frameTime = Math.min(1, video.duration / 3);
      if (frameTime <= 0) {
        resolve(video);
        return;
      }
      video.onseeked = () => resolve(video);
      video.currentTime = frameTime;
    };
    video.onerror = () => reject(new Error("Video thumbnail साठी वाचता आला नाही."));
    video.src = url;
  });
}

function drawThumbnail(
  context: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  profile: Profile,
  title: string,
  subtitle: string,
  template: ThumbnailTemplate,
  family: string,
): void {
  const width = context.canvas.width;
  const height = context.canvas.height;
  const sourceWidth = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const sourceHeight = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!sourceWidth || !sourceHeight) throw new Error("Thumbnail image चे dimensions वाचता आले नाहीत.");
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  context.drawImage(
    source,
    (sourceWidth - cropWidth) / 2,
    (sourceHeight - cropHeight) / 2,
    cropWidth,
    cropHeight,
    0,
    0,
    width,
    height,
  );
  const colors: Record<ThumbnailTemplate, { accent: string; panel: string }> = {
    forest: { accent: "#f4bd54", panel: "#103722" },
    saffron: { accent: "#ffe17c", panel: "#6c2d12" },
    royal: { accent: "#ffc65a", panel: "#302052" },
  };
  const palette = colors[template];
  const shade = context.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(6, 12, 8, 0.2)");
  shade.addColorStop(0.4, "rgba(6, 12, 8, 0.02)");
  shade.addColorStop(1, "rgba(6, 12, 8, 0.9)");
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);

  context.fillStyle = palette.panel;
  context.beginPath();
  context.roundRect(56, 58, 380, 78, 36);
  context.fill();
  context.fillStyle = palette.accent;
  context.font = '700 34px "Noto Sans Devanagari", sans-serif';
  context.textBaseline = "middle";
  context.textAlign = "left";
  context.fillText(profile === "Satara Bloggers" ? "सातारा ब्लॉगर्स" : "पुणेरी खाऊगल्ली", 84, 97);

  context.font = `700 84px "${family}", "Noto Sans Devanagari", sans-serif`;
  const titleLines = wrapThumbnailTitle(context, title, 920);
  const titleTop = height - 340 - (subtitle.trim() ? 72 : 0) - titleLines.length * 110;
  context.fillStyle = palette.panel;
  context.globalAlpha = 0.92;
  context.beginPath();
  context.roundRect(48, titleTop - 34, width - 96, titleLines.length * 110 + (subtitle.trim() ? 158 : 92), 34);
  context.fill();
  context.globalAlpha = 1;
  context.fillStyle = palette.accent;
  context.fillRect(76, titleTop - 5, 10, titleLines.length * 100 + 38);
  context.fillStyle = "#fffaf0";
  context.font = `700 84px "${family}", "Noto Sans Devanagari", sans-serif`;
  context.textAlign = "left";
  context.textBaseline = "top";
  titleLines.forEach((line, index) => context.fillText(line, 112, titleTop + index * 100, 860));
  if (subtitle.trim()) {
    context.fillStyle = palette.accent;
    context.font = `600 38px "${family}", "Noto Sans Devanagari", sans-serif`;
    context.fillText(subtitle.trim(), 112, titleTop + titleLines.length * 100 + 14, 860);
  }
  context.fillStyle = "#ffffffd9";
  context.font = "500 26px system-ui, sans-serif";
  context.textAlign = "right";
  context.fillText("MARATHI CREATOR STUDIO", width - 60, height - 66);
}

function wrapThumbnailTitle(context: CanvasRenderingContext2D, title: string, maxWidth: number): string[] {
  const words = title.trim().split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";
  for (const word of words) {
    const nextLine = currentLine ? `${currentLine} ${word}` : word;
    if (currentLine && context.measureText(nextLine).width > maxWidth) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = nextLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines.slice(0, 3);
}

function localDateString(): string {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function safeFileName(value: string): string {
  return value.normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "creator-reel";
}
