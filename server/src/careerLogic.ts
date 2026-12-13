import { isIP } from "node:net";

export const skills = ["Manual Testing", "Functional Testing", "Regression Testing", "Smoke Testing", "Sanity Testing", "Retesting", "UI Testing", "Integration Testing", "System Testing", "UAT", "Test Case Design", "Bug Life Cycle", "Jira", "SQL", "MySQL", "Excel", "Postman", "API Testing", "Selenium", "Playwright", "STLC", "SDLC", "Agile", "Scrum", "Java", "Python", "JavaScript", "TypeScript", "Git", "Cypress", "TestRail", "Katalon", "CI/CD"];
export const statuses = ["New Requirement", "Analyzed", "Shortlisted by AI", "Pending User Approval", "Application Submitted", "Email Sent", "HR Replied", "Resume Shortlisted", "Assessment Received", "Interview Scheduled", "Interview Completed", "Selected", "Rejected", "Job Closed"] as const;
export const targetCities = /\b(pune|pcmc|pimpri|chinchwad|mumbai|thane|bengaluru|bangalore)\b/i;
export const qaRole = /\b(qa|sdet|test(?:er|ing)?|quality assurance)\b/i;

const clean = (text: string) => text.replace(/\s+/g, " ").trim();
export const normalize = (text: string) => clean(text).toLowerCase();
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const extractSkills = (text: string) => skills.filter(skill => new RegExp(`\\b${escaped(skill)}\\b`, "i").test(text));

export function httpsUrl(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error("Enter a valid HTTPS URL."); }
  const host = url.hostname;
  if (url.protocol !== "https:" || url.username || url.password || url.port || isIP(host.replace(/^\[|\]$/g, "")) || !host.includes(".") || /(?:^|\.)(?:localhost|local|internal|test|invalid|example|home|lan|onion)\.?$/i.test(host) || host.endsWith(".")) {
    throw new Error("Use a public HTTPS hostname without credentials or a custom port.");
  }
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|trk$|trackingId$)/i.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  return url;
}

export function assessDestination(raw: string, companySite = "") {
  const url = httpsUrl(raw);
  const company = companySite ? httpsUrl(companySite).hostname : "";
  const sameCompany = Boolean(company && (url.hostname === company || url.hostname.endsWith(`.${company}`)));
  const knownAts = ["job-boards.greenhouse.io", "boards.greenhouse.io", "jobs.lever.co"].includes(url.hostname) || url.hostname.endsWith(".myworkdayjobs.com") || url.hostname.endsWith(".keka.com");
  const redirect = [...url.searchParams.keys()].some(key => /^(url|redirect|redirect_uri|return|next|continue|target|destination)$/i.test(key));
  const suspicious = redirect || url.hostname.includes("xn--") || ["bit.ly", "t.co", "tinyurl.com", "cutt.ly", "lnkd.in"].includes(url.hostname);
  return { url: url.href, hostname: url.hostname, sameCompany, knownAts, suspicious, needsReview: suspicious || !sameCompany };
}

export type Post = {
  company: string; title: string; city: string; experience: string; salary: string; description: string;
  skills: string[]; sourceUrl: string; applyUrl: string; companySite: string; email: string; contact: string;
  posted: string; deadline: string; eligibility: string; source: string; sourceBoard?: string; qr: boolean; verified: boolean;
};
export type Candidate = {
  name: string; email: string; phone: string; location: string; education: string[]; employment: string[];
  internship: string[]; skills: string[]; projects: string[]; certifications: string[]; years: number | null;
};
const field = (text: string, names: string) => text.match(new RegExp(`^(?:${names})\\s*[:–-]\\s*(.+)$`, "im"))?.[1]?.trim() ?? "";
const dateField = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(`${text}T00:00:00Z`).toJSON()?.slice(0, 10) === text ? text : "";
export const dayIst = (date = new Date()) => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
}).format(date);

export function parsePost(text: string): Post {
  const rawLink = (field(text, "application url|apply url|apply link") || text.match(/https:\/\/[^\s<>]+/i)?.[0] || "").replace(/[),.;]+$/, "");
  let applyUrl = "";
  try { if (rawLink) applyUrl = httpsUrl(rawLink).href; } catch { /* Untrusted link stays in original evidence only. */ }
  return {
    company: field(text, "company(?: name)?|employer"), title: field(text, "job title|role|position|designation"),
    city: field(text, "location|city") || text.match(targetCities)?.[0] || "", experience: field(text, "experience|exp") || text.match(/\b\d+(?:\.\d+)?\s*(?:[-–—]|to)\s*\d+(?:\.\d+)?\s*(?:years?|yrs?|months?)\b/i)?.[0] || "",
    salary: field(text, "salary|pay|ctc|stipend"), description: text.trim(), skills: extractSkills(text), sourceUrl: applyUrl,
    applyUrl, companySite: "", email: text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0] || "", contact: field(text, "recruiter|HR contact"),
    posted: dateField(field(text, "posting date|posted|posted date")), deadline: dateField(field(text, "deadline|apply by|closing date")), eligibility: field(text, "eligibility|qualification|education"), source: "Manual import", qr: /\bqr(?: code)?\b/i.test(text), verified: false,
  };
}

