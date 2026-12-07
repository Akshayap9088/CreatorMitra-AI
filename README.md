# CreatorMitra AI

A mobile-first Marathi creator studio for **Satara Bloggers** and **Puneri Khaugalli**, delivered as an installable PWA with a Capacitor Android project. The React client and Express API are separately deployable apps.

## Requirements

- Node.js 20 or newer
- npm
- Optional: an OpenAI API key, a Gemini API key, or both for live content generation
- For building an Android APK: Android Studio, Android SDK, and a compatible JDK

## Run locally

Open two PowerShell terminals from the `CreatorMitra-AI` folder.

Terminal 1 — API:

```powershell
cd server
Copy-Item .env.example .env
npm install
npm run dev
```

Terminal 2 — web client:

```powershell
cd client
Copy-Item .env.example .env
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). The API runs at `http://localhost:4000`.

Without provider keys, content generation runs in clearly marked local demo mode. Set `OPENAI_API_KEY`, `GEMINI_API_KEY`, or both in `server/.env`; the AI Studio lets you choose a configured provider. Keys stay on the server and must never go in the client `.env` or be committed. OpenAI transcription currently requires `OPENAI_API_KEY`.

## Included workflows

- Separate profile workspaces for Satara Bloggers and Puneri Khaugalli.
- Dark charcoal, Sahyadri-green, saffron-accented, responsive Marathi-first workspace.
- Installable PWA with offline app shell, local demo script generator, and browser-local drafts.
- Capacitor Android project and Windows debug-APK build command.
- Profile-specific Reel script, caption, or Story generation. Add verified shop/place/price notes; live AI is instructed not to invent missing facts and to request details. Demo mode is clearly marked and uses placeholders.
- Video upload to the API's local uploads directory, file size/type/date/duration/resolution display, and optional OpenAI transcription with SRT output.
- Synchronous FFmpeg MP4 rendering to a 720×1280 (9:16) Reel, with a title overlay for the first four seconds and optional timed SRT subtitles burned in. The source upload remains unchanged.
- Voice-over studio: read the generated narration aloud into the browser microphone, or upload a pre-recorded audio file. The MP4 renderer can mix narration over the source audio or replace it.
- Thumbnail designer with Satara/Pune branding, three color templates, a video frame or uploaded image background, and 1080×1350 PNG export.
- Local video preview and transcript-to-script handoff; SRT captions can be edited before rendering.
- Draft, planned, scheduled, and published calendar statuses persisted in that browser's local storage.
- Meta integration readiness/configuration status only. Real Instagram publishing and analytics require an eligible Professional account, Meta app setup, permissions, and tokens; they are not implemented in this starter.

## MVP scope and known limits

This is a mobile-ready starter, not the full AI video editing / automation roadmap. Rendering requires FFmpeg and FFprobe on the API host, including the `drawtext`, `subtitles`/libass, and `libx264` features. Each render is synchronous, limited to 90 seconds by default (configurable up to 600 seconds), and may take several minutes; the request times out after eight minutes. Rendering crops the source to portrait 9:16, overlays the title for four seconds, burns valid SRT subtitles when provided, and optionally mixes or replaces its audio using a user-recorded/uploaded narration. Voice-profile creation, custom voice cloning, and text-to-speech are not implemented. Thumbnail PNGs are composed locally in the browser from an uploaded image or a frame from the uploaded video; scene recognition, silence removal, beat sync, noise cleanup, and image-generation are not included. Video metadata is inspected in the browser and optional speech-to-text is available through OpenAI; use the transcript and your own verified notes as input to the script writer. Review names, prices, locations, and Marathi spelling before publishing.

### Configure FFmpeg for rendering

Install an FFmpeg build that includes FFprobe, the `drawtext` and `subtitles` filters, and the `libx264` encoder on the API host. Make both `ffmpeg` and `ffprobe` available on `PATH`, or set their executable paths in `server/.env`. To render Marathi titles reliably, set `FFMPEG_FONT_FILE` to a Devanagari-capable `.ttf`, `.otf`, or `.ttc` font file and set `FFMPEG_FONT_NAME` to that font's family name (default `Noto Sans Devanagari`). Restart the API after configuration. The `/api/health` response reports the render duration limit.

