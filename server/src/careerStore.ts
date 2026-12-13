import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { dayIst, httpsUrl, matchPost, normalize, statuses, type Candidate, type Post } from "./careerLogic.js";

export const schema = `
PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS candidate_profiles(id INTEGER PRIMARY KEY CHECK(id=1), profile TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS resumes(id TEXT PRIMARY KEY, candidate_id INTEGER NOT NULL REFERENCES candidate_profiles(id), filename TEXT NOT NULL, path TEXT NOT NULL UNIQUE, hash TEXT NOT NULL UNIQUE, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS candidate_skills(candidate_id INTEGER REFERENCES candidate_profiles(id), skill TEXT NOT NULL, PRIMARY KEY(candidate_id,skill));
CREATE TABLE IF NOT EXISTS connected_accounts(provider TEXT PRIMARY KEY, email TEXT NOT NULL, encrypted_token TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS companies(id TEXT PRIMARY KEY, name TEXT NOT NULL, site TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS job_sources(id TEXT PRIMARY KEY, kind TEXT NOT NULL, identifier TEXT NOT NULL, company TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, UNIQUE(kind,identifier));
CREATE TABLE IF NOT EXISTS recruitment_posts(id TEXT PRIMARY KEY, source TEXT NOT NULL, url TEXT NOT NULL, raw TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS job_requirements(id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), post_id TEXT NOT NULL REFERENCES recruitment_posts(id), identity TEXT NOT NULL UNIQUE, url_key TEXT UNIQUE, detail TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('Unverified','Active','Closed','Suspicious')), score INTEGER CHECK(score BETWEEN 0 AND 100), band TEXT, verified_at TEXT, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS career_jobs_status ON job_requirements(state, score DESC, created DESC);
CREATE TABLE IF NOT EXISTS recruiters(id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id), name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hr_contacts(job_id TEXT REFERENCES job_requirements(id), email TEXT NOT NULL, recruiter_id TEXT REFERENCES recruiters(id), evidence TEXT NOT NULL, approved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(job_id,email));
CREATE TABLE IF NOT EXISTS applications(id TEXT PRIMARY KEY, job_id TEXT NOT NULL UNIQUE REFERENCES job_requirements(id), status TEXT NOT NULL, reference TEXT, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS application_documents(id TEXT PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id), resume_id TEXT NOT NULL REFERENCES resumes(id), draft TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS application_events(id TEXT PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id), kind TEXT NOT NULL, detail TEXT NOT NULL, created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS career_events_app ON application_events(application_id,created);
CREATE TABLE IF NOT EXISTS email_messages(id TEXT PRIMARY KEY, external_id TEXT UNIQUE, application_id TEXT REFERENCES applications(id), direction TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL, thread_id TEXT, timestamp TEXT, created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS career_threads ON email_messages(thread_id);
CREATE TABLE IF NOT EXISTS email_followups(id TEXT PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id), step INTEGER NOT NULL CHECK(step IN (1,2)), due TEXT NOT NULL, status TEXT NOT NULL, UNIQUE(application_id,step));
CREATE TABLE IF NOT EXISTS qr_scans(id TEXT PRIMARY KEY, filename TEXT NOT NULL, destination TEXT NOT NULL, assessment TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS interview_records(id TEXT PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id), time TEXT, details TEXT NOT NULL, UNIQUE(application_id,time));
CREATE TABLE IF NOT EXISTS notifications(id TEXT PRIMARY KEY, application_id TEXT REFERENCES applications(id), priority TEXT NOT NULL, detail TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(application_id,detail));
CREATE TABLE IF NOT EXISTS automation_logs(id TEXT PRIMARY KEY, task TEXT NOT NULL, day TEXT NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(task,day));`;

export const now = () => new Date().toISOString();
export type Job = Post & { id: string; state: string; score: number | null; band: string | null; verified_at: string | null; created: string; applicationStatus: string | null; newest: boolean };

