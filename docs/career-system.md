# Career workspace

## System architecture and inspection

CreatorMitra already uses React 18, TypeScript and Vite for its web and PWA client, with Capacitor packaging for Android. Its Express API handles creator media workflows and serves provider-backed features. This implementation adds an isolated frontend route at `/career` and an Express API at `/api/career`.

```mermaid
flowchart LR
    UI["React Career workspace"] --> API["Authenticated Express routes"]
    API --> DB["SQLite candidate, vacancy and application history"]
    API --> Files["Private resume and report files"]
    API --> ATS["Greenhouse and Lever public job boards"]
    API --> AI["Optional recruitment post extraction"]
    API --> Mail["Authorized Gmail API"]
    API --> Browser["Allowlisted Playwright application forms"]
    Scheduler["Server scheduler in IST"] --> DB
    Scheduler --> ATS
    Scheduler --> Mail
    Scheduler --> Files
```

## Existing modules and integrations

| Area | Existing implementation | Career integration |
| --- | --- | --- |
| Frontend | CreatorMitra dashboard, media tools, reel editor, logos and Marathi typography | Standalone, responsive career workspace linked from the CreatorMitra navigation |
| Backend | Express, media routes, FFmpeg and Advanced Studio APIs | Dedicated career router with candidate, import, verification, application, mail and report endpoints |
| Storage | Uploaded media and Advanced Studio file-backed data | Separate SQLite database and file directory under the configured upload path |
| Authentication | Advanced Studio bearer secret and provider-specific OAuth | Separate career bearer secret and Gmail OAuth token storage |
| Providers | Existing OpenAI, Gemini, Google Cloud and Instagram/Meta settings | Optional OpenAI extraction plus independently authorized Gmail and ATS adapters |
| Automation | Advanced Studio tick for publishing jobs | Opt-in career scheduler with separate daily and hourly records |

Environment variable names were inspected without reading their values into the report. The inspected application had no recruitment module, career database or employer portal adapters.

## Feature coverage and gaps

| Capability | Implementation |
| --- | --- |
| Candidate profile | Parse PDF, DOCX and DOC. Review extracted fields and edit the profile. Matching rescored on profile change. Scanned resumes require OCR before upload. |
| Authorized discovery | Greenhouse and Lever public boards configured by identifier. Target Pune/PCMC, Mumbai/Navi Mumbai and Bengaluru QA roles. LinkedIn links and recruiter posts can be pasted, and LinkedIn recruiting alerts can be imported from Gmail. |
| Post analysis and QR | Rule-based text extraction, optional OpenAI extraction of text and images, local PNG/JPEG/PDF QR decoding, HTTPS and hostname checks, suspicious URL screening. The scanner makes no network request. It flags redirect patterns. Browser previews enforce the configured origin. |
| Vacancy verification | Preserve original evidence, track active, closed, suspicious and unverified states, screen elapsed deadlines, review manual verification, retain history. ATS active verification comes from the configured official board feed. |
| Application preparation | Candidate fields, resume metadata and a job-specific cover draft. Browser submission requires an active vacancy, one supported form, an expiring preview and specific approval. A known portal confirmation is required to record success. Unsupported forms can be opened manually and tracked with evidence. |
| Contacts and outreach | Extract published contact candidates from posts, verify against vacancy or company evidence, show the exact recipient, body and attachment, then send with a distinct approval. Status can be reconciled against Gmail Sent. |
| Gmail and follow-ups | OAuth scopes for reading recruitment correspondence and sending approved messages. Inbox classification, established-thread matching, Gmail receipt, and follow-up drafts due after three and five additional weekdays. Replies, rejection, confirmed interview or closure stop the follow-up schedule. |
| Reports and notices | Daily and master XLSX exports with eleven worksheets, filters and frozen headers. In-app recruitment notices, interview schedule and QA practice. |
| Remaining integration work | Direct LinkedIn API discovery, named job-portal browser adapters, editable job-specific resume files, external ChatGPT/email notifications and full automated interview research require further implementation or authorization. Live Gmail and employer confirmation require testing with approved accounts and adapters. |

Microsoft documents LinkedIn's Job Posting API as a partner program. This implementation uses manual job-link import and authorized Gmail notifications. [LinkedIn Job Posting API overview](https://learn.microsoft.com/en-us/linkedin/talent/job-postings/api/overview)

