import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import "./careerWorkspace.css";

const navigation = [
  ["Overview", "Dashboard", "LinkedIn Integration", "Recruitment Posts", "Job Discovery"],
  ["Applications", "QR Scanner", "Resume Management", "AI Job Analyzer", "Application Automation", "HR Email Finder"],
  ["Outreach", "Gmail Inbox", "Cold Email Manager", "Follow-up Tracker"],
  ["Tracking", "Active Requirements", "Shortlisted Jobs", "Interview Calendar", "Reports", "Settings"],
];
const states = ["New Requirement", "Analyzed", "Shortlisted by AI", "Pending User Approval", "Application Submitted", "Email Sent", "HR Replied", "Resume Shortlisted", "Assessment Received", "Interview Scheduled", "Interview Completed", "Selected", "Rejected", "Job Closed"];
const profileLists = ["education", "employment", "internship", "skills", "projects", "certifications"] as const;
type Profile = Record<typeof profileLists[number], string[]> & { name: string; email: string; phone: string; location: string; years: number | null };
type Post = { company: string; title: string; city: string; experience: string; salary: string; description: string; skills: string[]; sourceUrl: string; applyUrl: string; companySite: string; email: string; contact: string; posted: string; deadline: string; eligibility: string; source: string; qr: boolean };
type Job = Post & { id: string; score: number | null; band: string | null; state: string; newest: boolean; created: string; applicationStatus: string | null };
type Mail = { id: string; application_id: string | null; email: string; subject: string; body: string; status: string; direction: string; filename: string | null };
type Workspace = {
  profile: Profile | null; resume: string | null; jobs: Job[]; mail: Mail[];
  contacts: { job_id: string; email: string; evidence: string; approved: number }[];
  applications: { id: string; job_id: string; status: string; submitted: number; shortlisted: number }[];
  followups: { id: string; application_id: string; due: string; step: number; status: string }[];
  interviews: { id: string; application_id: string; time: string | null; details: string }[];
  notifications: { id: string; application_id: string | null; priority: string; detail: string; created: string }[];
  sources: { id: string; kind: string; identifier: string; company: string }[];
  logs: { task: string; day: string; status: string; detail: string }[];
  gmail: { email: string } | null; googleConfigured: boolean; aiConfigured: boolean; browserHosts: string[]; scheduler: boolean;
};
type Prepared = { subject: string; body: string; fields: Record<string, string>; filename: string | null };
type Preview = { id: string; url: string; values: Record<string, string>; filled: string[]; resume: string; cover: string; expires: number };
type QR = { url?: string; hostname?: string; sameCompany?: boolean; knownAts?: boolean; suspicious: boolean; needsReview: boolean };
const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const asText = (fd: FormData, key: string) => String(fd.get(key) ?? "");
const link = (raw: string) => { try { const parsed = new URL(raw); return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : ""; } catch { return ""; } };
function External({ to, children }: { to: string; children: ReactNode }) {
  const href = link(to);
  return href ? <a href={href} target="_blank" rel="noopener noreferrer">{children} ↗</a> : null;
}
function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="cw-card"><h2>{title}</h2>{children}</section>;
}
function Field({ name, label, value, type = "text", required }: { name: string; label: string; value?: string | number | null; type?: string; required?: boolean }) {
  return <label>{label}<input name={name} type={type} defaultValue={value ?? ""} required={required} step={type === "number" ? "0.1" : undefined} /></label>;
}

