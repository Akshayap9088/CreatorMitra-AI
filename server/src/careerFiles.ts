import { createRequire } from "node:module";
import ExcelJS from "exceljs";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import { PNG } from "pngjs";
import jpeg from "jpeg-js";
import jsQRModule from "jsqr";
import { dayIst } from "./careerLogic.js";
import type { CareerStore } from "./careerStore.js";

const require = createRequire(import.meta.url);
const jsQR = (typeof jsQRModule === "function" ? jsQRModule : (jsQRModule as unknown as { default: typeof jsQRModule }).default) as unknown as (pixels: Uint8ClampedArray, width: number, height: number) => { data: string } | null;

export async function extractDocument(bytes: Buffer, extension: string) {
  if (extension === ".pdf" && bytes.subarray(0, 5).toString() === "%PDF-") {
    const parser = new PDFParse({ data: bytes });
    try { return (await parser.getText({ first: 30 })).text.trim(); } finally { await parser.destroy(); }
  }
  if (extension === ".docx" && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    return (await mammoth.extractRawText({ buffer: bytes })).value.trim();
  }
  if (extension === ".doc" && bytes.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1") {
    const WordExtractor = require("word-extractor") as new () => { extract(input: Buffer): Promise<{ getBody(): string }> };
    return (await new WordExtractor().extract(bytes)).getBody().trim();
  }
  throw new Error("Upload a valid PDF, DOCX or DOC file.");
}

export async function posterCodes(bytes: Buffer) {
  const scan = (image: Buffer) => {
    const png = image.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
    if (!png && (image[0] !== 0xff || image[1] !== 0xd8)) throw new Error("Upload a PNG, JPG or PDF poster.");
    if (png && (image.length < 24 || image.readUInt32BE(16) * image.readUInt32BE(20) > 16_000_000)) throw new Error("Poster image exceeds 16 megapixels.");
    const { data, width, height } = png ? PNG.sync.read(image) : jpeg.decode(image, { maxResolutionInMP: 16, maxMemoryUsageInMB: 96 });
    return jsQR(new Uint8ClampedArray(data), width, height)?.data;
  };
  if (bytes.subarray(0, 5).toString() !== "%PDF-") return [scan(bytes)].filter((value): value is string => Boolean(value));
  const pdf = new PDFParse({ data: bytes });
  try {
    const { pages } = await pdf.getScreenshot({ first: 5, desiredWidth: 1500, imageDataUrl: false, imageBuffer: true });
    return [...new Set(pages.map(page => scan(Buffer.from(page.data))).filter((value): value is string => Boolean(value)))];
  } finally { await pdf.destroy(); }
}

