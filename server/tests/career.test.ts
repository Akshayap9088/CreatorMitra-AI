import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import ExcelJS from "exceljs";
import express from "express";
import { createCareerRouter } from "../src/career.js";
import { careerWorkbook, reportSheets } from "../src/careerFiles.js";
import { addBusinessDays, assessDestination, classifyReply, createDraft, dayIst, mapApplication, matchPost, parsePost, parseResume } from "../src/careerLogic.js";
import { discoverSource } from "../src/careerSources.js";
import { CareerStore } from "../src/careerStore.js";

const resume = `Riya Example
Pune | riya@example.org
Work Experience
QA Engineer
Example Labs | 01 November 2025 – 01 November 2026 (1 Year)
QA Intern
Example Labs | 01 May 2025 – 31 October 2025 (6 Months)
Skills
Manual Testing, Regression Testing, Jira, SQL, API Testing
Education
B.Tech
Projects
Tested a demo checkout
Certifications
Training certificate`;
const posting = `Company: Example Labs
Job title: QA Engineer
City: Pune
Experience: 0–2 years
Salary: 4 LPA
Posted: 2026-12-13
Apply URL: https://jobs.sample.org/qa?utm_source=feed
Perform regression testing, API Testing, and check database records with SQL.`;

test("parses resume data and maps only supplied candidate fields", () => {
  const candidate = parseResume(resume);
  assert.equal(candidate.years, 1);
  assert.deepEqual(candidate.internship, ["QA Intern", "Example Labs | 01 May 2025 – 31 October 2025 (6 Months)"]);
  assert.deepEqual(candidate.education, ["B.Tech"]);
  assert.deepEqual(candidate.certifications, ["Training certificate"]);
  assert.deepEqual(mapApplication(candidate), {firstName:"Riya",lastName:"Example",fullName:"Riya Example",email:"riya@example.org",phone:"",location:"Pune"});
});

test("extracts a requirement, computes match weights, and drafts role-specific outreach", () => {
  const post = parsePost(posting);
  assert.equal(post.applyUrl, "https://jobs.sample.org/qa");
  assert.equal(post.salary, "4 LPA");
  assert.equal(post.posted, "2026-12-13");
  assert.equal(post.verified, false);
  const candidate = parseResume(resume);
  const result = matchPost(post, candidate);
  assert.deepEqual(result.reasons,{skills:50,responsibilities:25,experience:15,location:10});
  assert.equal(result.band, "High");
  assert.equal(matchPost({...post,experience:"3+ years"},candidate).experienceEligible, false);
  const draft = createDraft(candidate, post);
  assert.equal(draft.subject,"Application for QA Engineer – Riya Example");
  assert.match(draft.body, /Example Labs[\s\S]*Regression Testing[\s\S]*resume attached/);
});

test("flags unsafe QR destinations and detects matched company hostnames", () => {
  assert.throws(() => assessDestination("http://sample.org"));
  assert.throws(() => assessDestination("https://127.0.0.1/private"));
  assert.throws(() => assessDestination("https://sample.org@evil.org"));
  assert.equal(assessDestination("https://sample.org/jobs?next=https%3A%2F%2Fother.org","https://sample.org").suspicious,true);
  assert.equal(assessDestination("https://sample.org.other.org/jobs","https://sample.org").sameCompany,false);
  assert.equal(assessDestination("https://careers.sample.org/jobs","https://sample.org").needsReview,false);
});