Discovery uses the documented public listing endpoints for configured company boards. [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html#list-jobs) · [Lever Postings API](https://github.com/Lever/postings-api#get-a-list-of-job-postings)

## Database design

```mermaid
erDiagram
  candidate_profiles ||--o{ resumes : owns
  candidate_profiles ||--o{ candidate_skills : includes
  companies ||--o{ job_requirements : offers
  companies ||--o{ recruiters : employs
  recruitment_posts ||--o{ job_requirements : documents
  job_requirements ||--o{ hr_contacts : lists
  job_requirements ||--o| applications : tracks
  applications ||--o{ application_documents : uses
  resumes ||--o{ application_documents : attaches
  applications ||--o{ application_events : records
  applications ||--o{ email_messages : matches
  applications ||--o{ email_followups : schedules
  applications ||--o{ interview_records : confirms
  applications ||--o{ notifications : raises
```

Standalone tables `connected_accounts`, `job_sources`, `qr_scans` and `automation_logs` track OAuth, approved sources, QR evidence and maintenance. SQLite enforces relationships and uniqueness for resume content, vacancy identity/URL, one application per job, external mail IDs, one follow-up per step, and one run per task/window. Status events record evidence independently of the latest application state. Gmail refresh tokens are encrypted with AES-256-GCM. Resumes, correspondence, the SQLite database and reports are local private data and should only be backed up to private storage.

## Development roadmap

| Milestone | Delivered |
| --- | --- |
| 1. Inspection, architecture and database | Existing module analysis, schema and private route boundaries |
| 2. Resume and discovery | Three formats, candidate editing, scoring and Greenhouse/Lever adapters |
| 3. LinkedIn and Gmail | Manual LinkedIn import, Gmail job-alert ingestion and single-mailbox OAuth |
| 4. Post analysis and QR | Local extraction, optional image extraction and destination review |
| 5. Browser application assistant | Opt-in per-origin form adapter, preview, approval and confirmation |
| 6. Email and follow-ups | Verified-recipient drafting, Gmail receipts, duplicate prevention and follow-up tracker |
| 7. Dashboard and Excel | Seventeen views, location and status charts, two eleven-sheet XLSX exports |
| 8. Scheduling, alerts and tests | Server scheduler in IST, local notices and mocked HTTP and ATS tests |

## Local setup

1. Use Node 24 LTS and run `npm install` in `server` and `client`.
2. In the server's private `.env`, set `CAREER_TOKEN` to a random value of at least 32 characters. Generate one with `node --input-type=module -e "import {randomBytes} from 'node:crypto'; console.log(randomBytes(32).toString('hex'))"`.
3. Run `npm run dev` in both projects. Open [Career workspace](http://localhost:5173/career), enter the access code and import the master resume. Confirm the parsed dates, candidate email and fields before preparing an application.
4. In Settings, add public Greenhouse/Lever board identifiers and run discovery. Use the original listing to verify any manually imported vacancy.
5. For Gmail, enable the Gmail API in your Google Cloud project, register the server callback URL on the Web OAuth client, set the `CAREER_GOOGLE_*` variables and start consent from Settings. Set `CAREER_GMAIL_ADDRESS` to the exact account you intend to authorize. Gmail tokens are separate from any Gmail connection in chat. See the [OAuth web server guide](https://developers.google.com/workspace/gmail/api/auth/web-server) and [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes).
6. For browser use, install Chromium from `server` with `npx playwright install chromium` and configure `CAREER_BROWSER_RULES` for a company form you are authorized to automate. Each object uses exact `host`, stable `submit` and `confirmation` CSS selectors, and optionally `reference`. Review the selectors against the actual form before enabling that adapter.
7. Enable `CAREER_SCHEDULER=true` to run discovery from 01:00 IST, Gmail sync once per hour when connected, and generation of both workbooks from 08:00 IST. The server must be running. Scheduled tasks do not send mail, visit application forms, or upload resumes to employers.

If a send or submission is unconfirmed, check the mailbox or employer portal and use the status timeline to record observed evidence. The workspace requires a new explicit approval before sending any draft. Authentication and context challenges require completing that step on the original service.

## Verification

Run `npm run build` in each project and `npm test` in `server`. The test suite uses synthetic candidate data, a mock public board, in-memory or temporary SQLite, and loopback HTTP. It checks document parsing logic, matching weights, URL handling, deduplication, application states, reports and approval failures without sending recruitment emails or submitting applications.