export default function CareerWorkspace() {
  const [token, setToken] = useState(() => sessionStorage.getItem("career-token") ?? "");
  const [data, setData] = useState<Workspace | null>(null);
  const [section, setSection] = useState("Dashboard");
  const [jobId, setJobId] = useState("");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [company, setCompany] = useState("");
  const [verification, setVerification] = useState("");
  const [sort, setSort] = useState("match");
  const [draftPost, setDraftPost] = useState<Partial<Post>>({});
  const [analysis, setAnalysis] = useState("");
  const [scans, setScans] = useState<QR[] | null>(null);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mailId, setMailId] = useState("");
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function response(path: string, body?: Record<string, unknown> | FormData, method = body ? "POST" : "GET", key = token) {
    const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
    if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
    const result = await fetch(`${apiBase}/api/career${path}`, { method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
    if (!result.ok) throw new Error((await result.json().catch(() => null))?.error ?? `Career service returned ${result.status}.`);
    return result;
  }
  async function request<T>(path: string, body?: Record<string, unknown> | FormData, method?: string) {
    return (await (await response(path, body, method)).json()) as T;
  }
  async function refresh() { setData(await request<Workspace>("/workspace")); }
  async function perform(action: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await action(); } catch (reason) { setError(reason instanceof Error ? reason.message : "The operation failed."); }
    finally { setBusy(false); }
  }
  function form(action: (fd: FormData) => Promise<void>) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      void perform(() => action(values));
    };
  }
  useEffect(() => {
    document.title = "Career Workspace · CreatorMitra";
    if (!token) return;
    const controller = new AbortController();
    void fetch(`${apiBase}/api/career/workspace`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async result => { const payload = await result.json(); if (!result.ok) throw new Error(payload.error); setData(payload); })
      .catch(reason => { if (!controller.signal.aborted) setError(String(reason.message)); });
    return () => controller.abort();
  }, [token]);

  if (!data) return <main className="cw cw-gate"><Card title="Career workspace">
    <p>Sign in to manage your QA job search and applications.</p>
    {error && <p role="alert" className="cw-error">{error}</p>}
    <form onSubmit={form(async fd => {
      const key = asText(fd, "access");
      const workspace = (await (await response("/workspace", undefined, "GET", key)).json()) as Workspace;
      sessionStorage.setItem("career-token", key);
      setToken(key);
      setData(workspace);
    })}>
      <Field name="access" label="Workspace access code" type="password" required />
      <button disabled={busy}>Open workspace</button>
    </form><a href="/">Return to CreatorMitra</a>
  </Card></main>;

  const workspace = data;
  const job = data.jobs.find(item => item.id === jobId);
  const scopedPath = (route: string) => `/jobs/${jobId}/${route}`;
  const applicationJob = (id: string) => data.jobs.find(item => data.applications.some(app => app.id === id && app.job_id === item.id));
  const chooseJob = (id: string) => { setJobId(id); setPrepared(null); setPreview(null); setStep(0); };
  const go = (next: string) => { setSection(next); setError(""); setMessage(""); };
  const openJob = (id: string, next = "Application Automation") => { chooseJob(id); go(next); };
  const jobPicker = <label>Vacancy<select value={jobId} onChange={event => chooseJob(event.target.value)}><option value="">Choose vacancy</option>{data.jobs.map(item => <option key={item.id} value={item.id}>{item.title} · {item.company}</option>)}</select></label>;
  const runDiscovery = () => void perform(async () => {
    const result = await request<{imported: number; sources: number; failures: string[]}>("/discovery/run", {});
    await refresh();
    setMessage(result.sources ? `${result.imported} new vacancies from ${result.sources} configured boards.` : "Add a Greenhouse or Lever board to run discovery.");
    if (result.failures.length) setError(result.failures.join("\n"));
  });
  const syncInbox = () => void perform(async () => {
    const result = await request<{ newMessages: number }>("/gmail/sync", {});
    await refresh();
    setMessage(`${result.newMessages} new messages imported.`);
  });
  const jobRows = (rows: Job[]) => rows.length ? <div className="cw-scroll"><table><thead><tr><th>Vacancy</th><th>Location</th><th>Match</th><th>Verification</th><th>Application</th></tr></thead>
    <tbody>{rows.map(item => <tr key={item.id}><td><button className="cw-link" onClick={() => openJob(item.id)}>{item.title}</button><small>{item.company}</small></td><td>{item.city || "Unlisted"}</td><td>{item.score === null ? "—" : `${item.score}%`}</td><td><span className={`cw-tag ${item.state === "Active" ? "cw-green" : ""}`}>{item.state}</span></td><td>{item.applicationStatus ?? "New Requirement"}</td></tr>)}</tbody>
  </table></div> : <p className="cw-muted">No vacancies match this view.</p>;
  const shortlist = data.jobs.filter(item => item.state === "Active" && (item.band === "High" || ["Shortlisted by AI", "Resume Shortlisted"].includes(item.applicationStatus ?? "")));
  const filtered = data.jobs.filter(item => `${item.title} ${item.company} ${item.description}`.toLowerCase().includes(query.trim().toLowerCase()) && (!city || item.city === city) && (!company || item.company === company) && (!verification || (verification === "Today" ? item.newest : item.state === verification)));
  if (sort === "company") filtered.sort((first, second) => first.company.localeCompare(second.company));
  if (sort === "newest") filtered.sort((first, second) => second.created.localeCompare(first.created));
  const mail = data.mail.find(item => item.id === mailId);
  const active = data.jobs.filter(item => item.state === "Active");
  const getReport = (day: string) => void perform(async () => {
    const result = await response(`/reports/${day}`);
    const url = URL.createObjectURL(await result.blob());
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = /filename="([^"]+)"/.exec(result.headers.get("Content-Disposition") ?? "")?.[1]
      ?? (day === "master" ? "Akshay_Master_Career_Tracker.xlsx" : `Akshay_Daily_Job_Report_${day.split("-").reverse().join("_")}.xlsx`);
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  function content() {
    switch (section) {
      case "Dashboard": {
        const metrics: [string, number][] = [
          ["Total jobs found", workspace.jobs.length], ["New jobs today", workspace.jobs.filter(item => item.newest).length], ["High match jobs", workspace.jobs.filter(item => item.band === "High").length],
          ["Applications submitted", workspace.applications.filter(item => item.submitted).length],
          ["Emails sent", data!.mail.filter(item => item.status === "Sent").length], ["HR replies", data!.mail.filter(item => item.direction === "in" && item.application_id).length],
          ["Recruiter shortlists", workspace.applications.filter(item => item.shortlisted).length], ["Interviews scheduled", data!.interviews.length],
        ];
        return <><div className="cw-metrics">{metrics.map(([name, count]) => <div key={name}><strong>{count}</strong><span>{name}</span></div>)}</div>
          <div className="cw-grid"><Card title="Verified vacancies by location">{[...new Set(active.map(item => item.city || "Unlisted"))].map(location => {
            const count = active.filter(item => (item.city || "Unlisted") === location).length;
            return <div className="cw-bar" key={location}><span>{location}</span><progress value={count} max={active.length} /><strong>{count}</strong></div>;
          })}{!active.length && <p className="cw-muted">Verified roles will appear here.</p>}</Card>
          <Card title="Application status">{states.map(state => {
            const count = workspace.applications.filter(item => item.status === state).length;
            return count ? <div className="cw-bar" key={state}><span>{state}</span><progress value={count} max={workspace.applications.length} /><strong>{count}</strong></div> : null;
          })}{!workspace.applications.length && <p className="cw-muted">Application progress will appear here.</p>}</Card></div>
          <Card title="Recruitment alerts">{workspace.notifications.length ? workspace.notifications.slice(0, 5).map(item => {
            const related = item.application_id ? applicationJob(item.application_id) : null;
            return <div key={item.id} className="cw-alert">{related && <button className="cw-link" onClick={() => openJob(related.id)}>{related.company} · {related.title}</button>}<p><strong>{item.priority}</strong> · {item.detail}</p></div>;
          }) : <p className="cw-muted">Shortlists, assessments and interview alerts appear here.</p>}</Card>
          <Card title="Recent requirements">{jobRows(data!.jobs.slice(0, 8))}</Card></>;
      }
      case "LinkedIn Integration": return <><Card title="Import a LinkedIn post">
        <p>Paste a job post or public link, or review LinkedIn notifications from your connected Gmail account.</p>
        <button onClick={() => { setDraftPost({ source: "LinkedIn manual import" }); go("Recruitment Posts"); }}>Import a post</button>
      </Card><Card title="LinkedIn notifications">
        <button disabled={!workspace.gmail || busy} onClick={syncInbox}>Sync Gmail</button>
        {workspace.mail.filter(item => item.status === "LinkedIn notification").map(item => <p key={item.id}>{item.subject} <button disabled={busy} onClick={() => void perform(async () => {
          const result = await request<{post: Post}>(`/gmail/notifications/${item.id}/import`, {});
          setDraftPost(result.post); go("Recruitment Posts");
        })}>Review post</button></p>)}
      </Card></>;
      case "Recruitment Posts": return <><Card title="Extract details from a recruitment post"><form onSubmit={form(async fd => {
        const result = await request<{post: Post; engine: string}>("/analyze", fd);
        setDraftPost({ ...result.post, source: draftPost.source || result.post.source });
        setAnalysis(result.engine);
      })}><label>Post text<textarea name="text" defaultValue={draftPost.description} rows={5} /></label><label>Poster or document<input type="file" name="file" accept=".png,.jpg,.jpeg,.pdf,.doc,.docx" /></label><button disabled={busy}>Analyze post</button></form>
      {analysis && <p>{analysis}</p>}</Card><Card title="Save a requirement">
        <form key={JSON.stringify(draftPost)} onSubmit={form(async fd => {
          const result = await request<{id: string; duplicate: boolean}>("/jobs", { ...Object.fromEntries(fd), qr: fd.has("qr"), skills: asText(fd, "skills").split(",").map(item => item.trim()).filter(Boolean) });
          await refresh(); setMessage(result.duplicate ? "This vacancy is already in the workspace." : "New requirement saved for verification.");
        })}><div className="cw-fields">{(["company", "title", "city", "experience", "salary", "source", "sourceUrl", "applyUrl", "companySite", "email", "contact", "eligibility", "posted", "deadline"] as const).map(field => <Field name={field} key={field} label={field.replace(/([A-Z])/g, " $1")} value={draftPost[field]} type={field === "posted" || field === "deadline" ? "date" : "text"} required={field === "company" || field === "title"} />)}
          <Field name="skills" label="Skills, comma separated" value={draftPost.skills?.join(", ")} /></div><label>Description<textarea name="description" rows={4} defaultValue={draftPost.description} /></label><label className="cw-check"><input name="qr" type="checkbox" defaultChecked={draftPost.qr} /> Poster contains a QR code</label><button disabled={busy}>Save requirement</button>
        </form></Card></>;
      case "Job Discovery": return <><Card title="Discover QA vacancies">
        <p>Search configured public boards for early-career QA roles in Pune, Mumbai and Bengaluru.</p>
        <button disabled={busy} onClick={runDiscovery}>Run discovery</button> <button className="cw-link" onClick={() => go("Settings")}>Manage source boards</button>
      </Card><Card title="Discovered vacancies">{jobRows(workspace.jobs.filter(item => ["Greenhouse", "Lever"].includes(item.source)))}</Card></>;
      case "QR Scanner": return <Card title="Check a poster destination"><form onSubmit={form(async fd => {
        const result = await request<{results: QR[]}>("/qr", fd);
        setScans(result.results);
      })}><label>Poster image or PDF<input type="file" name="file" accept=".png,.jpeg,.jpg,.pdf" required /></label><Field name="companySite" label="Official company URL" type="url" /><button disabled={busy}>Scan QR code</button></form>
      {scans?.map((scan, index) => <div className="cw-result" key={index}><strong>{scan.suspicious ? "Suspicious destination" : scan.sameCompany ? "Matches the supplied company domain" : "Review destination"}</strong><p>{scan.url ?? "Invalid or unsafe URL"}</p>{!scan.needsReview && scan.url && <External to={scan.url}>Open destination</External>}{!scan.suspicious && scan.url && <button onClick={() => {
        setDraftPost({ applyUrl: scan.url, source: "QR poster", qr: true }); go("Recruitment Posts");
      }}>Review as recruitment post</button>}</div>)}
      {scans?.length === 0 && <p>No QR code was found.</p>}</Card>;
      case "Resume Management": return <><Card title="Master resume"><p>{workspace.resume || "Upload your master resume to extract the candidate profile."}</p><form onSubmit={form(async fd => {
        await request("/resumes", fd); await refresh(); setMessage("Resume saved. Review the extracted fields below.");
      })}><label>PDF, DOCX or DOC<input name="file" type="file" accept=".pdf,.docx,.doc" required /></label><button disabled={busy}>Import resume</button></form></Card>
      <Card title="Candidate profile"><form key={JSON.stringify(workspace.profile)} onSubmit={form(async fd => {
        const years = asText(fd, "years");
        await request("/profile", { ...Object.fromEntries(fd), ...Object.fromEntries(profileLists.map(name => [name, asText(fd, name).split("\n")])), years: years ? Number(years) : null }, "PUT");
        await refresh(); setMessage("Profile updated and job matches recalculated.");
      })}><div className="cw-fields">{(["name", "email", "phone", "location", "years"] as const).map(name => <Field name={name} key={name} label={name === "years" ? "Years of experience" : name} value={workspace.profile?.[name]} type={name === "email" ? "email" : name === "years" ? "number" : "text"} required={name === "name"} />)}
        {profileLists.map(name => <label key={name}>{name}<textarea name={name} rows={3} defaultValue={workspace.profile?.[name].join("\n")} /></label>)}</div><button disabled={busy}>Save profile</button></form></Card></>;
      case "AI Job Analyzer": return <Card title="Resume match results"><p>Match scores combine skills (50%), responsibilities (25%), experience (15%) and location (10%).</p>{jobRows([...workspace.jobs].sort((first, second) => (second.score ?? -1) - (first.score ?? -1)))}</Card>;
      case "Application Automation": return <><Card title="Select an application">{jobPicker}{job && <div className="cw-result">
        <strong>{job.company} · {job.title}</strong><p>{job.city} · {job.experience || "Experience unlisted"} · {job.state}</p>
        <External to={job.sourceUrl}>Original post</External> {job.state === "Active" && <External to={job.applyUrl}>Employer application</External>}
        {job.skills.length > 0 && <p>{job.skills.join(" · ")}</p>}
        <button disabled={busy} onClick={() => void perform(async () => setPrepared(await request<Prepared>(scopedPath("prepare"))))}>Prepare application</button>
      </div>}</Card>{job && <div className="cw-grid"><Card title="Verify vacancy"><form onSubmit={form(async fd => {
        await request(scopedPath("verification"), Object.fromEntries(fd), "PATCH"); await refresh(); setMessage("Verification recorded.");
      })}><label>Verification status<select name="state" defaultValue={job.state} key={job.id}>{["Unverified", "Active", "Closed", "Suspicious"].map(item => <option key={item}>{item}</option>)}</select></label>
      <Field name="evidence" label="Evidence from the original vacancy" required /><button disabled={busy}>Save verification</button></form></Card>
      <Card title="Record application progress"><form onSubmit={form(async fd => {
        await request(scopedPath("status"), Object.fromEntries(fd)); await refresh(); setMessage("Application status recorded.");
      })}><label>Status<select name="status">{states.filter(item => item !== "Email Sent").map(item => <option key={item}>{item}</option>)}</select></label><Field name="evidence" label="Confirmation or correspondence" required /><Field name="reference" label="Reference number" /><Field name="interviewTime" label="Interview time with zone offset, if scheduled" /><button disabled={busy}>Record progress</button></form></Card></div>}
      {job && prepared && <Card title="Review prepared application"><form key={job.id} onSubmit={form(async fd => {
        const result = await request<Preview>(scopedPath("browser-preview"), { openExternal: fd.has("open"), cover: asText(fd, "cover") });
        setPreview(result); await refresh();
      })}><p>Resume · {prepared.filename || "No file uploaded"}</p><dl>{Object.entries(prepared.fields).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value || "—"}</dd></div>)}</dl><label>Cover letter<textarea name="cover" rows={6} defaultValue={prepared.body} /></label>
      <label className="cw-check"><input name="open" type="checkbox" required /> Open the employer site to preview form entry</label><button disabled={busy || !workspace.browserHosts.length || job.state !== "Active"}>Preview employer form</button>
      {!workspace.browserHosts.length && <p className="cw-muted">Use the employer application link above. Browser adapters are configured in server settings.</p>}</form></Card>}
      {job && preview && <Card title="Approve this browser application"><p>{preview.url}</p><p>Fields filled · {preview.filled.join(", ") || "none"}</p><dl>{Object.entries(preview.values).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value || "—"}</dd></div>)}</dl><p>Resume · {preview.resume}</p><pre>{preview.cover}</pre>
        <form onSubmit={form(async fd => { const receipt = await request<{evidence: string; reference?: string}>(scopedPath("browser-submit"), { previewId: preview.id, approved: fd.has("approved") }); setPreview(null); await refresh(); setMessage(`Employer confirmation · ${receipt.evidence}${receipt.reference ? ` · ${receipt.reference}` : ""}`); })}><label className="cw-check"><input name="approved" type="checkbox" required /> I approve submission of this application</label><button disabled={busy}>Submit approved application</button></form></Card>}</>;
      default: return otherContent();
    }
  }

  function otherContent() {
    switch (section) {
      case "HR Email Finder": return <><Card title="Verify a public recruiting contact">{jobPicker}{job && <form onSubmit={form(async fd => {
        await request(scopedPath("contact"), { ...Object.fromEntries(fd), approved: fd.has("approved") }); await refresh(); setMessage("Published recruiting contact verified.");
      })}><Field name="email" label="Published recruitment email" type="email" value={job.email} required /><Field name="name" label="Recruiter name, if published" value={job.contact} /><Field name="evidence" label="Company source URL" type="url" required /><label className="cw-check"><input name="approved" type="checkbox" required /> I verified this address on the published source</label><button disabled={busy}>Verify contact</button></form>}</Card>
        <Card title="Approved contacts">{workspace.contacts.filter(item => !jobId || item.job_id === jobId).map(item => <p key={item.job_id + item.email}>{item.email} · <External to={item.evidence}>Evidence</External></p>)}</Card></>;
      case "Gmail Inbox": return <><Card title="Recruitment inbox">
        <p>{workspace.gmail ? `Connected as ${workspace.gmail.email}` : "Connect Gmail in Settings to import recruitment messages."}</p><button disabled={busy || !workspace.gmail} onClick={syncInbox}>Sync recruitment mail</button>
        {workspace.mail.filter(item => item.direction === "in").map(item => <details key={item.id}><summary>{item.subject} · {item.status}</summary><small>{item.email}</small><pre>{item.body}</pre></details>)}
      </Card></>;
      case "Cold Email Manager": return <><Card title={step ? `Draft follow-up ${step}` : "Draft recruiting email"}>{jobPicker}
        {job && <form key={job.id + step} onSubmit={form(async fd => {
          const result = await request<{id: string; attachment: string}>(scopedPath("email-draft"), { recipient: asText(fd, "recipient"), body: asText(fd, "body"), step });
          setMailId(result.id); await refresh(); setMessage("Draft saved for review.");
        })}><label>Verified recruiting address<select name="recipient" required><option value="">Choose address</option>{workspace.contacts.filter(item => item.job_id === job.id && item.approved).map(item => <option key={item.email}>{item.email}</option>)}</select></label><label>Email body<textarea name="body" rows={5} placeholder="Leave blank to generate from the job and resume profile" /></label><button disabled={busy}>Create draft</button></form>}
        </Card><Card title="Outgoing email"><label>Message<select value={mailId} onChange={event => setMailId(event.target.value)}><option value="">Choose a message</option>{workspace.mail.filter(item => item.direction === "out").map(item => <option value={item.id} key={item.id}>{item.subject} · {item.status}</option>)}</select></label>
        {mail && <div className="cw-result"><p>From · {workspace.gmail?.email ?? "Connect Gmail to send"}</p><p>To · {mail.email}</p><p>Subject · {mail.subject}</p><p>Resume · {mail.filename || "See saved draft"}</p><pre>{mail.body}</pre><p>{mail.status}</p>
          {mail.status === "Awaiting approval" && <form key={mail.id} onSubmit={form(async fd => { await request(`/emails/${mail.id}/send`, { approved: fd.has("approved") }); await refresh(); setMessage("Gmail confirmed the email was sent."); })}><label className="cw-check"><input name="approved" type="checkbox" required /> I approve this email and resume attachment for this recipient</label><button disabled={busy || !workspace.gmail}>Send approved email</button></form>}
        </div>}</Card></>;
      case "Follow-up Tracker": return <Card title="Follow-up dates">{workspace.followups.length ? workspace.followups.map(item => {
        const related = applicationJob(item.application_id);
        return <p key={item.id}>{related?.company} · {related?.title} · Follow-up {item.step} · {item.due} · {item.status} {related && item.due <= today() && item.status === "Pending" && <button onClick={() => { openJob(related.id, "Cold Email Manager"); setStep(item.step); }}>Draft follow-up</button>}</p>;
      }) : <p className="cw-muted">Follow-ups appear after Gmail confirms dispatch.</p>}</Card>;
      case "Active Requirements": return <Card title="Search and verify requirements"><div className="cw-fields"><label>Search<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Role, company or skill" /></label>
        <label>Location<select value={city} onChange={event => setCity(event.target.value)}><option value="">All locations</option>{[...new Set(workspace.jobs.map(item => item.city).filter(Boolean))].sort().map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Company<select value={company} onChange={event => setCompany(event.target.value)}><option value="">All companies</option>{[...new Set(workspace.jobs.map(item => item.company))].sort().map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Verification<select value={verification} onChange={event => setVerification(event.target.value)}><option value="">All requirements</option>{["Active", "Closed", "Suspicious", "Unverified", "Today"].map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Sort<select value={sort} onChange={event => setSort(event.target.value)}><option value="match">Resume match</option><option value="newest">Newest</option><option value="company">Company</option></select></label>
      </div>{jobRows(filtered)}</Card>;
      case "Shortlisted Jobs": return <Card title="Shortlisted vacancies">{jobRows(shortlist)}</Card>;
      case "Interview Calendar": return <><Card title="Interview schedule">{workspace.interviews.length ? workspace.interviews.map(item => {
        const related = applicationJob(item.application_id);
        return <div className="cw-result" key={item.id}><strong>{related?.company} · {related?.title}</strong><p>{item.time ? new Date(item.time).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST" : "Time to confirm"}</p><p>{item.details}</p>{related && <External to={related.companySite || related.sourceUrl}>Research employer and role</External>}</div>;
      }) : <p className="cw-muted">Confirmed interviews appear here.</p>}</Card>
      <Card title="QA mock interview"><p>Answer each question aloud, then compare your answer with the suggested points.</p>
        <details><summary>Manual testing · How would you test a checkout form?</summary><p>Clarify expected behavior. Cover boundaries, invalid values, duplicate submissions, interrupted sessions and a successful end-to-end transaction.</p></details>
        <details><summary>SQL · How would you find duplicate orders?</summary><p>Group by the expected unique order identifier and use HAVING COUNT(*) &gt; 1. Check whether repeated values are legitimate in the test data before filing a defect.</p></details>
        <details><summary>API testing · Which assertions belong in a POST test?</summary><p>Check status and schema, verify persisted data and include invalid payloads, authorization, and repeated requests.</p></details>
        <details><summary>Jira · What goes in a reproducible defect?</summary><p>Record environment, steps, expected and actual results, evidence, frequency, impact, and a link to the affected test case when available.</p></details>
        <details><summary>Automation · What should you automate first?</summary><p>Prioritize stable and frequently repeated flows. Explain independent test data, resilient locators and assertions based on observable outcomes.</p></details>
      </Card><Card title="Preparation checklist"><ul><li>Confirm interview time, timezone, format and location with the recruiter.</li><li>Review the company product, job description and testing responsibilities.</li><li>Prepare two examples of defects you investigated and one testing tradeoff you made.</li><li>Keep your resume, questions and any meeting link accessible.</li></ul></Card></>;
      case "Reports": return <Card title="Download Excel reports"><form onSubmit={event => { event.preventDefault(); getReport(asText(new FormData(event.currentTarget), "day")); }}><Field label="Daily report date (IST)" name="day" type="date" value={today()} required /><div className="cw-actions"><button disabled={busy}>Download daily report</button><button type="button" disabled={busy} onClick={() => getReport("master")}>Download master tracker</button></div></form></Card>;
      case "Settings": return <div className="cw-grid"><Card title="Gmail connection"><p>{workspace.gmail ? `Connected as ${workspace.gmail.email}` : workspace.googleConfigured ? "Authorize the Gmail account you want to use." : "Set Gmail OAuth credentials on the server."}</p>
        <button disabled={!workspace.googleConfigured || busy} onClick={() => void perform(async () => {
          const result = await request<{url: string}>("/gmail/connect"); window.location.assign(result.url);
        })}>{workspace.gmail ? "Reconnect Gmail" : "Connect Gmail"}</button></Card>
        <Card title="Public job boards"><form onSubmit={form(async fd => { await request("/sources", Object.fromEntries(fd)); await refresh(); setMessage("Public job board saved."); })}><Field name="company" label="Company" required /><label>ATS<select name="kind"><option>Greenhouse</option><option>Lever</option></select></label><Field name="identifier" label="Public board identifier" required /><button disabled={busy}>Save board</button></form>
        {workspace.sources.map(item => <p key={item.id}>{item.company} · {item.kind} · {item.identifier}</p>)}</Card>
        <Card title="Automation and integrations"><dl><div><dt>Scheduler</dt><dd>{workspace.scheduler ? "Enabled · IST" : "Disabled"}</dd></div><div><dt>Post image analysis</dt><dd>{workspace.aiConfigured ? "Configured" : "Requires OpenAI key"}</dd></div><div><dt>Browser adapters</dt><dd>{workspace.browserHosts.join(", ") || "None configured"}</dd></div></dl></Card>
        <Card title="Scheduler activity">{workspace.logs.map((item, index) => <details key={index}><summary>{item.day} · {item.task} · {item.status}</summary><pre>{item.detail}</pre></details>)}{!workspace.logs.length && <p className="cw-muted">No scheduler runs recorded.</p>}</Card>
      </div>;
      default: return null;
    }
  }

  return <div className="cw"><aside className="cw-sidebar"><div className="cw-brand"><span aria-hidden="true">Q</span><div><strong>Career Workspace</strong><small>QA job search</small></div></div>
    <nav aria-label="Career sections">{navigation.map(([group, ...items]) => <div key={group}><span>{group}</span>{items.map(item => <button key={item} aria-current={section === item ? "page" : undefined} onClick={() => go(item)}>{item}</button>)}</div>)}</nav>
    <a href="/">← CreatorMitra</a></aside><main className="cw-main"><header><div><h1>{section}</h1><p>{workspace.profile?.name || "QA job search"} · Pune, Mumbai & Bengaluru</p></div><button className="cw-secondary" onClick={() => { sessionStorage.removeItem("career-token"); window.location.reload(); }}>Sign out</button></header>
    {message && <p role="status" className="cw-alert">{message}</p>}{error && <p role="alert" className="cw-error">{error}</p>}
    <div className="cw-content">{content()}</div></main></div>;
}