export class CareerStore {
  constructor(readonly db: DatabaseSync) { db.exec(schema); }
  run(sql: string, ...args: SQLInputValue[]) { return this.db.prepare(sql).run(...args); }
  get<T>(sql: string, ...args: SQLInputValue[]) { return this.db.prepare(sql).get(...args) as T | undefined; }
  all<T>(sql: string, ...args: SQLInputValue[]) { return this.db.prepare(sql).all(...args) as T[]; }
  transaction<T>(work: () => T) {
    this.db.exec("BEGIN IMMEDIATE");
    try { const result = work(); this.db.exec("COMMIT"); return result; }
    catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  profile() {
    const row = this.get<{ profile: string }>("SELECT profile FROM candidate_profiles WHERE id=1");
    return row ? JSON.parse(row.profile) as Candidate : null;
  }
  saveProfile(profile: Candidate) {
    this.run("INSERT INTO candidate_profiles VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET profile=excluded.profile,updated=excluded.updated", JSON.stringify(profile), now());
    this.run("DELETE FROM candidate_skills WHERE candidate_id=1");
    for (const skill of new Set(profile.skills)) this.run("INSERT INTO candidate_skills VALUES(1,?)", skill);
    for (const job of this.jobs()) {
      const match = matchPost(job, profile);
      this.run("UPDATE job_requirements SET score=?,band=? WHERE id=?", match.score, match.band, job.id);
    }
  }
  jobs() {
    const today = dayIst();
    return this.all<Omit<Job,"newest"> & { detail: string }>("SELECT j.*, a.status applicationStatus FROM job_requirements j LEFT JOIN applications a ON a.job_id=j.id ORDER BY j.score DESC,j.created DESC").map(({ detail, ...row }) => {
      const post = JSON.parse(detail) as Post;
      return { ...post, id: row.id, state: post.deadline && post.deadline < today ? "Closed" : row.state, score: row.score, band: row.band, created: row.created, verified_at: row.verified_at, applicationStatus: row.applicationStatus, newest: dayIst(new Date(row.created)) === today };
    });
  }
  job(id: string) { return this.jobs().find(job => job.id === id); }
  import(post: Post) {
    if (!post.company || !post.title) throw new Error("Company and job title are required.");
    const company = normalize(post.company);
    const identity = [company, normalize(post.title), normalize(post.city), post.posted].join("|");
    const sourceUrl = post.sourceUrl ? httpsUrl(post.sourceUrl).href : "";
    const applyUrl = post.applyUrl ? httpsUrl(post.applyUrl).href : "";
    const urlKey = sourceUrl || applyUrl || null;
    const duplicate = this.get<{ id: string }>("SELECT id FROM job_requirements WHERE identity=? OR url_key=?", identity, urlKey);
    const profile = this.profile();
    const match = profile && matchPost(post, profile);
    const state = post.deadline && post.deadline < dayIst() ? "Closed" : post.verified ? "Active" : "Unverified";
    const time = now();
    if (duplicate) {
      if (post.verified) this.run("UPDATE job_requirements SET state=?,detail=?,score=?,band=?,verified_at=?,updated=? WHERE id=?", state, JSON.stringify({ ...post, sourceUrl, applyUrl }), match?.score ?? null, match?.band ?? null, time, time, duplicate.id);
      return { id: duplicate.id, duplicate: true };
    }
    const id = randomUUID();
    const evidence = randomUUID();
    this.run("INSERT OR IGNORE INTO companies VALUES(?,?,?)", company, post.company, post.companySite);
    this.run("INSERT INTO recruitment_posts VALUES(?,?,?,?,?)", evidence, post.source, sourceUrl, post.description, time);
    this.run("INSERT INTO job_requirements VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", id, company, evidence, identity, urlKey, JSON.stringify({ ...post, sourceUrl, applyUrl }), state, match?.score ?? null, match?.band ?? null, post.verified ? time : null, time, time);
    if (post.email) this.run("INSERT INTO hr_contacts VALUES(?,?,NULL,?,0)", id, post.email, sourceUrl);
    return { id, duplicate: false };
  }
  application(jobId: string) {
    const id = randomUUID();
    this.run("INSERT OR IGNORE INTO applications VALUES(?,?,?,NULL,?)", id, jobId, "New Requirement", now());
    return this.get<{ id: string; status: string; reference: string | null }>("SELECT id,status,reference FROM applications WHERE job_id=?", jobId)!;
  }
  event(application: string, kind: string, evidence: string, reference: string | null = null) {
    this.run("INSERT INTO application_events VALUES(?,?,?,?,?)", randomUUID(), application, kind, evidence, now());
    if ((statuses as readonly string[]).includes(kind)) this.run("UPDATE applications SET status=?,reference=COALESCE(?,reference),updated=? WHERE id=?", kind, reference, now(), application);
  }
}
