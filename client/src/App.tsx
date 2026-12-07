import { useEffect, useMemo, useRef, useState } from "react";

type Profile = "Satara Bloggers" | "Puneri Khaugalli";
type Status = "मसुदा" | "नियोजित" | "शेड्यूल" | "प्रकाशित";
type CalendarItem = {
  id: string;
  profile: Profile;
  title: string;
  date: string;
  status: Status;
};
type Provider = "demo" | "openai" | "gemini";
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
type ContentFormat = "Reel script" | "Caption" | "Story";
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

function readCalendar(): CalendarItem[] {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value ? (JSON.parse(value) as CalendarItem[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [profile, setProfile] = useState<Profile>(profiles[0]);
  const [activeTab, setActiveTab] = useState("डॅशबोर्ड");
  const [health, setHealth] = useState<Health | null>(null);
  const [provider, setProvider] = useState<Provider>("demo");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [calendar, setCalendar] = useState<CalendarItem[]>(readCalendar);
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState("मैत्रीपूर्ण");
  const [contentFormat, setContentFormat] = useState<ContentFormat>("Reel script");
  const [language, setLanguage] = useState<ContentLanguage>("Marathi");
  const [hookStyle, setHookStyle] = useState("Curiosity");
  const [reelDuration, setReelDuration] = useState(30);
  const [hashtagCount, setHashtagCount] = useState(12);
  const [place, setPlace] = useState("");
  const [business, setBusiness] = useState("");
  const [price, setPrice] = useState("");
  const [creatorNotes, setCreatorNotes] = useState("");
  const [generated, setGenerated] = useState("");
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");
  const [video, setVideo] = useState<VideoAsset | null>(null);
  const [videoPreview, setVideoPreview] = useState("");
  const [videoMeta, setVideoMeta] = useState("");
  const [transcript, setTranscript] = useState("");
  const [subtitles, setSubtitles] = useState("");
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

  useEffect(() => {
    fetch(`${API_BASE}/api/health`)
      .then((response) => {
        if (!response.ok) throw new Error("API unavailable");
        return response.json() as Promise<Health>;
      })
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    if (!health) return;
    if (health.aiProviders.openai) setProvider("openai");
    else if (health.aiProviders.gemini) setProvider("gemini");
  }, [health]);

  useEffect(() => {
    const captureInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", captureInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", captureInstallPrompt);
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(calendar));
  }, [calendar]);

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

  function switchProfile(nextProfile: Profile) {
    setProfile(nextProfile);
    setThumbnailTemplate(nextProfile === "Satara Bloggers" ? "forest" : "saffron");
    setTopic("");
    setPlace("");
    setBusiness("");
    setPrice("");
    setCreatorNotes("");
    setGenerated("");
    setMessage("");
  }

  async function generateContent(event: React.FormEvent) {
    event.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    setMessage("");
    try {
      if (provider === "demo") {
        setGenerated(
          createDemoDraft({
            topic,
            profile,
            tone,
            format: contentFormat,
            business,
            place,
            price,
            notes: creatorNotes,
            language,
            hookStyle,
            reelDuration,
            hashtagCount,
            videoTitle: reelTitle,
          }),
        );
        setMessage("मोफत demo मजकूर या device वर तयार झाला; live AI साठी server API key जोडा.");
        return;
      }
      const response = await fetch(`${API_BASE}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          platform: "Instagram",
          tone,
          profile,
          contentFormat,
          language,
          hookStyle,
          reelDuration,
          hashtagCount,
          videoTitle: reelTitle,
          provider,
          facts: { place, business, price, notes: creatorNotes },
        }),
      });
      const result = (await response.json()) as { content?: string; error?: string; mode?: string; provider?: Provider };
      if (!response.ok) throw new Error(result.error ?? "Content तयार करता आले नाही.");
      setGenerated(result.content ?? "");
      setMessage(result.mode === "live" ? `${result.provider === "gemini" ? "Gemini" : "OpenAI"} ने content तयार केले. दुकान, किंमत आणि पत्ता प्रकाशित करण्यापूर्वी तपासा.` : "Demo मजकूर तयार केला — live AI साठी server API key जोडा.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Content तयार करता आले नाही.");
    } finally {
      setGenerating(false);
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  function saveDraft() {
    if (!generated) return;
    setCalendar((items) => [
      {
        id: crypto.randomUUID(),
        profile,
        title: topic.trim().slice(0, 80) || "नवीन content",
        date: localDateString(),
        status: "मसुदा",
      },
      ...items,
    ]);
    setMessage("मसुदा या browser मध्ये जतन झाला.");
  }

  async function uploadVideo(file: File) {
    setUploading(true);
    setMessage("");
    setTranscript("");
    setSubtitles("");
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
    const match = generated.match(/🎙️ Voice-over(?: script)?\s*:?\s*([\s\S]*?)(?=\n(?:📱|📝|📣|🏷️|🔎|🖼️|❓)|$)/);
    if (!match?.[1]?.trim()) {
      setMessage("AI Studio मध्ये तयार केलेल्या script मध्ये Voice-over मजकूर सापडला नाही.");
      return;
    }
    setVoiceOverText(match[1].trim());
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
      await document.fonts.load("700 86px Hind");
      drawThumbnail(context, source, profile, title, thumbnailSubtitle, thumbnailTemplate);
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
    setContentFormat("Reel script");
    setActiveTab("AI स्टुडिओ");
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

  const navItems = ["डॅशबोर्ड", "AI स्टुडिओ", "व्हिडिओ", "Thumbnail", "Voice-over", "कॅलेंडर", "Instagram सेटअप"];
  const navIcons = ["⌂", "✳", "▷", "▧", "♫", "▦", "◎"];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setActiveTab("डॅशबोर्ड")}>
          <span className="brand-mark">मि</span>
          <span><strong>CreatorMitra</strong><small>तुमचा content साथी</small></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <div className="profile-switch">
          <span className="profile-avatar">{profile === profiles[0] ? "स" : "प"}</span>
          <select aria-label="पेज निवडा" value={profile} onChange={(event) => switchProfile(event.target.value as Profile)}>
            {profiles.map((item) => <option key={item}>{item}</option>)}
          </select>
          <span className="chevron">⌄</span>
        </div>
        <div className="workspace-label nav-label">MENU</div>
        <nav>
          {navItems.map((item, index) => (
            <button
              className={`nav-item ${activeTab === item ? "active" : ""}`}
              key={item}
              onClick={() => setActiveTab(item)}
            >
              <span className="nav-icon">{navIcons[index]}</span>{item}
              {item === "व्हिडिओ" && <span className="nav-tag">NEW</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon">?</span><div><strong>मदत हवी आहे?</strong><small>सेटअप मार्गदर्शक</small></div><span>↗</span></div>
          <div className="user-card"><div className="user-avatar">अ</div><div><strong>Creator</strong><small>माझे workspace</small></div><span className="dots">···</span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">माझे workspace <span>/</span> <strong>{activeTab}</strong></div>
          <div className="top-actions"><span className="today-label">{new Date().toLocaleDateString("mr-IN", { day: "numeric", month: "short", year: "numeric" })}</span>{installPrompt && <button className="install-button" onClick={installApp}>＋ App install</button>}<button className="icon-button" aria-label="सूचना">♧<i /></button><div className="top-avatar">अ</div></div>
        </header>
        <div className="page-content">
          <section className="welcome-row">
            <div><div className="eyebrow"><span className="eyebrow-dot" /> CREATOR WORKSPACE</div><h1>नमस्कार, Creator! <span>✦</span></h1><p>आज तुमच्या पुढच्या प्रभावी content ची सुरुवात करूया.</p></div>
            <button className="date-pill">◷ &nbsp;आज, {new Date().toLocaleDateString("mr-IN", { day: "numeric", month: "long" })}</button>
          </section>

          <section className="hero-card">
            <div className="hero-orb orb-one" /><div className="hero-orb orb-two" /><div className="hero-content">
              <span className="hero-kicker">SATARA BLOGGERS <span>×</span> PUNERI KHAUGALLI</span>
              <h2>तुमची गोष्ट,<br /><em>तुमच्या भाषेत.</em></h2>
              <p>व्हिडिओपासून मराठी script, caption आणि subtitles पर्यंत.<br />तुमच्या दोन्ही पेजसाठी स्वतंत्र creative workspace.</p>
              <button className="hero-button" onClick={() => setActiveTab("AI स्टुडिओ")}>माझा content तयार करा <span>↗</span></button>
            </div>
            <div className="hero-stamp"><span>मराठी</span><strong>✺</strong><small>CREATOR<br />FIRST</small></div>
            <div className="hero-decoration">महाराष्ट्र<br /><span>माझा अभिमान</span></div>
          </section>

          <section className="section-heading">
            <div><h2>तुमचा creator dashboard</h2><p>तुमच्या content चा आजवरचा प्रवास, एका नजरेत.</p></div>
            <button className="text-button" onClick={() => setActiveTab("कॅलेंडर")}>संपूर्ण calendar <span>↗</span></button>
          </section>
          <section className="stats-grid">
            <StatCard label="एकूण content" value={String(calendar.filter((item) => item.profile === profile).length).padStart(2, "0")} unit="पोस्ट्स" icon="▤" accent="lavender" note="या workspace मधील" />
            <StatCard label="या आठवड्यात" value={String(visibleCalendar.filter((item) => item.status === "शेड्यूल").length).padStart(2, "0")} unit="नियोजित" icon="◷" accent="mint" note="पोस्ट्स schedule करा" />
            <StatCard label="प्रकाशित content" value={String(visibleCalendar.filter((item) => item.status === "प्रकाशित").length).padStart(2, "0")} unit="पोस्ट्स" icon="↗" accent="peach" note="तुमचा प्रवास सुरू आहे" />
            <StatCard label="AI सहाय्यक" value={health?.aiConfigured ? "Live" : "Demo"} unit="स्थिती" icon="✳" accent="yellow" note={health?.aiConfigured ? "API key जोडलेली आहे" : "API key दिल्यावर live"} />
          </section>

          <section className="lower-grid">
            <div className="panel calendar-panel">
              <div className="panel-heading"><div><span className="panel-icon calendar-icon">▦</span><div><h3>Content calendar</h3><p>{profile} · तुमचे अलीकडचे drafts</p></div></div><button className="more-button" aria-label="अधिक">···</button></div>
              {visibleCalendar.length ? <div className="calendar-list">{visibleCalendar.slice(0, 4).map((item) => <div className="calendar-row" key={item.id}><div className="calendar-date"><strong>{new Date(`${item.date}T00:00:00`).toLocaleDateString("mr-IN", { day: "2-digit" })}</strong><small>{new Date(`${item.date}T00:00:00`).toLocaleDateString("mr-IN", { month: "short" })}</small></div><div className="calendar-title"><strong>{item.title}</strong><small>Instagram · {item.profile}</small></div><select className={`status-select status-${item.status}`} aria-label={`${item.title} स्थिती`} value={item.status} onChange={(event) => setCalendar((items) => items.map((entry) => entry.id === item.id ? { ...entry, status: event.target.value as Status } : entry))}>{statusOptions.map((status) => <option key={status}>{status}</option>)}</select></div>)}</div> : <div className="empty-calendar"><span>▤</span><strong>अजून content नाही</strong><small>AI स्टुडिओमधून पहिला मसुदा तयार करा.</small><button onClick={() => setActiveTab("AI स्टुडिओ")}>मसुदा तयार करा <span>↗</span></button></div>}
              <button className="panel-footer" onClick={() => setActiveTab("कॅलेंडर")}>संपूर्ण calendar पहा <span>→</span></button>
            </div>
            <div className="panel quick-panel">
              <div className="panel-heading"><div><span className="panel-icon quick-icon">✳</span><div><h3>झटपट सुरुवात</h3><p>तुमचे creative काम सोपे करा</p></div></div></div>
              <button className="quick-action" onClick={() => setActiveTab("AI स्टुडिओ")}><span className="quick-action-icon purple">✳</span><span><strong>AI content तयार करा</strong><small>Caption, script आणि hashtags</small></span><b>↗</b></button>
              <button className="quick-action" onClick={() => setActiveTab("व्हिडिओ")}><span className="quick-action-icon orange">▷</span><span><strong>नवीन video जोडा</strong><small>Upload, transcript आणि subtitles</small></span><b>↗</b></button>
              <button className="quick-action" onClick={() => setActiveTab("कॅलेंडर")}><span className="quick-action-icon green">▦</span><span><strong>पोस्ट schedule करा</strong><small>तुमचा content plan करा</small></span><b>↗</b></button>
            </div>
          </section>
          <footer className="footer"><span>✳ &nbsp;CreatorMitra AI <span className="footer-muted">· महाराष्ट्राच्या creators साठी</span></span><span className={`api-status ${health ? "connected" : ""}`}><i />{health ? "API connected" : "API जोडलेली नाही"}</span></footer>
        </div>
      </main>

      {activeTab !== "डॅशबोर्ड" && (
        <div className="workflow-overlay" role="dialog" aria-modal="true" aria-labelledby="workflow-title">
          <section className="workflow-card">
            <div className="workflow-head"><div><span className="eyebrow"><span className="eyebrow-dot" /> {profile.toUpperCase()}</span><h2 id="workflow-title">{activeTab}</h2></div><button className="close-button" onClick={() => { setActiveTab("डॅशबोर्ड"); setMessage(""); }} aria-label="बंद करा">×</button></div>
            {activeTab === "AI स्टुडिओ" && <form className="studio-form" onSubmit={generateContent}>
              <p className="profile-prompt">{profile === profiles[0] ? "किल्ले, सह्याद्री, ट्रेकिंग आणि साताऱ्याच्या गोष्टी." : "पुणेरी स्ट्रीट फूड, दुकानं, चव आणि food reviews."}</p>
              <label>काय content तयार करायचे आहे?<textarea value={topic} onChange={(event) => setTopic(event.target.value)} placeholder={profile === profiles[0] ? "उदा. राजगडाची पावसाळी भटकंती..." : "उदा. पुण्यातील मिसळचा अनुभव..." } required /></label>
              <label>AI Engine<select value={provider} onChange={(event) => setProvider(event.target.value as Provider)}><option value="demo">Demo — मोफत</option><option value="openai" disabled={!health?.aiProviders.openai}>OpenAI {health?.aiProviders.openai ? "· configured" : "· API key नाही"}</option><option value="gemini" disabled={!health?.aiProviders.gemini}>Gemini {health?.aiProviders.gemini ? "· configured" : "· API key नाही"}</option></select></label>
              <div className="studio-fields">
                <label>Content प्रकार<select value={contentFormat} onChange={(event) => setContentFormat(event.target.value as ContentFormat)}><option>Reel script</option><option>Caption</option><option>Story</option></select></label>
                <label>Tone<select value={tone} onChange={(event) => setTone(event.target.value)}><option>मैत्रीपूर्ण</option><option>माहितीपूर्ण</option><option>मजेशीर</option><option>उत्साही</option></select></label>
                <label>भाषा / Language<select value={language} onChange={(event) => setLanguage(event.target.value as ContentLanguage)}><option value="Marathi">मराठी</option><option value="English">English</option><option value="Bilingual">मराठी + English</option></select></label>
                <label>Hook style<select value={hookStyle} onChange={(event) => setHookStyle(event.target.value)}><option value="Curiosity">Curiosity / उत्सुकता</option><option value="Question">Question / प्रश्न</option><option value="Challenge">Challenge / challenge</option><option value="Story">Story / गोष्ट</option></select></label>
                <label>Reel duration<select value={reelDuration} onChange={(event) => setReelDuration(Number(event.target.value))}><option value={15}>15 seconds</option><option value={30}>30 seconds</option><option value={45}>45 seconds</option><option value={60}>60 seconds</option></select></label>
                <label>Hashtags<select value={hashtagCount} onChange={(event) => setHashtagCount(Number(event.target.value))}><option value={8}>8 hashtags</option><option value={12}>12 hashtags</option><option value={20}>20 hashtags</option></select></label>
              </div>
              <details className="fact-details"><summary>खात्रीचे तपशील जोडा <span>नाव, ठिकाण, किंमत — ऐच्छिक</span></summary><div className="studio-fields">
                <label>दुकान / ठिकाण<input value={business} onChange={(event) => setBusiness(event.target.value)} placeholder="माहिती नसेल तर रिकामे ठेवा" /></label>
                <label>परिसर / पत्ता<input value={place} onChange={(event) => setPlace(event.target.value)} placeholder="फक्त खात्री असल्यास लिहा" /></label>
                <label>किंमत<input value={price} onChange={(event) => setPrice(event.target.value)} placeholder="उदा. ₹80 / माहीत नाही" /></label>
                <label>माझ्या video मधील खास तपशील<input value={creatorNotes} onChange={(event) => setCreatorNotes(event.target.value)} placeholder="तुम्ही स्वतः पाहिलेले / ऐकलेले" /></label>
              </div></details>
              <label>Reel वर title<input value={reelTitle} onChange={(event) => setReelTitle(event.target.value)} maxLength={70} placeholder="उदा. साताऱ्याची भन्नाट मिसळ!" /></label>
              <div className="prompt-preview"><strong>Detailed prompt मध्ये</strong><span>3 hook पर्याय · scene-by-scene timing · voice-over script · CTA · {hashtagCount} hashtags · keywords · thumbnail title</span></div>
              <p className="truth-note">AI ला न दिलेली किंमत, पत्ता किंवा दुकानाची माहिती बनवण्यास सांगितलेले नाही. Publish करण्यापूर्वी तपशील तपासा. Live AI वापरासाठी provider API charges लागू शकतात.</p>
              <button className="primary-button" disabled={generating}>{generating ? "तयार होत आहे..." : "✳  मराठी content तयार करा"}</button>{message && <p className="inline-message">{message}</p>}{generated && <div className="generated-result"><div className="result-label">तुमचा मसुदा <span>{health?.aiConfigured ? "LIVE AI" : "DEMO"}</span></div><pre>{generated}</pre><button className="secondary-button" type="button" onClick={saveDraft}>Calendar मध्ये मसुदा जतन करा</button></div>}
            </form>}
            {activeTab === "व्हिडिओ" && <div className="video-workflow">
              <p>Video upload → transcript → FFmpeg वापरून 9:16 MP4 title/subtitle render. Original video बदलत नाही.</p>
              <div className="analysis-limit"><strong>Render मर्यादा</strong>Server वर FFmpeg + FFprobe configure असणे आवश्यक आहे. एका video ची मर्यादा {health?.maxRenderDurationSeconds ?? 90} seconds आणि {health?.maxUploadMb ?? 100} MB आहे. Scene detection, beat sync, noise cleanup, text-to-speech आणि voice cloning या version मध्ये नाहीत.</div>
              <input className="file-input" ref={videoRef} type="file" accept="video/*" onChange={(event) => event.target.files?.[0] && uploadVideo(event.target.files[0])} />
              <button className="upload-zone" onClick={() => videoRef.current?.click()} disabled={uploading || rendering}>
                <span>⇧</span><strong>{uploading ? "काम सुरू आहे..." : video ? video.name : "Video निवडा किंवा upload करा"}</strong>
                <small>Upload जास्तीत जास्त {health?.maxUploadMb ?? 100} MB · Transcription जास्तीत जास्त 25 MB</small>
              </button>
              {video && <label className="subtitle-editor">पहिल्या 4 seconds साठी Reel title<input value={reelTitle} onChange={(event) => setReelTitle(event.target.value)} maxLength={70} placeholder="उदा. साताऱ्याची भन्नाट मिसळ!" /></label>}
              {videoPreview && <video className="video-preview" src={videoPreview} controls preload="metadata" />}
              {videoMeta && <div className="video-meta"><strong>Video माहिती</strong><span>{videoMeta}</span></div>}
              {video && <div className="video-actions">
                <button className="primary-button" onClick={transcribeVideo} disabled={uploading || rendering}>Transcript आणि SRT subtitles तयार करा</button>
                <button className="secondary-button" onClick={renderVideo} disabled={uploading || rendering || recordingVoice || savingVoice}>{rendering ? "FFmpeg MP4 render सुरू आहे..." : "9:16 MP4 render करा"}</button>
              </div>}
              {video && <label className="subtitle-editor">SRT subtitles · render मध्ये burn-in<textarea value={subtitles} onChange={(event) => setSubtitles(event.target.value)} maxLength={50000} rows={7} placeholder={"Subtitle workflow वापरून SRT तयार करा किंवा वैध SRT इथे paste करा.\n\n00:00:00,000 --> 00:00:03,000\nतुमचा मराठी subtitle"} /></label>}
              {transcript && <div className="generated-result"><div className="result-label">Transcript</div><pre>{transcript}</pre><div className="subtitle-actions"><button className="secondary-button" onClick={downloadSubtitles}>SRT subtitles download करा</button><button className="secondary-button" onClick={startDraftFromTranscript}>Transcript वरून script तयार करा</button></div></div>}
              {editedVideoUrl && <div className="generated-result"><div className="result-label">Edited Reel preview <span>9:16 · MP4</span></div><video className="video-preview" src={editedVideoUrl} controls /><button className="secondary-button" onClick={downloadEditedVideo}>Edited MP4 download करा</button></div>}
              {message && <p className="inline-message">{message}</p>}
            </div>}
            {activeTab === "Thumbnail" && <div className="creator-tool">
              <p>व्हिडिओमधील frame किंवा स्वतःची image वापरून मराठी title असलेले Instagram cover PNG बनवा.</p>
              <input className="file-input" ref={thumbnailImageRef} type="file" accept="image/*" onChange={(event) => selectThumbnailImage(event.target.files?.[0])} />
              <div className="studio-fields">
                <button className="secondary-button" type="button" onClick={() => thumbnailImageRef.current?.click()}>Background image निवडा</button>
                <span className="analysis-limit">{videoPreview ? "अपलोड केलेल्या video मधील frame देखील वापरता येईल." : "Video pane मधून video upload करा किंवा image निवडा."}</span>
              </div>
              <label className="subtitle-editor">Thumbnail title<input value={thumbnailTitle} onChange={(event) => setThumbnailTitle(event.target.value)} maxLength={60} placeholder={reelTitle || "उदा. सह्याद्रीचा हा नजारा पाहिलाय?"} /></label>
              <label className="subtitle-editor">लहान ओळ · ऐच्छिक<input value={thumbnailSubtitle} onChange={(event) => setThumbnailSubtitle(event.target.value)} maxLength={50} placeholder={profile === "Satara Bloggers" ? "साताऱ्यातील खास जागा" : "पुण्याची चवदार गल्ली"} /></label>
              <label className="subtitle-editor">रंगसंगती<select value={thumbnailTemplate} onChange={(event) => setThumbnailTemplate(event.target.value as ThumbnailTemplate)}><option value="forest">सह्याद्री हिरवा</option><option value="saffron">पुणेरी केशरी</option><option value="royal">रॉयल जांभळा</option></select></label>
              <button className="primary-button" onClick={createThumbnail} disabled={creatingThumbnail}>{creatingThumbnail ? "Thumbnail बनवत आहे..." : "मराठी Thumbnail तयार करा · PNG"}</button>
              {thumbnailPreviewUrl && <div className="generated-result"><div className="result-label">Thumbnail preview <span>1080 × 1350 · PNG</span></div><img className="thumbnail-preview" src={thumbnailPreviewUrl} alt={`${thumbnailTitle || reelTitle || profile} thumbnail`} /><button className="secondary-button" onClick={downloadThumbnail}>PNG डाउनलोड करा</button></div>}
              {message && <p className="inline-message">{message}</p>}
            </div>}
            {activeTab === "Voice-over" && <div className="creator-tool">
              <p>Voice-over मजकूर वाचा किंवा आधीची recording upload करा (कमाल 25 MB); तयार झालेला audio MP4 render मध्ये जोडला जाईल.</p>
              {generated && <button className="secondary-button" onClick={useGeneratedVoiceOver}>AI script मधील Voice-over text आणा</button>}
              <label className="subtitle-editor">तुमचा narration text<textarea value={voiceOverText} onChange={(event) => setVoiceOverText(event.target.value)} maxLength={5000} rows={6} placeholder="AI script मधील voice-over इथे paste करा आणि record करताना वाचा." /></label>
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
              {video && <button className="primary-button" onClick={() => { setActiveTab("व्हिडिओ"); setMessage("Voice-over जोडलेला आहे; MP4 render करा."); }}>Video render workflow उघडा</button>}
              {message && <p className="inline-message">{message}</p>}
            </div>}
            {activeTab === "कॅलेंडर" && <div className="calendar-workflow"><div className="calendar-workflow-head"><p>या browser मध्ये जतन केलेले {profile} चे content.</p><span>{visibleCalendar.length} items</span></div>{visibleCalendar.length ? visibleCalendar.map((item) => <div className="calendar-row full-row" key={item.id}><div className="calendar-date"><strong>{new Date(`${item.date}T00:00:00`).toLocaleDateString("mr-IN", { day: "2-digit" })}</strong><small>{new Date(`${item.date}T00:00:00`).toLocaleDateString("mr-IN", { month: "short" })}</small></div><div className="calendar-title"><strong>{item.title}</strong><small>Instagram · {item.profile}</small></div><select className={`status-select status-${item.status}`} value={item.status} aria-label={`${item.title} स्थिती`} onChange={(event) => setCalendar((items) => items.map((entry) => entry.id === item.id ? { ...entry, status: event.target.value as Status } : entry))}>{statusOptions.map((status) => <option key={status}>{status}</option>)}</select></div>) : <div className="empty-calendar"><span>▦</span><strong>तुमचा calendar रिकामा आहे</strong><small>AI स्टुडिओमधून मसुदे तयार करून येथे जतन करा.</small></div>}</div>}
            {activeTab === "Instagram सेटअप" && <div className="integration-workflow"><div className="integration-logo">◎</div><h3>Instagram · Meta API</h3><p>Meta API configuration indicator: <strong>{health?.metaConfigured ? "Configured" : "आवश्यक"}</strong></p><p>प्रत्यक्ष publishing आणि analytics या starter मध्ये बंद आहेत. Professional account, Meta app review, scopes, access tokens आणि account permissions मिळाल्यावर integration पूर्ण करावी.</p><div className="integration-check"><span>○</span> App ID आणि OAuth redirect URI server environment मध्ये द्या</div><div className="integration-check"><span>○</span> योग्य permissions सह सुरक्षित OAuth flow जोडा</div><div className="integration-check"><span>○</span> Publishing आणि insights endpoints तपासून सक्षम करा</div><a href="https://developers.facebook.com/docs/instagram-platform/" target="_blank" rel="noreferrer">Meta Instagram API documentation ↗</a></div>}
          </section>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, unit, icon, accent, note }: { label: string; value: string; unit: string; icon: string; accent: string; note: string }) {
  return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${accent}`}>{icon}</span></div><div className="stat-value">{value}<small>{unit}</small></div><div className="stat-note"><i />{note}</div></article>;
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
  context.font = "700 34px Hind, sans-serif";
  context.textBaseline = "middle";
  context.textAlign = "left";
  context.fillText(profile === "Satara Bloggers" ? "सातारा ब्लॉगर्स" : "पुणेरी खाऊगल्ली", 84, 97);

  context.font = "700 84px Hind, sans-serif";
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
  context.font = "700 84px Hind, sans-serif";
  context.textAlign = "left";
  context.textBaseline = "top";
  titleLines.forEach((line, index) => context.fillText(line, 112, titleTop + index * 100, 860));
  if (subtitle.trim()) {
    context.fillStyle = palette.accent;
    context.font = "600 38px Hind, sans-serif";
    context.fillText(subtitle.trim(), 112, titleTop + titleLines.length * 100 + 14, 860);
  }
  context.fillStyle = "#ffffffd9";
  context.font = "500 26px 'DM Sans', sans-serif";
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

function createDemoDraft({
  topic,
  profile,
  tone,
  format,
  business,
  place,
  price,
  notes,
  language,
  hookStyle,
  reelDuration,
  hashtagCount,
  videoTitle,
}: {
  topic: string;
  profile: Profile;
  tone: string;
  format: ContentFormat;
  business: string;
  place: string;
  price: string;
  notes: string;
  language: ContentLanguage;
  hookStyle: string;
  reelDuration: number;
  hashtagCount: number;
  videoTitle: string;
}): string {
  const Marathi = language !== "English";
  const English = language !== "Marathi";
  const MarathiTags = profile === "Satara Bloggers"
    ? ["#साताराब्लॉगर्स", "#सह्याद्री", "#भटकंती", "#महाराष्ट्र", "#ट्रेकिंग", "#किल्ले", "#सातारा", "#किल्लेभ्रमंती", "#महाराष्ट्रपर्यटन"]
    : ["#पुणेरीखाऊगल्ली", "#पुणेरीफूड", "#फूडरील", "#महाराष्ट्र", "#स्ट्रीटफूड", "#फूडब्लॉगर", "#पुणेखाद्यसंस्कृती", "#मिसळ", "#खाद्यप्रेमी"];
  const EnglishTags = profile === "Satara Bloggers"
    ? ["#SataraBloggers", "#Sahyadri", "#MaharashtraTourism", "#TravelReels", "#FortTrek", "#ExploreMaharashtra", "#SataraTourism", "#TravelMaharashtra", "#FortLovers"]
    : ["#PuneriKhaugalli", "#PuneFood", "#PuneFoodies", "#StreetFoodIndia", "#FoodReels", "#FoodReview", "#PuneEats", "#MisalPav", "#FoodiesOfPune"];
  const allTags = [...MarathiTags, ...EnglishTags, "#InstagramReels", "#ExploreIndia"].slice(0, hashtagCount);
  const suppliedDetails = [
    business.trim() ? `दुकान / ठिकाण: ${business.trim()}` : "",
    place.trim() ? `परिसर / पत्ता: ${place.trim()}` : "",
    price.trim() ? `किंमत: ${price.trim()}` : "",
  ].filter(Boolean);
  const missingDetails = profile === "Puneri Khaugalli"
    ? [business.trim() ? "" : "दुकानाचे नाव", place.trim() ? "" : "परिसर / पत्ता", price.trim() ? "" : "किंमत"].filter(Boolean)
    : [place.trim() ? "" : "नेमके ठिकाण", price.trim() ? "" : "अंतर / प्रवेश शुल्क (लागू असल्यास)"].filter(Boolean);

  const marathiSection = `🎬 3 Hook पर्याय (${hookStyle})\n1. ${profile === "Satara Bloggers" ? `सह्याद्रीच्या कुशीतलं हे ठिकाण पाहिलंय का? ${topic.trim()}!` : `${topic.trim()} — पुण्यातल्या खवय्यांनी चाखलंय का?`}\n2. ${profile === "Satara Bloggers" ? "हा नजारा पाहण्यासाठी इथपर्यंत याल का?" : "एका घासात एवढी चव? आजचा honest review!"}\n3. ${profile === "Satara Bloggers" ? "साताऱ्याची ही जागा अजूनही अनेकांना माहीत नाही!" : "पुण्याची ही खाद्य-जागा तुमच्या list मध्ये आहे का?"}\n\n⏱️ ${reelDuration}-second scene-by-scene script\n0–3s · Hook: ${topic.trim()} चा सर्वात लक्षवेधी shot + पहिला hook.\n3–${Math.round(reelDuration * 0.35)}s · Context: तुमच्या video मध्ये दिसणारा खरा अनुभव/परिसर दाखवा.\n${Math.round(reelDuration * 0.35)}–${Math.round(reelDuration * 0.75)}s · Main: तुमची नोंद आणि खात्रीचे तपशील सांगा.${notes.trim() ? ` Creator note: ${notes.trim()}` : " [ADD VERIFIED DETAIL]"}\n${Math.round(reelDuration * 0.75)}–${reelDuration}s · Payoff + CTA: तुमचे मत सांगा; “अशी आणखी मराठी ठिकाणं पाहायला follow करा!”\n\n🎙️ Voice-over script\n“आज आपण पाहतोय ${topic.trim()}. ${notes.trim() || "[तुमचा प्रत्यक्ष अनुभव इथे सांगा]"} ${suppliedDetails.length ? suppliedDetails.join(", ") : "[खात्रीचे नाव, ठिकाण, किंमत असल्यास जोडा]"} तुमचं मत comment करा आणि पुढच्या reel साठी follow करा!”\n\n📱 On-screen subtitles\n${videoTitle.trim() || topic.trim()} · प्रत्येक scene साठी लहान, वाचनीय subtitles ठेवा.\n\n📝 Caption\n${topic.trim()} — ${profile}. ${suppliedDetails.join(" · ") || "[ठिकाण/दुकान/किंमत फक्त खात्री असल्यास लिहा]"}\nतुमचा अनुभव comment करा; पुढच्या reel साठी follow करा!\n\n📣 CTA: Save करा · मित्राला share करा · follow करा.\n🏷️ Hashtags (${allTags.length})\n${allTags.join(" ")}\n\n🔎 Keywords: ${profile === "Satara Bloggers" ? "Satara travel, Sahyadri, Maharashtra forts, local trekking" : "Pune food, Pune street food, food review, Marathi food vlog"}\n🖼️ Thumbnail title: ${videoTitle.trim() || (Marathi ? topic.trim() : `Discover: ${topic.trim()}`)}\n\n❓ Publish करण्याआधी पडताळा: ${missingDetails.length ? missingDetails.join(", ") : "सर्व दुकान/ठिकाण/किंमत तपशील video शी जुळतात का ते पाहा."}`;
  const englishSection = `🎬 3 hook options (${hookStyle})\n1. ${profile === "Satara Bloggers" ? `Would you trek all the way for this Sahyadri view? ${topic.trim()}!` : `Pune foodies, have you tried ${topic.trim()}?`}\n2. ${profile === "Satara Bloggers" ? "This hidden Satara view deserves a spot on your list!" : "One bite, one honest review — worth the hype?"}\n3. ${profile === "Satara Bloggers" ? "Save this Maharashtra escape for your next weekend!" : "Is this Pune's next must-try food stop?"}\n\n⏱️ ${reelDuration}-second shot plan\n0–3s · Open with the strongest real clip and hook.\n3–${Math.round(reelDuration * 0.35)}s · Set the scene using details actually visible in your footage.\n${Math.round(reelDuration * 0.35)}–${Math.round(reelDuration * 0.75)}s · Story/review: ${notes.trim() || "[ADD YOUR VERIFIED FIRST-HAND DETAIL]"}\n${Math.round(reelDuration * 0.75)}–${reelDuration}s · Payoff + CTA: “Save this reel and follow for more local finds.”\n\n🎙️ Voice-over: “Today we're exploring ${topic.trim()}. ${notes.trim() || "[Add your genuine first-hand experience]"} ${suppliedDetails.join(", ") || "[Only add verified location, shop or price]"} What should we try next? Comment below and follow!”\n\n📝 Caption: ${topic.trim()} — ${profile}. ${suppliedDetails.join(" · ") || "[Add verified details only]"} Share your experience in the comments.\n📣 CTA: Save · Share · Follow.\n🏷️ Hashtags (${allTags.length}): ${allTags.join(" ")}\n🔎 Keywords: ${profile === "Satara Bloggers" ? "Satara travel, Sahyadri, Maharashtra forts, local trekking" : "Pune food, Pune street food, food review, Marathi food vlog"}\n🖼️ Thumbnail title: ${videoTitle.trim() || `Discover: ${topic.trim()}`}\n\n❓ Verify before publishing: ${missingDetails.length ? missingDetails.join(", ") : "confirm every shop/location/price detail against the video."}`;
  return `✍️ ${format} · ${profile} · ${language}\n${topic.trim()} — ${tone} · ${reelDuration}s\n${suppliedDetails.length ? `\n✅ Creator-provided facts: ${suppliedDetails.join(" · ")}\n` : ""}\n${Marathi ? `${marathiSection}\n\n` : ""}${English ? englishSection : ""}\n\n⚠️ Viral reach ची हमी नाही. Publish करण्यापूर्वी facts व subtitles तपासा.`;
}