export function parseResume(text: string): Candidate {
  const lines = text.split(/\r?\n/).map(clean).filter(Boolean);
  const sections: Record<string, string[]> = { education: [], employment: [], projects: [], certifications: [] };
  const headings: Record<string, string> = { education: "education", "work experience": "employment", experience: "employment", "professional experience": "employment", projects: "projects", certifications: "certifications" };
  let section: string | undefined;
  for (const line of lines) {
    const heading = line.toLowerCase().replace(/:$/, "");
    if (headings[heading] || /^(skills|technical skills|achievements(?: & activities)?|interests|professional summary)$/.test(heading)) section = headings[heading];
    else if (section) sections[section].push(line);
  }
  const employerLines = sections.employment.filter((line, index, rows) => /\b(?:19|20)\d{2}\b/.test(line) || (index + 1 < rows.length && /\b(?:19|20)\d{2}\b/.test(rows[index + 1])));
  const qaExperience = text.match(/\((\d+(?:\.\d+)?)\s*years?\s*\)/i);
  return {
    name: lines[0] ?? "", email: text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0] ?? "",
    phone: text.match(/(?:\+91[- ]?)?[6-9]\d{9}\b/)?.[0] ?? "", location: lines.slice(0, 5).find(line => targetCities.test(line))?.split("|")[0]?.trim() ?? "",
    education: sections.education, employment: employerLines, internship: employerLines.filter((line, index) => /intern/i.test(line) || /intern/i.test(employerLines[index - 1] ?? "")),
    skills: extractSkills(text), projects: sections.projects, certifications: sections.certifications, years: qaExperience ? Number(qaExperience[1]) : null,
  };
}

export function matchPost(post: Post, candidate: Candidate) {
  const matched = post.skills.filter(skill => candidate.skills.some(owned => normalize(owned) === normalize(skill)));
  const responsibilities = [/test case|test scenario/, /functional|regression/, /defect|bug/, /\bapi\b/, /\bsql\b/, /automati|selenium|playwright/].filter(term => term.test(post.description.toLowerCase()));
  const skillText = candidate.skills.join(" ").toLowerCase();
  const responsibilitiesMatched = responsibilities.filter(term => term.test(skillText));
  const experienceText = post.experience.toLowerCase();
  const minimum = experienceText.match(/\b(\d+(?:\.\d+)?)(?:\s*(?:[-–—]|to)\s*\d+(?:\.\d+)?)?\s*(\+?\s*(?:years?|yrs?|months?))/);
  const minimumYears = minimum ? Number(minimum[1]) / (minimum[2].includes("month") ? 12 : 1) : null;
  const experienceEligible = /fresher|entry.level|no experience/.test(experienceText) || (candidate.years !== null && minimumYears !== null && candidate.years >= minimumYears);
  const reasons = { skills: post.skills.length ? Math.round(50 * matched.length / post.skills.length) : 0,
    responsibilities: responsibilities.length ? Math.round(25 * responsibilitiesMatched.length / responsibilities.length) : 0,
    experience: experienceEligible ? 15 : 0, location: targetCities.test(post.city) ? 10 : 0 };
  const score = Object.values(reasons).reduce((sum, points) => sum + points, 0);
  return { score, band: score >= 80 ? "High" : score >= 60 ? "Medium" : "Low", matched, reasons, experienceEligible };
}

export function addBusinessDays(date: string, count: number) {
  const result = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(result.valueOf())) throw new Error("Enter a valid follow-up date.");
  while (count > 0) {
    result.setUTCDate(result.getUTCDate() + 1);
    if (![0, 6].includes(result.getUTCDay())) count--;
  }
  return result.toISOString().slice(0, 10);
}

export function createDraft(candidate: Candidate, job: Post) {
  const relevant = matchPost(job, candidate).matched;
  const core = candidate.skills.filter(skill => /^(?:Manual Testing|SQL|MySQL|Jira|Postman|API Testing|Selenium|Playwright)$/i.test(skill));
  const namedSkills = [...new Set([...relevant, ...core])];
  return { subject: `Application for ${job.title} – ${candidate.name}`, body: ["Dear Hiring Team,", `I am applying for the ${job.title} position at ${job.company}${job.city ? ` in ${job.city}` : ""}.`,
    candidate.years ? `I have ${candidate.years} year${candidate.years === 1 ? "" : "s"} of full-time experience, as recorded in my resume.` : "My resume describes my education and testing experience.",
    namedSkills.length ? `My background includes ${namedSkills.join(", ")}. I would welcome the chance to discuss how my testing experience could support this role.` : "I would welcome the chance to discuss my background and this position.",
    "Please find my resume attached for review.", `Best regards,\n${candidate.name}`].join("\n\n") };
}

export function mapApplication(candidate: Candidate) {
  const [firstName = "", ...rest] = candidate.name.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" "), fullName: candidate.name, email: candidate.email, phone: candidate.phone, location: candidate.location };
}

export function classifyReply(subject: string, body: string) {
  const text = `${subject}\n${body.split(/^On .+wrote:|^>+/m)[0]}`;
  if (/unfortunately|not (?:been )?selected|will not be moving forward|position has been filled|rejection/i.test(text)) return "Rejected";
  if (/\byou (?:have been|are) shortlisted\b|\bwe (?:have )?shortlisted you\b/i.test(text)) return "Resume Shortlisted";
  if (/\b(?:invite you (?:to|for) (?:an? )?interview|your interview (?:is|has been) scheduled|interview invitation|interview confirmation)\b/i.test(text)) return "Interview Scheduled";
  if (/\b(?:complete the assessment|assessment invitation|online assessment link|coding assessment)\b/i.test(text)) return "Assessment Received";
  if (/application (?:has been )?received|thanks? for applying|thank you for applying/i.test(text)) return "Application received";
  return "HR Replied";
}
