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

Set `OPENAI_API_KEY`, `GEMINI_API_KEY`, or both in `server/.env` and restart the API to enable live voice-over scripts. AI Studio's Auto mode tries OpenAI first when configured, then Gemini if available, and falls back to the device's script generator when live generation is unavailable. A specific configured provider or Offline mode can also be selected. Keep keys in the server environment. OpenAI transcription requires `OPENAI_API_KEY`.

## Included workflows

The private [Career workspace](docs/career-system.md) is available at `/career`.
It includes QA job discovery, resume matching, application review, a recruiting inbox and Excel reports.

- Separate profile workspaces for Satara Bloggers and Puneri Khaugalli.
- Dark charcoal, Sahyadri-green, saffron-accented, responsive Marathi-first workspace.
- Installable PWA with an offline app shell, voice-over script generation, and browser-local drafts.
- Capacitor Android project and Windows debug-APK build command.
- Voice-over scripts for any Reel topic, with automatic hook and tone, editable narration, optional WAV generation, and handoff to Reel Builder or the recording workspace. Verified details such as locations, prices, or firsthand notes are optional. Closing the workspace clears the temporary script. Save it to the calendar to keep it.
- Video upload to the API's local uploads directory, file size/type/date/duration/resolution display, and optional OpenAI transcription with SRT output.
- Synchronous FFmpeg MP4 rendering to a 720×1280 (9:16) Reel, with a title overlay for the first four seconds and optional timed SRT subtitles burned in. The source upload remains unchanged.
- Voice-over studio: read the generated narration aloud into the browser microphone, or upload a pre-recorded audio file. The MP4 renderer can mix narration over the source audio or replace it.
- Thumbnail designer with Satara/Pune branding, three color templates, a video frame or uploaded image background, and 1080×1350 PNG export.
- Local video preview and transcript-to-script handoff; SRT captions can be edited before rendering.
- Draft, planned, scheduled, and published calendar statuses persisted in that browser's local storage.

### Research and Reel Builder

- Open **Make Reel** at `/make-reel` for a standalone, installable editor that shares the workspace's Reel projects. **New project** and **Open project** save the current work before switching. Use **Save project** to name the current project or update its saved copy.
- **Video Auto Edit** takes a script and local clips or selects matching Reels from the workspace's connected Instagram account using their captions. It builds an editable portrait timeline with narration, subtitles and a PNG cover. An enrolled ElevenLabs voice can be reused across new projects in the same workspace.
- **Google Cloud आणि Instagram Tools** exposes the Gemini footage and Vertex AI tools when the server integrations are configured. Google Antigravity loads the project setup from `GEMINI.md` when the repository is opened in its development workspace.

