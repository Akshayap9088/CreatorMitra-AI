import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import { spawn } from "node:child_process";
import { copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

dotenv.config();

const app = express();
const port = Number(process.env.PORT ?? 4000);
const clientOrigins = (process.env.CLIENT_ORIGIN ?? "http://localhost:5173,https://localhost")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const uploadDirectory = path.resolve(process.env.UPLOAD_DIR ?? "uploads");
const maxUploadMb = Number(process.env.MAX_UPLOAD_MB ?? 100);
const maxUploadBytes = maxUploadMb * 1024 * 1024;
const maxVoiceOverBytes = 25 * 1024 * 1024;
const maxRenderDurationSeconds = Number(process.env.MAX_RENDER_DURATION_SECONDS ?? 90);
const ffmpegPath = process.env.FFMPEG_PATH ?? "ffmpeg";
const ffprobePath = process.env.FFPROBE_PATH ?? "ffprobe";
const ffmpegFontName = process.env.FFMPEG_FONT_NAME ?? "Noto Sans Devanagari";
const aiProviders = {
  openai: Boolean(process.env.OPENAI_API_KEY),
  gemini: Boolean(process.env.GEMINI_API_KEY),
};

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
if (!Number.isFinite(maxUploadMb) || maxUploadMb <= 0) {
  throw new Error("MAX_UPLOAD_MB must be a positive number.");
}
if (!Number.isInteger(maxRenderDurationSeconds) || maxRenderDurationSeconds < 1 || maxRenderDurationSeconds > 600) {
  throw new Error("MAX_RENDER_DURATION_SECONDS must be an integer between 1 and 600.");
}
if (!/^[\p{L}\p{N} -]{1,80}$/u.test(ffmpegFontName)) {
  throw new Error("FFMPEG_FONT_NAME may contain only letters, numbers, spaces, and hyphens (up to 80 characters).");
}

await mkdir(uploadDirectory, { recursive: true });

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || clientOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS origin is not allowed: ${origin}`));
    },
  }),
);
app.use(express.json({ limit: "1mb" }));

const storage = multer.diskStorage({
  destination: (_request, _file, callback) => callback(null, uploadDirectory),
  filename: (_request, file, callback) => {
    const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, "_");
    callback(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: maxUploadBytes },
  fileFilter: (_request, file, callback) => {
    if (!file.mimetype.startsWith("video/")) {
      callback(new Error("कृपया video file निवडा."));
      return;
    }
    callback(null, true);
  },
});
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxVoiceOverBytes },
  fileFilter: (_request, file, callback) => {
    if (!file.mimetype.startsWith("audio/")) {
      callback(new Error("कृपया audio recording निवडा."));
      return;
    }
    callback(null, true);
  },
});

app.get("/api/health", (_request, response) => {
  response.json({
    status: "ok",
    aiConfigured: aiProviders.openai || aiProviders.gemini,
    aiProviders,
    metaConfigured: Boolean(process.env.META_APP_ID && process.env.META_REDIRECT_URI),
    maxUploadMb,
    maxRenderDurationSeconds,
  });
});

app.post("/api/generate", async (request, response) => {
  const requestBody: unknown = request.body;
  if (typeof requestBody !== "object" || requestBody === null || Array.isArray(requestBody)) {
    response.status(400).json({ error: "Content request योग्य JSON object असावा." });
    return;
  }
  const { topic, platform, tone, profile, contentFormat, provider, facts, language, hookStyle, reelDuration, hashtagCount } = requestBody as {
    topic?: string;
    platform?: string;
    tone?: string;
    profile?: string;
    contentFormat?: string;
    provider?: string;
    language?: string;
    hookStyle?: string;
    reelDuration?: number;
    hashtagCount?: number;
    facts?: { place?: string; business?: string; price?: string; notes?: string };
  };

  if (typeof topic !== "string" || !topic.trim()) {
    response.status(400).json({ error: "विषय लिहा." });
    return;
  }
  if (topic.length > 3000) {
    response.status(400).json({ error: "विषय 3,000 अक्षरांपेक्षा लहान ठेवा." });
    return;
  }
  if (profile !== "Satara Bloggers" && profile !== "Puneri Khaugalli") {
    response.status(400).json({ error: "ओळखता न आलेले creator profile." });
    return;
  }
  const permittedFormats = ["Reel script", "Caption", "Story"];
  if (contentFormat && !permittedFormats.includes(contentFormat)) {
    response.status(400).json({ error: "Content format निवड पुन्हा तपासा." });
    return;
  }
  if (language && !["Marathi", "English", "Bilingual"].includes(language)) {
    response.status(400).json({ error: "Language निवड पुन्हा तपासा." });
    return;
  }
  if (hookStyle && !["Curiosity", "Question", "Challenge", "Story"].includes(hookStyle)) {
    response.status(400).json({ error: "Hook style निवड पुन्हा तपासा." });
    return;
  }
  if (reelDuration !== undefined && ![15, 30, 45, 60].includes(reelDuration)) {
    response.status(400).json({ error: "Reel duration 15, 30, 45 किंवा 60 seconds असावा." });
    return;
  }
  if (hashtagCount !== undefined && (!Number.isInteger(hashtagCount) || hashtagCount < 5 || hashtagCount > 20)) {
    response.status(400).json({ error: "Hashtag संख्या 5 ते 20 दरम्यान निवडा." });
    return;
  }
  if (platform && platform !== "Instagram") {
    response.status(400).json({ error: "आत्ता Instagram साठीच content तयार करता येते." });
    return;
  }
  const permittedTones = ["मैत्रीपूर्ण", "माहितीपूर्ण", "मजेशीर", "उत्साही"];
  if (tone && !permittedTones.includes(tone)) {
    response.status(400).json({ error: "Tone निवड पुन्हा तपासा." });
    return;
  }
  if (provider && !["demo", "openai", "gemini"].includes(provider)) {
    response.status(400).json({ error: "AI provider निवड पुन्हा तपासा." });
    return;
  }
  if (facts !== undefined && (typeof facts !== "object" || facts === null || Array.isArray(facts))) {
    response.status(400).json({ error: "अतिरिक्त तपशील object स्वरूपात पाठवा." });
    return;
  }
  const factFields = [
    ["दुकान किंवा ठिकाण", facts?.business],
    ["परिसर किंवा पत्ता", facts?.place],
    ["किंमत", facts?.price],
    ["Creator ने दिलेल्या नोंदी", facts?.notes],
  ] as const;
  if (factFields.some(([, value]) => value !== undefined && (typeof value !== "string" || value.length > 500))) {
    response.status(400).json({ error: "प्रत्येक अतिरिक्त तपशील 500 अक्षरांपेक्षा लहान ठेवा." });
    return;
  }

  const selectedProvider =
    provider ?? (aiProviders.openai ? "openai" : aiProviders.gemini ? "gemini" : "demo");

  if (selectedProvider === "demo") {
    const suppliedFacts = factFields.filter(([, value]) => value?.trim());
    const missingDetails =
      profile === "Puneri Khaugalli"
        ? ["दुकानाचे नाव", "परिसर / पत्ता", "किंमत"].filter(
            (label, index) => ![facts?.business, facts?.place, facts?.price][index]?.trim(),
          )
        : ["नेमके ठिकाण", "अंतर / प्रवेश शुल्क (लागू असल्यास)"].filter(
            (label, index) => ![facts?.place, facts?.price][index]?.trim(),
          );
    response.json({
      mode: "demo",
      content: `✍️ ${contentFormat ?? "Reel script"} · ${profile}\n${topic.trim()} — ${tone ?? "मैत्रीपूर्ण"} अंदाजात ${platform ?? "Instagram"} साठी.\n${suppliedFacts.length ? `\nतुम्ही दिलेले तपशील: ${suppliedFacts.map(([label, value]) => `${label}: ${value?.trim()}`).join(" · ")}\n` : ""}\n🎬 सुरुवातीचा Hook\n${profile === "Satara Bloggers" ? `सह्याद्रीच्या कुशीतलं हे ठिकाण पाहिलंय का? ${topic.trim()}` : `${topic.trim()} — पुण्यातल्या खवय्यांनी चाखलंय का?`}\n\n📝 Script / Caption\nआजचा अनुभव: ${topic.trim()}.\n${facts?.notes?.trim() ? `तुमची नोंद: ${facts.notes.trim()}.` : "तुमच्या video मधील खरी चव, अनुभव आणि तपशील इथे जोडा."}\n${facts?.business?.trim() ? `${facts.business.trim()}${facts?.place?.trim() ? ` · ${facts.place.trim()}` : ""}${facts?.price?.trim() ? ` · ${facts.price.trim()}` : ""}` : "[फक्त खात्रीचे दुकान / ठिकाण / किंमत तपशील इथे जोडा.]"}\nअशीच मराठी content पाहण्यासाठी follow करा!\n\n#मराठी ${profile === "Satara Bloggers" ? "#साताराब्लॉगर्स #सह्याद्री #भटकंती" : "#पुणेरीखाऊगल्ली #पुणेरीखाद्यसंस्कृती #फूडरील"} #महाराष्ट्र\n\n❓ मसुदा अचूक करण्यासाठी तपशील द्या: ${missingDetails.length ? missingDetails.join(", ") : "दुकानाचे नाव, किंमत आणि ठिकाण video शी जुळतात याची खात्री करा."}`,
    });
    return;
  }
  if (selectedProvider === "openai" && !aiProviders.openai) {
    response.status(503).json({ error: "OpenAI उपलब्ध नाही. Server वर OPENAI_API_KEY configure करा." });
    return;
  }
  if (selectedProvider === "gemini" && !aiProviders.gemini) {
    response.status(503).json({ error: "Gemini उपलब्ध नाही. Server वर GEMINI_API_KEY configure करा." });
    return;
  }

  try {
    const profileStyle =
      profile === "Satara Bloggers"
        ? "सातारा, किल्ले, सह्याद्री, धबधबे, ट्रेकिंग, पर्यटन आणि स्थानिक लोककथा यांवर आधारित प्रवासकथा."
        : "पुणेरी स्ट्रीट फूड, दुकानांची चव, food review आणि food challenge यांवर आधारित चविष्ट पण प्रामाणिक मजकूर.";
    const providedFacts = factFields
      .filter(([, value]) => value?.trim())
      .map(([label, value]) => `${label}: ${value?.trim()}`)
      .join("\n");
    const systemPrompt =
      "You are a senior Marathi and English Instagram Reels writer for Maharashtra creators. Write an actionable, detailed short-form video template, not generic filler. Never invent an unprovided price, business, address, history, rating, distance, safety condition, or visual detail. Mark missing facts [ADD VERIFIED DETAIL] and list exact questions for the creator. Never promise virality or guaranteed reach. Provide 3 distinct opening hooks; a timed scene-by-scene shot list; spoken voice-over; on-screen title/subtitle cues; caption; CTA; requested number of relevant, non-spam hashtags; searchable keywords; and a thumbnail title. Keep every supplied fact unchanged.";
    const userPrompt = `Profile: ${profile}\nProfile voice/style: ${profileStyle}\nPlatform: ${platform ?? "Instagram Reels"}\nOutput format: ${contentFormat ?? "Reel script"}\nOutput language: ${language ?? "Marathi"}\nTone: ${tone ?? "मैत्रीपूर्ण"}\nHook approach: ${hookStyle ?? "Curiosity"}\nTarget reel length: ${reelDuration ?? 30} seconds\nExactly ${hashtagCount ?? 12} relevant hashtags\nTopic: ${topic.trim()}\nVerified facts provided by the creator:\n${providedFacts || "None. Do not infer facts; put placeholders and ask the creator."}\nMake the timings add up to ${reelDuration ?? 30} seconds. If bilingual was requested, provide matched Marathi and English versions. Give several strong hook variants and practical opening-shot ideas.`;
    const aiResponse =
      selectedProvider === "openai"
        ? await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
              ],
              temperature: 0.8,
            }),
          })
        : await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(process.env.GEMINI_MODEL ?? "gemini-2.5-flash")}:generateContent`,
            {
              method: "POST",
              headers: {
                "x-goog-api-key": process.env.GEMINI_API_KEY ?? "",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ role: "user", parts: [{ text: userPrompt }] }],
                generationConfig: { temperature: 0.8 },
              }),
            },
          );
    const result = (await aiResponse.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      error?: { message?: string };
    };

    if (!aiResponse.ok) {
      console.error(`${selectedProvider} generation failed:`, result.error?.message ?? aiResponse.statusText);
      response.status(aiResponse.status >= 400 && aiResponse.status < 500 ? aiResponse.status : 502).json({
        error: result.error?.message ?? `${selectedProvider} AI सेवा उपलब्ध नाही.`,
      });
      return;
    }
    const content =
      selectedProvider === "openai"
        ? result.choices?.[0]?.message?.content
        : result.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("");
    if (!content) {
      response.status(502).json({ error: "AI कडून मजकूर मिळाला नाही." });
      return;
    }
    response.json({ mode: "live", provider: selectedProvider, content });
  } catch (error) {
    console.error("Content generation failed:", error);
    response.status(502).json({ error: "AI सेवेशी संपर्क होऊ शकला नाही." });
  }
});

app.post("/api/videos", (request, response) => {
  upload.single("video")(request, response, (error) => {
    if (error) {
      const message =
        error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
          ? `Video ${maxUploadMb} MB पेक्षा लहान असावा.`
          : error.message;
      response.status(error instanceof multer.MulterError ? 413 : 400).json({ error: message });
      return;
    }
    if (!request.file) {
      response.status(400).json({ error: "Video file मिळाली नाही." });
      return;
    }
    response.status(201).json({
      id: request.file.filename,
      name: request.file.originalname,
      size: request.file.size,
      mimeType: request.file.mimetype,
      uploadedAt: new Date().toISOString(),
    });
  });
});

app.post("/api/videos/:id/transcribe", async (request, response) => {
  if (!process.env.OPENAI_API_KEY) {
    response.status(503).json({ error: "Transcription साठी server वर OPENAI_API_KEY configure करा." });
    return;
  }

  const fileName = path.basename(request.params.id);
  const filePath = path.join(uploadDirectory, fileName);

  try {
    const fileStats = await stat(filePath);
    if (fileStats.size > 25 * 1024 * 1024) {
      response.status(413).json({ error: "Transcription साठी video 25 MB पेक्षा लहान असावा." });
      return;
    }
    if (!/\.(mp3|mp4|mpeg|mpga|m4a|wav|webm)$/i.test(fileName)) {
      response.status(415).json({ error: "Transcription साठी MP3, MP4, MPEG, M4A, WAV किंवा WebM वापरा." });
      return;
    }
    const file = await readFile(filePath);
    const form = new FormData();
    form.append("file", new Blob([file]), fileName);
    form.append("model", "whisper-1");
    form.append("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "segment");

    const transcription = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: form,
    });
    const result = (await transcription.json()) as {
      text?: string;
      segments?: Array<{ start: number; end: number; text: string }>;
      error?: { message?: string };
    };
    if (!transcription.ok) {
      response.status(transcription.status).json({ error: result.error?.message ?? "Transcription अयशस्वी." });
      return;
    }

    const srt = (result.segments ?? [])
      .map(
        (segment, index) =>
          `${index + 1}\n${toSrtTime(segment.start)} --> ${toSrtTime(segment.end)}\n${segment.text.trim()}\n`,
      )
      .join("\n");
    const subtitleName = `${fileName}.srt`;
    await writeFile(path.join(uploadDirectory, subtitleName), srt, "utf8");
    response.json({ text: result.text ?? "", subtitleFile: subtitleName, srt });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      response.status(404).json({ error: "आधी video upload करा." });
      return;
    }
    console.error("Transcription failed:", error);
    response.status(502).json({ error: "Transcription सेवा उपलब्ध नाही." });
  }
});

app.post("/api/audio", (request, response) => {
  audioUpload.single("audio")(request, response, async (error) => {
    if (error) {
      const message = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
        ? "Voice-over audio 25 MB पेक्षा लहान असावा."
        : error.message;
      response.status(error instanceof multer.MulterError ? 413 : 400).json({ error: message });
      return;
    }
    if (!request.file) {
      response.status(400).json({ error: "Audio recording मिळाली नाही." });
      return;
    }

    const extensionByMimeType: Record<string, string> = {
      "audio/aac": ".aac",
      "audio/mp4": ".m4a",
      "audio/mpeg": ".mp3",
      "audio/ogg": ".ogg",
      "audio/wav": ".wav",
      "audio/webm": ".webm",
      "audio/x-m4a": ".m4a",
      "audio/x-wav": ".wav",
    };
    const normalizedMimeType = request.file.mimetype.split(";")[0].trim().toLowerCase();
    const extension = extensionByMimeType[normalizedMimeType];
    if (!extension) {
      response.status(415).json({ error: "Voice-over साठी WebM, MP4/M4A, MP3, WAV, OGG किंवा AAC audio वापरा." });
      return;
    }

    const id = `${randomUUID()}${extension}`;
    try {
      await writeFile(path.join(uploadDirectory, id), request.file.buffer, { flag: "wx" });
    } catch (writeError) {
      console.error("Voice-over upload failed:", writeError);
      response.status(500).json({ error: "Voice-over audio server वर जतन करता आला नाही." });
      return;
    }
    response.status(201).json({
      id,
      name: path.basename(request.file.originalname),
      size: request.file.size,
      mimeType: request.file.mimetype,
      uploadedAt: new Date().toISOString(),
    });
  });
});

app.post("/api/videos/:id/render", async (request, response) => {
  const fileName = path.basename(request.params.id);
  const inputPath = path.join(uploadDirectory, fileName);
  const requestBody: unknown = request.body;
  if (typeof requestBody !== "object" || requestBody === null || Array.isArray(requestBody)) {
    response.status(400).json({ error: "Render settings योग्य JSON object असावेत." });
    return;
  }
  const { title, subtitles, voiceOverId, voiceOverMode } = requestBody as {
    title?: unknown;
    subtitles?: unknown;
    voiceOverId?: unknown;
    voiceOverMode?: unknown;
  };
  if (title !== undefined && (typeof title !== "string" || title.length > 70)) {
    response.status(400).json({ error: "Title 70 अक्षरांपेक्षा लहान ठेवा." });
    return;
  }
  if (subtitles !== undefined && (typeof subtitles !== "string" || subtitles.length > 50_000)) {
    response.status(400).json({ error: "SRT subtitles 50,000 अक्षरांपेक्षा लहान ठेवा." });
    return;
  }
  if (voiceOverId !== undefined && (typeof voiceOverId !== "string" || !/^[0-9a-f-]{36}\.(aac|m4a|mp3|ogg|wav|webm)$/i.test(voiceOverId))) {
    response.status(400).json({ error: "Voice-over asset निवड पुन्हा तपासा." });
    return;
  }
  if (voiceOverMode !== undefined && voiceOverMode !== "mix" && voiceOverMode !== "replace") {
    response.status(400).json({ error: "Voice-over mode mix किंवा replace असावा." });
    return;
  }
  const subtitleText = typeof subtitles === "string" ? subtitles.trim() : "";
  if (subtitleText && !isValidSrt(subtitleText)) {
    response.status(400).json({ error: "Subtitles वैध SRT format मध्ये द्या किंवा रिकामे ठेवा." });
    return;
  }

  const inputId = randomUUID();
  const titleFileName = `${inputId}-title.txt`;
  const subtitlesFileName = `${inputId}-subtitles.srt`;
  const fontFileName = `${inputId}-font.ttf`;
  const outputFileName = `${inputId}-render.mp4`;
  const outputPath = path.join(uploadDirectory, outputFileName);
  const voiceOverPath = typeof voiceOverId === "string" ? path.join(uploadDirectory, path.basename(voiceOverId)) : "";
  const tempFiles = [
    path.join(uploadDirectory, titleFileName),
    path.join(uploadDirectory, subtitlesFileName),
    path.join(uploadDirectory, fontFileName),
    outputPath,
  ];
  let downloadInProgress = false;

  try {
    let inputStats;
    try {
      inputStats = await stat(inputPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        response.status(404).json({ error: "अपलोड केलेली video file सापडली नाही." });
        return;
      }
      throw error;
    }
    if (!inputStats.isFile()) {
      response.status(404).json({ error: "अपलोड केलेली video file सापडली नाही." });
      return;
    }
    if (inputStats.size > maxUploadBytes) {
      response.status(413).json({ error: `Render साठी video ${maxUploadMb} MB पेक्षा लहान असावा.` });
      return;
    }
    if (voiceOverPath) {
      let voiceStats;
      try {
        voiceStats = await stat(voiceOverPath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          response.status(404).json({ error: "अपलोड केलेला voice-over audio सापडला नाही." });
          return;
        }
        throw error;
      }
      if (!voiceStats.isFile() || voiceStats.size > maxVoiceOverBytes) {
        response.status(413).json({ error: "Voice-over audio 25 MB पेक्षा लहान असावा." });
        return;
      }
    }

    const probe = await runMediaCommand(ffprobePath, [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      inputPath,
    ]);
    const durationSeconds = Number(probe.stdout.trim());
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      response.status(422).json({ error: "Video duration तपासता आली नाही; दुसरी video file वापरून पाहा." });
      return;
    }
    if (durationSeconds > maxRenderDurationSeconds) {
      response.status(413).json({
        error: `या server वर render साठी video ${maxRenderDurationSeconds} seconds पेक्षा लहान असावा.`,
      });
      return;
    }

    const titleText = typeof title === "string" ? title.trim() : "";
    if (titleText) await writeFile(tempFiles[0], titleText, "utf8");
    if (subtitleText) await writeFile(tempFiles[1], subtitleText, "utf8");
    const fontPath = process.env.FFMPEG_FONT_FILE;
    if (fontPath) {
      let fontStats;
      try {
        fontStats = await stat(fontPath);
      } catch {
        response.status(503).json({ error: "FFMPEG_FONT_FILE मधील font file server वर सापडली नाही." });
        return;
      }
      if (!fontStats.isFile() || ![".ttf", ".otf", ".ttc"].includes(path.extname(fontPath).toLowerCase())) {
        response.status(503).json({ error: "FFMPEG_FONT_FILE मध्ये समर्थित .ttf, .otf किंवा .ttc font file द्या." });
        return;
      }
      await copyFile(fontPath, tempFiles[2]);
    }

    const filters = [
      "scale=720:1280:force_original_aspect_ratio=increase",
      "crop=720:1280",
    ];
    if (titleText) {
      filters.push(
        `drawtext=${fontPath ? `fontfile=${fontFileName}:` : ""}textfile=${titleFileName}:expansion=none:fontcolor=white:fontsize=46:box=1:boxcolor=black@0.65:boxborderw=22:x=(w-text_w)/2:y=96:enable='between(t,0,4)'`,
      );
    }
    if (subtitleText) {
      filters.push(
        `subtitles=${subtitlesFileName}:${fontPath ? "fontsdir=." : ""}${fontPath ? ":" : ""}force_style='FontName=${ffmpegFontName},FontSize=26,PrimaryColour=&H00FFFFFF,OutlineColour=&H80000000,BorderStyle=1,Outline=2,Shadow=0,Alignment=2,MarginV=120'`,
      );
    }

    const inputHasAudio = voiceOverPath
      ? Boolean((await runMediaCommand(ffprobePath, [
          "-v", "error",
          "-select_streams", "a:0",
          "-show_entries", "stream=index",
          "-of", "csv=p=0",
          inputPath,
        ])).stdout.trim())
      : false;
    const renderArgs = [
      "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
      "-i", inputPath,
      ...(voiceOverPath ? ["-i", voiceOverPath] : []),
      "-t", durationSeconds.toFixed(3),
      "-map", "0:v:0",
      "-vf", filters.join(","),
    ];
    if (!voiceOverPath) {
      renderArgs.push("-map", "0:a?");
    } else if (voiceOverMode === "replace") {
      renderArgs.push("-map", "1:a:0");
    } else if (inputHasAudio) {
      renderArgs.push(
        "-filter_complex",
        "[0:a:0]volume=0.35[original];[1:a:0]volume=1[voice];[original][voice]amix=inputs=2:duration=longest:dropout_transition=2[aout]",
        "-map", "[aout]",
      );
    } else {
      renderArgs.push("-map", "1:a:0");
    }
    renderArgs.push(
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "23",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "128k",
      "-movflags", "+faststart",
      outputPath,
    );
    await runMediaCommand(ffmpegPath, renderArgs, 8 * 60 * 1000);

    const outputStats = await stat(outputPath);
    if (!outputStats.isFile() || outputStats.size === 0) {
      throw new Error("FFmpeg ने रिकामी output file तयार केली.");
    }
    downloadInProgress = true;
    response.download(outputPath, "creatormitra-reel.mp4", (error) => {
      if (error) {
        console.error("Rendered video download failed:", error);
        if (!response.headersSent) {
          response.status(500).json({ error: "Rendered MP4 पाठवता आली नाही." });
        }
      }
      void Promise.all(tempFiles.map((filePath) => rm(filePath, { force: true })));
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      response.status(503).json({
        error: "FFmpeg आणि FFprobe server वर उपलब्ध नाहीत. FFMPEG_PATH व FFPROBE_PATH configure करून सेवा restart करा.",
      });
      return;
    }
    if ((error as NodeJS.ErrnoException).code === "ENOTDIR") {
      response.status(404).json({ error: "अपलोड केलेली video file सापडली नाही." });
      return;
    }
    console.error("Video render failed:", error);
    response.status(422).json({
      error: error instanceof Error && error.message.startsWith("FFmpeg command failed")
        ? "Video render अयशस्वी. Video codec आणि FFmpeg filters तपासून पुन्हा प्रयत्न करा."
        : "Video render पूर्ण करता आला नाही.",
    });
  } finally {
    if (!downloadInProgress) {
      await Promise.all(tempFiles.map((filePath) => rm(filePath, { force: true })));
    } else {
      await Promise.all(tempFiles.slice(0, -1).map((filePath) => rm(filePath, { force: true })));
    }
  }
});

app.get("/api/meta/status", (_request, response) => {
  response.json({
    configured: Boolean(process.env.META_APP_ID && process.env.META_REDIRECT_URI),
    publishingEnabled: false,
    analyticsEnabled: false,
  });
});

function isValidSrt(value: string): boolean {
  const blocks = value.split(/\r?\n\s*\r?\n/).filter((block) => block.trim());
  return blocks.length > 0 && blocks.every((block) => {
    const lines = block.split(/\r?\n/);
    const timingLine = lines.find((line) => line.includes("-->"));
    if (!timingLine || lines.indexOf(timingLine) === lines.length - 1) return false;
    return /^\d{2}:\d{2}:\d{2}[,.]\d{3}\s+-->\s+\d{2}:\d{2}:\d{2}[,.]\d{3}$/.test(timingLine.trim());
  });
}

function runMediaCommand(
  command: string,
  args: string[],
  timeoutMs = 30_000,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: uploadDirectory, windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Media command timed out."));
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { stdout += chunk; });
    child.stderr.on("data", (chunk: string) => {
      stderr = `${stderr}${chunk}`.slice(-8000);
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`FFmpeg command failed (${code}): ${stderr}`));
      }
    });
  });
}

function toSrtTime(seconds: number): string {
  const milliseconds = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const wholeSeconds = Math.floor((milliseconds % 60_000) / 1000);
  const remainder = milliseconds % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(wholeSeconds).padStart(2, "0")},${String(remainder).padStart(3, "0")}`;
}

app.use(
  (
    error: unknown,
    _request: express.Request,
    response: express.Response,
    _next: express.NextFunction,
  ) => {
    if (
      error instanceof SyntaxError &&
      "status" in error &&
      error.status === 400 &&
      "type" in error &&
      error.type === "entity.parse.failed"
    ) {
      response.status(400).json({ error: "Request JSON योग्य format मध्ये पाठवा." });
      return;
    }
    console.error("Unhandled API error:", error);
    response.status(500).json({ error: "Server मध्ये अनपेक्षित त्रुटी आली." });
  },
);

app.listen(port, () => {
  console.log(`CreatorMitra API listening on port ${port}`);
});