test("deduplicates imports, preserves closed history, and writes the complete Excel report", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const store = new CareerStore(db);
    const post = parsePost(posting);
    store.saveProfile(parseResume(resume));
    const first = store.import(post);
    assert.deepEqual(store.import({...post,sourceUrl:post.sourceUrl+"?utm_medium=alerts"}),{ id:first.id,duplicate:true });
    const app = store.application(first.id);
    store.event(app.id,"Application Submitted","Employer confirmation","EX-42");
    store.event(app.id,"Resume Shortlisted","HR confirmed");
    store.run("UPDATE job_requirements SET state='Closed' WHERE id=?",first.id);
    assert.equal(store.job(first.id)?.state,"Closed");
    assert.equal(store.job(first.id)?.applicationStatus,"Resume Shortlisted");
    const bytes = await careerWorkbook(store);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.read(new (await import("node:stream")).Readable({read(){this.push(bytes);this.push(null);}}));
    assert.deepEqual(workbook.worksheets.map(sheet=>sheet.name),reportSheets);
    assert.equal(workbook.getWorksheet("Applications Submitted")?.getCell("E2").value,"EX-42");
    assert.equal(workbook.getWorksheet("Daily Summary")?.views[0].state,"frozen");
    assert.equal(dayIst(new Date("2026-12-12T20:00:00Z")),"2026-12-13");
    assert.equal(addBusinessDays("2026-12-11",3),"2026-12-16");
    assert.equal(classifyReply("Application update","You have been shortlisted"),"Resume Shortlisted");
  } finally { db.close(); }
});

test("discovers QA jobs from an official ATS response using a mock transport", async () => {
  const transport: typeof fetch = async input => {
    assert.equal(String(input),"https://boards-api.greenhouse.io/v1/boards/demo/jobs?content=true");
    return Response.json({jobs:[
      {title:"QA Engineer",location:{name:"Pune"},absolute_url:"https://job-boards.greenhouse.io/demo/jobs/1",content:"<p>Experience: 0–2 years</p>"},
      {title:"Senior QA Engineer",location:{name:"Mumbai"},absolute_url:"https://job-boards.greenhouse.io/demo/jobs/2"},
      {title:"QA Engineer",location:{name:"Paris"},absolute_url:"https://job-boards.greenhouse.io/demo/jobs/3"},
    ]});
  };
  const result = await discoverSource({kind:"Greenhouse",identifier:"demo",company:"Example Labs"},transport);
  assert.equal(result.vacancies.length,1);
  assert.equal(result.vacancies[0].verified,true);
  assert.equal(result.activeUrls.size,3);
  await assert.rejects(discoverSource({kind:"Greenhouse",identifier:"demo"},async()=>Response.json({error:"maintenance"})),/Existing vacancies were preserved/);
});

test("Career HTTP routes enforce authentication, do not send without approval, and persist verified events", async () => {
  const directory = await mkdtemp(path.join(tmpdir(),"career-test-"));
  const token = "mock-career-authorization-token-for-local-tests";
  const career = await createCareerRouter(directory,{CAREER_TOKEN:token});
  const app = express();
  app.use("/career",career.router);
  const server = app.listen(0,"127.0.0.1");
  try {
    await once(server,"listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const origin = `http://127.0.0.1:${address.port}/career`;
    const request = (route:string,method="GET",body?:object,auth=token) => fetch(origin+route,{method,headers:{Authorization:`Bearer ${auth}`,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
    assert.equal((await request("/workspace","GET",undefined,"wrong")).status,401);
    assert.equal((await request("/gmail/callback?state=invalid&code=invalid")).status,400);
    assert.equal((await request("/emails/fake/send","POST",{})).status,422);
    assert.equal((await request("/profile","PUT",parseResume(resume))).status,200);
    const imported = await request("/jobs","POST",{...parsePost(posting),verified:true});
    assert.equal(imported.status,200);
    const {id} = await imported.json();
    const before = await (await request("/workspace")).json();
    assert.equal(before.jobs[0].state,"Unverified");
    assert.equal((await request(`/jobs/${id}/verification`,"PATCH",{state:"Active",evidence:"Original listing reviewed"})).status,200);
    assert.equal((await request(`/jobs/${id}/browser-submit`,"POST",{approved:true,previewId:"missing"})).status,422);
    assert.equal((await request(`/jobs/${id}/status`,"POST",{status:"Interview Scheduled",interviewTime:"2026-12-15T10:00:00+05:30",evidence:"HR confirmed"})).status,200);
    const after = await (await request("/workspace")).json();
    assert.equal(after.interviews[0].time,"2026-12-15T04:30:00.000Z");
    assert.equal(after.notifications[0].priority,"High");
    assert.equal((await request("/reports/master")).status,200);
  } finally {
    await new Promise<void>(resolve=>server.close(()=>resolve()));
    career.close?.();
    await rm(directory,{recursive:true,force:true});
  }
});