The client uploads the video first, then calls `POST /api/videos/:id/render` with JSON `{ "title": "...", "subtitles": "<SRT text>", "voiceOverId": "<uploaded-audio-id>", "voiceOverMode": "mix" }`. Title, subtitles, and voice-over are optional; title is limited to 70 characters, SRT to 50,000 characters, and voice-over uploads to 25 MB. `voiceOverMode` can be `mix` (default; original audio is reduced) or `replace` (narration only). The endpoint returns `video/mp4` or an explicit configuration/validation error. `POST /api/audio` accepts an audio file as multipart field `audio`. Uploaded source and narration media remain in `UPLOAD_DIR`, so use persistent object storage and a retention policy before production.

Thumbnail export is client-side: choose `Thumbnail`, upload an image or first upload a video in `व्हिडिओ`, then enter a title and export the generated 1080×1350 PNG. Voice-over recording needs a microphone permission and a secure context (HTTPS or localhost). Paste the script's narration into `Voice-over`, read it into the microphone, or upload a previously recorded narration. That audio is uploaded to the API for rendering; it is not used to train or clone a voice.

## Install the web app

Deploy the client to an HTTPS origin and open it in a supported mobile browser. Choose **Install app** / **Add to Home Screen** from the browser; Chromium browsers can also show the in-app install button when installation is available. Offline, the app shell, local demo script generator, and browser-local drafts work; live AI, API-backed transcription, and video upload need an internet connection and a running server. Calendar data remains in that browser's local storage.

## Build a Windows Android debug APK

Install Android Studio, the Android SDK, and JDK 21, then open a terminal with these configured environment variables. From the `client` folder:

```powershell
npm install
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
npm run android:sync
npm run android:debug
```

The debug APK is written to `client/android/app/build/outputs/apk/debug/app-debug.apk`. To connect it to a deployed API, set `VITE_API_BASE_URL` in `client/.env` to the HTTPS API origin **before** running `android:sync`; Capacitor packages the built web bundle into the APK. Do not put provider secrets in the app. A signed release APK/AAB needs your own release signing key and is not produced by the debug command.

## Configuration

### Server (`server/.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API listen port |
| `CLIENT_ORIGIN` | `http://localhost:5173,https://localhost` | Comma-separated allowed origins; add the deployed web origin when hosting the client separately |
| `OPENAI_API_KEY` | unset | Server-only key for live AI generation/transcription |
| `OPENAI_MODEL` | `gpt-4o-mini` | Text generation model |
| `GEMINI_API_KEY` | unset | Server-only key for Gemini text generation |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini text generation model |
| `UPLOAD_DIR` | `uploads` | Local video and subtitle storage directory |
| `MAX_UPLOAD_MB` | `100` | Maximum uploaded file size |
| `MAX_RENDER_DURATION_SECONDS` | `90` | Maximum video duration accepted for a synchronous render (1–600) |
| `FFMPEG_PATH` | `ffmpeg` | FFmpeg executable or absolute path |
| `FFPROBE_PATH` | `ffprobe` | FFprobe executable or absolute path |
| `FFMPEG_FONT_FILE` | unset | Optional path to a Devanagari-capable `.ttf`, `.otf`, or `.ttc` font |
| `FFMPEG_FONT_NAME` | `Noto Sans Devanagari` | Font family name used by the subtitle renderer |
| `META_APP_ID` | unset | Optional Meta app configuration indicator |
| `META_REDIRECT_URI` | unset | Optional Meta OAuth redirect URI indicator |

### Client (`client/.env`)

Set `VITE_API_BASE_URL` to the deployed API URL when the API is hosted separately or when packaging Android. Leave it unset for local web development (Vite proxies `/api` to port 4000).

## Cloud deployment notes

Deploy `client` as a static Vite site and `server` as a Node.js service. Set `VITE_API_BASE_URL`, `CLIENT_ORIGIN`, and secrets in the respective hosting provider's environment settings. The default upload directory is ephemeral local storage: set `UPLOAD_DIR` to a persistent mounted volume or replace the upload storage adapter with S3-compatible object storage before production. Calendar items currently live only in browser local storage and are not shared across users/devices. Add authenticated accounts, a shared database, durable object storage, backups, and operational monitoring before treating this as production software.

Text generation uses the selected OpenAI or Gemini service when configured and may incur API charges. Transcription sends the uploaded media to OpenAI when a key is configured and may incur API charges. Uploads are capped by `MAX_UPLOAD_MB`; transcription accepts MP3, MP4, MPEG, M4A, WAV, and WebM files up to 25 MB. Larger videos should be compressed or processed through a cloud media pipeline.