export const reportSheets = ["LinkedIn Recruitment Posts", "New Job Requirements", "Verified Job Vacancies", "AI Resume Matching", "Applications Submitted", "HR Cold Emails", "Gmail Replies", "Shortlisted Applications", "Interview Schedule", "Follow-up Tracker", "Daily Summary"];
export async function careerWorkbook(store: CareerStore, day?: string) {
  const workbook = new ExcelJS.Workbook();
  const jobs = store.jobs();
  const current = day ? jobs.filter(job => dayIst(new Date(job.created)) === day || (job.verified_at && dayIst(new Date(job.verified_at)) === day)) : jobs;
  const applicationRows = store.all<{ company: string; title: string; kind: string; reference: string; created: string; detail: string }>(`SELECT c.name company,json_extract(j.detail,'$.title') title,e.kind,a.reference,e.created,e.detail FROM application_events e JOIN applications a ON a.id=e.application_id JOIN job_requirements j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id ORDER BY e.created DESC`).filter(row => !day || dayIst(new Date(row.created)) === day);
  const mail = store.all<{ subject: string; email: string; direction: string; status: string; timestamp: string; created: string }>("SELECT subject,email,direction,status,timestamp,created FROM email_messages ORDER BY created DESC").filter(row => !day || dayIst(new Date(row.timestamp || row.created)) === day);
  const add = (name: string, columns: string[], rows: ExcelJS.CellValue[][]) => {
    const sheet = workbook.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = columns.map(header => ({ header, width: /URL|Evidence/.test(header) ? 54 : 25 }));
    sheet.addRows(rows);
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, sheet.rowCount), column: columns.length } };
    sheet.getRow(1).height = 26;
    sheet.getRow(1).eachCell(cell => { cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF153750" } }; });
    sheet.eachRow((row, index) => {
      if (index === 1) return;
      row.alignment = { vertical: "middle", wrapText: true };
      row.height = 42;
      row.eachCell(cell => {
        if (cell.value instanceof Date) cell.numFmt = "dd mmm yyyy hh:mm";
        if (index % 2 === 0) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF3F6" } };
        if (typeof cell.value === "string" && /^(Active|High|Sent|Completed|Application Submitted)$/.test(cell.value)) cell.font = { color: { argb: "FF106451" }, bold: true };
        if (typeof cell.value === "string" && /^(Closed|Rejected|Suspicious|Delivery unconfirmed)$/.test(cell.value)) cell.font = { color: { argb: "FF98241D" }, bold: true };
      });
    });
  };
  const jobHead = ["Requirement ID", "Company", "Position", "City", "Experience", "Salary", "Status", "Source URL", "Verified UTC"];
  const jobRows = (list: typeof jobs) => list.map(j => [j.id,j.company,j.title,j.city,j.experience,j.salary,j.state,j.sourceUrl,j.verified_at ? new Date(j.verified_at) : null]);
  const events = (kinds: string[]) => applicationRows.filter(e => kinds.includes(e.kind)).map(e => [e.company,e.title,e.kind,new Date(e.created),e.reference,e.detail]);
  const eventHead = ["Company", "Role", "Status", "Recorded UTC", "Reference", "Evidence"];
  const messages = (direction: string) => mail.filter(m => m.direction === direction).map(m => [m.subject,m.email,m.status,m.timestamp ? new Date(m.timestamp) : null]);
  add(reportSheets[0],jobHead,jobRows(current.filter(j => j.source.toLowerCase().includes("linkedin"))));
  add(reportSheets[1],jobHead,jobRows(day ? jobs.filter(j=>dayIst(new Date(j.created))===day) : jobs));
  add(reportSheets[2],jobHead,jobRows(current.filter(j=>j.state==="Active")));
  add(reportSheets[3],["Company","Role","Score %","Band","Required skills"],current.map(j=>[j.company,j.title,j.score,j.band,j.skills.join(", ")]));
  add(reportSheets[4],eventHead,events(["Application Submitted"]));
  add(reportSheets[5],["Subject","Recipient","Status","Sent UTC"],messages("out"));
  add(reportSheets[6],["Subject","Sender","Status","Received UTC"],messages("in"));
  add(reportSheets[7],eventHead,events(["Resume Shortlisted"]));
  const interviews = store.all<{company:string;title:string;time:string|null;details:string}>(`SELECT c.name company,json_extract(j.detail,'$.title') title,i.time,i.details FROM interview_records i JOIN applications a ON a.id=i.application_id JOIN job_requirements j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id`);
  add(reportSheets[8],["Company","Role","Confirmed time UTC","Evidence"],interviews.filter(i=>!day||!i.time||dayIst(new Date(i.time))>=day).map(i=>[i.company,i.title,i.time?new Date(i.time):null,i.details]));
  const followups = store.all<{ company:string; title:string; step:number; due:string; status:string }>(`SELECT c.name company,json_extract(j.detail,'$.title') title,f.step,f.due,f.status FROM email_followups f JOIN applications a ON a.id=f.application_id JOIN job_requirements j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id ORDER BY f.due`);
  add(reportSheets[9],["Company","Role","Step","Due date IST","Status"],followups.map(f=>[f.company,f.title,f.step,f.due,f.status]));
  add(reportSheets[10],["Metric","Value"],[["Period",day??"All time"],["Vacancies",current.length],["High match",current.filter(j=>j.band==="High").length],["Application submissions",events(["Application Submitted"]).length],["Recruiter shortlists",events(["Resume Shortlisted"]).length],["Interview updates",events(["Interview Scheduled"]).length],["Fit weights","Skills 50%, duties 25%, experience 15%, target location 10%"]]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