- Use `Ctrl+K` or `⌘K` to find modules, saved drafts across workspaces, and offline shooting guides. The research module searches Marathi or English Wikipedia for references and links to Wikimedia Commons media. Confirm facts and media licenses before publishing.
- In AI Studio, enter a subject and set the Reel duration. **Script पर्याय** lets you override the automatic hook, tone, or provider. For the installed PWA, let the first online setup finish so the speech engine is available for offline WAV generation.
- The **Reel Builder** turns a script into editable scenes with offline illustrations. Add photos or clips, reorder or split scenes, and play or seek using the media, caption, audio, and logo lanes. Apply script changes while preserving media and timing. Adjust each scene's crop, exposure, effect, and caption timing. Preview the same subtitle motion, color, and logo layers that are used for 9:16 export. Download an SRT for editable subtitle text and timecodes.
- The production PWA caches the editor and 21 Devanagari fonts distributed via Fontsource under the SIL Open Font License. Search bundled and imported project fonts. Multiple licensed Unicode font files can be imported at once. Browsers that support Local Font Access can also import installed fonts with permission. Projects and media are saved in workspace-specific IndexedDB storage.
- Offline synthetic speech uses [eSpeak NG](https://github.com/espeak-ng/espeak-ng) through the [espeak-ng.js distribution](https://github.com/ianmarmour/espeak-ng.js), licensed GPL-3.0-or-later. Mix narration, background music, uploaded tracks, and offline sound effects. Browser codec support determines original clip audio decoding and MP4 or WebM output.
- Expand a scene's **Visuals** to generate a Gemini image or batch-fill scenes without uploaded media. Pinterest search opens browser references. Approved Pinterest API access adds in-editor reference previews.
- Script planning fits motion scenes and shorter subtitle clips to the selected reel length. Select a subtitle clip on the zoomable timeline to seek to its start and change timing, placement, colors, fonts, or motion. SRT imports are clipped to the timeline and can be edited before exporting. Uploaded video and its subtitles can also be opened in the timeline editor from the Video module.
- Imported fonts are available across CreatorMitra in the same browser. Select the writing font in the sidebar and choose separate fonts for Logo Studio, Thumbnail, and each Reel subtitle clip. Drag the logo or its resize handle in the preview, or use the position and size controls. Use the arrow keys while a preview logo handle is focused for small adjustments.

### Marathi Logo Studio

- Create an offline logo from a Marathi name and tagline. The catalog combines 20 original stickers, 15 palettes, 10 frames, and five layouts for 15,000 editable combinations. Browse six at a time or jump to a style number. Edit colors, change the font, use bold, or upload a sticker image.
- Import multiple licensed font files at once. Enter Marathi Unicode text in Logo Studio and export a 2048 × 2048 PNG with optional transparency, or send it to Reel Builder as the current workspace's overlay.
- Search Pinterest for inspiration, then save Pin links with the logo draft. In-app previews use the same optional approved Pinterest API integration as Reel Builder. Upload the images you have permission to use as custom stickers.

### Marathi Auto Subtitles and Typography

- In Reel Builder, open **Marathi AI Auto Subtitle & Caption Studio**, add a video of up to 90 seconds, and choose sentence clips, word clips, or timed karaoke. The API uses FFprobe to inspect the audio track and FFmpeg to extract mono audio. Add `SARVAM_API_KEY` for Saaras v4 code-mixed Marathi–English recognition or use `OPENAI_API_KEY` for the existing Whisper integration. When both are configured, the default is Sarvam. Word clips and word-accurate highlighting require provider word timestamps. The generated text, timings, and word timings are editable in the subtitle track.
- Open **Marathi Text & Typography Studio** for 22 presets, mixed Latin and Devanagari typography, custom presets, favourite fonts, and animated title scenes. Apply a preset to one clip or the whole project. The browser uses native text shaping and the same Canvas renderer for both preview and video export. SRT and VTT preserve text and timing. ASS carries static placement, font, outline, and colors. The exported video retains the complete rendered styling and animation.
- Preview frame stepping uses the editor's 30 fps timebase. Export at native 720p or 1080p. The 2160 × 3840 option uses the same 1080p composition and upscales it using FFmpeg. **FFmpeg ने MP4 final करा** sends the rendered clip to the local API for H.264/AAC finalization with libx264. Project snapshots and preset preferences are stored in this browser. The storyboard and Marathi teleprompter use the active project's script.
- Set `FFMPEG_PATH` and `FFPROBE_PATH` to the binaries on the API host. The default looks for the executables in `server/.tools/ffmpeg` and then on the system `PATH`.

### Browser tests

Run from `client` after installing the client and server dependencies.

```powershell
npx playwright install chromium
npm run test:e2e
```

Use `$env:PLAYWRIGHT_CHANNEL = 'msedge'` to test in an installed Microsoft Edge. The suite exercises desktop and mobile layouts, local drafts, global search, content generation, and portrait video and SRT downloads.

Run `npm test` from `server` for the provider-contract tests. They use fixture responses and check authorization, workspace isolation, persisted publishing jobs, and recovery after an interrupted publish response.

## Optional API integrations

Start with `server/.env.example`. Set a unique `CREATOR_ADVANCED_TOKEN` of at least 32 characters to use the protected integration APIs. The Reel Builder Visuals panel also accepts this access code for scene images and Pinterest references.

In Reel Builder, **आवाज आणि export** can record, upload, duplicate, or remove a voice-over. The microphone recorder previews each take before applying it. Noise reduction, voice tone, and level compression run in the browser and apply to timeline playback and export. Enable Voice filters on an uploaded track to apply the same settings to it.

For online voice cloning, set `ELEVENLABS_API_KEY` and `CREATOR_ADVANCED_TOKEN` in `server/.env`, then restart the API. In **Voice clone · ElevenLabs**, enter the server access code and submit a recording you have permission to use. The sample is sent to ElevenLabs only when you select **Voice clone तयार करा**. The project retains a reference to the clone. Use **Online voice clone काढा** to remove the clone from ElevenLabs. Use **Voice-over काढा** to remove the generated audio from the Reel.

| Feature | Server setup |
| --- | --- |
| AI Footage | Set `GEMINI_API_KEY` for a project with access to Gemini Omni. The default `GEMINI_FOOTAGE_MODEL` is `gemini-omni-1.2-flash`. |
| AI scene images | Set `GEMINI_API_KEY` with image generation access. The default `GEMINI_IMAGE_MODEL` is `gemini-nano-banana-2.1`. Enter the integration access code in the Reel Builder Visuals panel. |
| Pinterest references | Set `PINTEREST_ACCESS_TOKEN` for approved partner pin search and `PINTEREST_SEARCH_COUNTRY` to a country supported for that account. The existing access code enables in-app previews. Browser search works without this configuration. |
| Supervised fine-tuning | Set `VERTEX_PROJECT`, `VERTEX_REGION`, `VERTEX_TUNING_BUCKET`, and a supported `VERTEX_TUNING_MODEL`. Enable Vertex AI and Cloud Storage and configure Application Default Credentials for the server account. It needs access to create tuning jobs, invoke endpoints, and create dataset objects. The tuning service agent needs access to read that dataset bucket. |
| Meta Hashtag Search and Insights | Set `INSTAGRAM_SATARA_ID` or `INSTAGRAM_PUNERI_ID` to the Instagram professional account linked to its Facebook Page. Add that workspace's `_USER_TOKEN` with the required Facebook Login permissions. Hashtag Search requires Instagram Public Content Access and `instagram_basic`. Insights also requires `instagram_manage_insights` and `pages_read_engagement`. |
| Meta publishing | Add the workspace's `_PAGE_TOKEN` with access to publish for the linked professional account. Enable `instagram_basic`, `instagram_content_publish`, and `pages_read_engagement` as required by Meta. |

Use the provider guides for [Gemini Omni](https://aistudio.google.com/docs/omni), [Google Cloud fine-tuning](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/tuning/supervised-tuning/use), [Application Default Credentials](https://cloud.google.com/docs/authentication/provide-credentials-adc), [Meta Hashtag Search](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search), [Meta Insights](https://developers.facebook.com/documentation/instagram-platform/insights), and [Meta Content Publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing).

See the provider requirements for [Gemini image generation](https://aistudio.google.com/docs/image-generation) and [Pinterest partner pin search](https://developers.pinterest.com/docs/api/v5/search_partner_pins/).

The server stores jobs and generated clips under `UPLOAD_DIR/advanced`. Use persistent storage and run one publishing worker for that directory. At a scheduled time, the worker starts Meta upload and processing. When Meta reports the container ready, the worker publishes it. A server restart preserves scheduled work. An interrupted publish is reconciled using the existing Meta container before further action. Keep the server running for scheduled publishing.

## Video upload module

The separate Video upload module renders on the API host with FFmpeg and FFprobe, including `drawtext`, `subtitles`/libass, and `libx264`. Each render is synchronous, limited to 90 seconds by default (configurable up to 600 seconds), and has an eight-minute timeout. Rendering crops the source to portrait 9:16, overlays the title for four seconds, burns valid SRT subtitles when supplied, and optionally mixes or replaces the source audio with recorded or uploaded narration. The browser can inspect video metadata and compose thumbnails from an image or a video frame. The Video module uses OpenAI for optional speech-to-text.

### Configure FFmpeg for rendering

Install an FFmpeg build that includes FFprobe, the `drawtext` and `subtitles` filters, and the `libx264` encoder on the API host. Make both `ffmpeg` and `ffprobe` available on `PATH`, or set their executable paths in `server/.env`. To render Marathi titles reliably, set `FFMPEG_FONT_FILE` to a Devanagari-capable `.ttf`, `.otf`, or `.ttc` font file and set `FFMPEG_FONT_NAME` to that font's family name (default `Noto Sans Devanagari`). Restart the API after configuration. The `/api/health` response reports the render duration limit.

The client uploads the video first, then calls `POST /api/videos/:id/render` with JSON `{ "title": "...", "subtitles": "<SRT text>", "voiceOverId": "<uploaded-audio-id>", "voiceOverMode": "mix" }`. Title, subtitles, and voice-over are optional; title is limited to 70 characters, SRT to 50,000 characters, and voice-over uploads to 25 MB. `voiceOverMode` can be `mix` (default; original audio is reduced) or `replace` (narration only). The endpoint returns `video/mp4` or an explicit configuration/validation error. `POST /api/audio` accepts an audio file as multipart field `audio`. Uploaded source and narration media remain in `UPLOAD_DIR`, so use persistent object storage and a retention policy before production.

Thumbnail export is client-side: choose `Thumbnail`, upload an image or first upload a video in `व्हिडिओ`, then enter a title and export the generated 1080×1350 PNG. Voice-over recording needs a microphone permission and a secure context (HTTPS or localhost). Paste the script's narration into `Voice-over`, read it into the microphone, or upload a previously recorded narration. That audio is uploaded to the API for rendering; it is not used to train or clone a voice.

## Install the web app

Deploy the client to an HTTPS origin and open it in a supported mobile browser. Choose **Install app** or **Add to Home Screen** from the browser. After the first online setup, the app shell, local scripts, WAV generation, and saved drafts work offline. Live AI, API-backed transcription, and video upload need a connection to the server. Calendar data remains in that browser's local storage.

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
