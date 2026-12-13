import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import path from "node:path";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { assessDestination, createDraft, dayIst, mapApplication, parsePost, parseResume, statuses, type Candidate, type Post } from "./careerLogic.js";
import { CareerStore, now } from "./careerStore.js";
import { careerWorkbook, extractDocument, posterCodes } from "./careerFiles.js";
import { analyzePost, discoverSource } from "./careerSources.js";
import { createCareerBrowser, type BrowserRule } from "./careerBrowser.js";
import { createCareerGmail, scheduleFollowup } from "./careerGmail.js";

const upload = multer({ storage:multer.memoryStorage(),limits:{fileSize:12*1024*1024,files:1,fields:5} }).single("file");
const digest=(value:string|Buffer)=>createHash("sha256").update(value).digest();
const field=(value:unknown,max=500)=>typeof value==="string" ? value.trim().slice(0,max) : "";
const array=(value:unknown)=>Array.isArray(value) ? value.map(item=>field(item)).filter(Boolean).slice(0,100) : [];
const date=(value:unknown)=>typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toJSON()?.slice(0,10)===value ? value : "";
const email=/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i;
const route=(action:(req:Request,res:Response)=>unknown)=>(req:Request,res:Response,next:NextFunction)=>{void Promise.resolve().then(()=>action(req,res)).catch(next);};
type Resume = {id:string;filename:string;path:string;hash:string;created:string};
type Outgoing = {id:string;application_id:string;email:string;subject:string;body:string;status:string;direction:string};
type BrowserPreview = { engineId:string; browserApproval:string; jobId:string; resumeId:string; expires:number };

function validatedProfile(value:Record<string,unknown>): Candidate {
  const name=field(value.name,160),address=field(value.email).toLowerCase();
  if (!name || (address && !email.test(address))) throw new Error("Enter a candidate name and a valid email address.");
  const years=typeof value.years==="number" && Number.isFinite(value.years) && value.years>=0 && value.years<=70 ? value.years : null;
  return {name,email:address,phone:field(value.phone,40),location:field(value.location),education:array(value.education),employment:array(value.employment),internship:array(value.internship),skills:array(value.skills),projects:array(value.projects),certifications:array(value.certifications),years};
}

export async function createCareerRouter(directory: string, env: NodeJS.ProcessEnv = process.env) {
  const router=express.Router();
  const token=env.CAREER_TOKEN?.trim() ?? "";
  if (token.length<32) {
    router.use((_req,res)=>res.status(503).json({error:"Set a private CAREER_TOKEN of at least 32 characters on the server."}));
    return {router};
  }
  const {DatabaseSync}=await import("node:sqlite");
  await mkdir(directory,{recursive:true,mode:0o700});
  const store=new CareerStore(new DatabaseSync(path.join(directory,"career.sqlite")));
  const gmail=createCareerGmail(store,env,token);
  const rawRules=JSON.parse(env.CAREER_BROWSER_RULES || "[]") as BrowserRule[];
  if (!Array.isArray(rawRules) || rawRules.some(rule=>!rule.host||!rule.submit||!rule.confirmation)) throw new Error("CAREER_BROWSER_RULES must contain host, submit and confirmation properties.");
  const browser=createCareerBrowser(rawRules,env.CAREER_BROWSER_HEADLESS==="true");
  const previews=new Map<string,BrowserPreview>();
  const ongoing=new Set<string>();
  const failures=new Map<string,{count:number;until:number}>();
  const activeResume=()=>store.get<Resume>("SELECT * FROM resumes ORDER BY created DESC,rowid DESC LIMIT 1");
  const lookup=(req:Request)=>{
    const job=store.job(String(req.params.id));
    if (!job) throw new Error("Requirement not found.");
    return job;
  };
  const candidate=()=>{
    const profile=store.profile();
    if (!profile) throw new Error("Upload or enter a resume profile first.");
    return profile;
  };
  const expireJobs=()=>store.transaction(()=>{
    const expired=store.all<{id:string}>(`SELECT id FROM job_requirements WHERE state<>'Closed'
      AND json_extract(detail,'$.deadline')<>'' AND json_extract(detail,'$.deadline')<?`,dayIst());
    for(const job of expired){
      store.run("UPDATE job_requirements SET state='Closed',updated=? WHERE id=?",now(),job.id);
      const application=store.get<{id:string}>("SELECT id FROM applications WHERE job_id=?",job.id);
      if(application){
        store.event(application.id,"Vacancy expired","The application deadline elapsed.");
        store.run("UPDATE email_followups SET status='Stopped' WHERE application_id=? AND status='Pending'",application.id);
      }
    }
    return expired.length;
  });
  expireJobs();

  router.get("/gmail/callback",route(async(req,res)=>{
    try { await gmail.connect(field(req.query.state),field(req.query.code,2000)); res.type("text").send("Gmail connected. Return to the Career workspace."); }
    catch { res.status(400).type("text").send("Gmail authorization failed or expired. Start a new connection from Career Settings."); }
  }));
  router.use((req,res,next)=>{
    res.set("Cache-Control","no-store");
    res.set("X-Content-Type-Options","nosniff");
    const auth=req.get("Authorization")??"";
    if (!auth.startsWith("Bearer ") || !timingSafeEqual(digest(token),digest(auth.slice(7)))) {
      const ip=req.ip??"unknown";
      const now=Date.now();
      const prior=failures.get(ip);
      const attempts=prior && prior.until>now ? prior : {count:0,until:now+60_000};
      if (attempts.count>=12) {
        res.set("Retry-After",String(Math.ceil((attempts.until-now)/1000))).status(429).json({error:"Try again in a minute."});
        return;
      }
      attempts.count++;
      if (failures.size>=1024) for(const [address,record] of failures) if(record.until<=now)failures.delete(address);
      if(failures.size<1024||failures.has(ip))failures.set(ip,attempts);
      res.status(401).json({error:"Enter the Career workspace access code."});
      return;
    }
    next();
  });
  router.use(express.json({limit:"160kb"}));

  router.get("/workspace",(_req,res)=>{
    res.json({profile:store.profile(),resume:activeResume()?.filename??null,jobs:store.jobs(),
      sources:store.all("SELECT id,kind,identifier,company FROM job_sources WHERE enabled=1 ORDER BY company"),
      applications:store.all("SELECT a.*,EXISTS(SELECT 1 FROM application_events e WHERE e.application_id=a.id AND e.kind='Application Submitted') submitted,EXISTS(SELECT 1 FROM application_events e WHERE e.application_id=a.id AND e.kind='Resume Shortlisted') shortlisted FROM applications a ORDER BY updated DESC"),
      mail:store.all("SELECT m.id,m.external_id,m.application_id,m.direction,m.email,m.subject,m.body,m.status,m.thread_id,m.timestamp,m.created,r.filename FROM email_messages m LEFT JOIN application_documents d ON d.id=m.id LEFT JOIN resumes r ON r.id=d.resume_id ORDER BY COALESCE(m.timestamp,m.created) DESC LIMIT 150"),
      contacts:store.all("SELECT * FROM hr_contacts ORDER BY approved DESC, email"),
      followups:store.all("SELECT * FROM email_followups ORDER BY due"),
      interviews:store.all("SELECT * FROM interview_records ORDER BY time"),
      notifications:store.all("SELECT * FROM notifications ORDER BY created DESC LIMIT 30"),
      logs:store.all("SELECT task,day,status,detail FROM automation_logs ORDER BY created DESC LIMIT 20"),
      gmail:store.get("SELECT email,updated FROM connected_accounts WHERE provider='Gmail'")??null,
      googleConfigured:gmail.configured,aiConfigured:Boolean(env.OPENAI_API_KEY),browserHosts:browser.supported,scheduler:env.CAREER_SCHEDULER==="true"});
  });

  router.put("/profile",route((req,res)=>{const profile=validatedProfile(req.body??{});store.transaction(()=>store.saveProfile(profile));res.json({profile});}));
  router.post("/resumes",upload,route(async(req,res)=>{
    const file=req.file;
    if (!file) throw new Error("Select a resume file.");
    const ext=path.extname(file.originalname).toLowerCase();
    const extracted=await extractDocument(file.buffer,ext);
    if (extracted.length<20) throw new Error("No readable resume text found. Use a text-based PDF, DOCX or DOC.");
    const profile=parseResume(extracted);
    const id=randomUUID(),hash=digest(file.buffer).toString("hex");
    const previous=store.get<Resume>("SELECT * FROM resumes WHERE hash=?",hash);
    const storage=previous?.path??path.join(directory,`${id}${ext}`);
    if (!previous) await writeFile(storage,file.buffer,{flag:"wx",mode:0o600});
    store.transaction(()=>{
      store.saveProfile(profile);
      if (previous) store.run("UPDATE resumes SET created=? WHERE id=?",now(),previous.id);
      else store.run("INSERT INTO resumes VALUES(?,1,?,?,?,?)",id,path.basename(file.originalname),storage,hash,now());
    });
    res.json({profile,filename:activeResume()?.filename});
  }));
  router.post("/analyze",upload,route(async(req,res)=>{
    const input=req.file;
    const ext=input?path.extname(input.originalname).toLowerCase():"";
    const supplied=field(req.body?.text,32_000);
    const picture=input&&[".png",".jpg",".jpeg"].includes(ext);
    const text=input&&!picture?`${supplied}\n${await extractDocument(input.buffer,ext)}`.slice(0,32_000).trim():supplied;
    if (!text && !picture) throw new Error("Enter a recruitment post or upload a file.");
    const image=picture&&input?`data:image/${ext===".png"?"png":"jpeg"};base64,${input.buffer.toString("base64")}`:undefined;
    const result=await analyzePost(text,image);
    if (input && (ext===".pdf" || picture)) result.post.qr=(await posterCodes(input.buffer)).length>0;
    res.json(result);
  }));
  router.post("/qr",upload,route(async(req,res)=>{
    const file=req.file;
    if (!file) throw new Error("Upload a QR poster.");
    const codes=await posterCodes(file.buffer);
    const result=codes.map(raw=>{
      let assessment;
      try { assessment=assessDestination(raw,field(req.body.companySite)); }
      catch { assessment={url:null,suspicious:true,needsReview:true}; }
      store.run("INSERT INTO qr_scans VALUES(?,?,?,?,?)",randomUUID(),path.basename(file.originalname),raw,JSON.stringify(assessment),now());
      return assessment;
    });
    res.json({found:codes.length,results:result});
  }));
  router.post("/jobs",route((req,res)=>{
    const body=req.body??{};
    const post={...parsePost(field(body.description,32_000))};
    for (const key of ["company","title","city","experience","salary","sourceUrl","applyUrl","companySite","email","contact","eligibility","source"] as const) if(typeof body[key]==="string") post[key]=field(body[key],key.endsWith("Url")?2000:500);
    if (post.email && !email.test(post.email)) throw new Error("Enter a valid single contact email.");
    if (post.companySite) post.companySite=assessDestination(post.companySite).url;
    post.skills=array(body.skills).length?array(body.skills):post.skills;
    post.posted=date(body.posted)||post.posted; post.deadline=date(body.deadline)||post.deadline;
    post.qr=body.qr===true||post.qr;
    for(const url of [post.sourceUrl,post.applyUrl].filter(Boolean)) if(assessDestination(url).suspicious) throw new Error("This link needs manual verification before import.");
    res.json(store.transaction(()=>store.import(post)));
  }));
  router.patch("/jobs/:id/verification",route((req,res)=>{
    const job=lookup(req);
    const state=field(req.body.state),evidence=field(req.body.evidence,2000);
    if (!["Active","Closed","Suspicious","Unverified"].includes(state) || !evidence) throw new Error("Choose a verification status and cite evidence.");
    if (state==="Active" && (!job.sourceUrl || !job.applyUrl || assessDestination(job.applyUrl,job.companySite).suspicious)) throw new Error("A public original posting and safe application URL are required.");
    store.transaction(()=>{
      store.run("UPDATE job_requirements SET state=?,verified_at=?,updated=? WHERE id=?",state,now(),now(),job.id);
      const application=store.application(job.id);
      store.event(application.id,"Verification",`${state} · ${evidence}`);
      if (state==="Closed") store.run("UPDATE email_followups SET status='Stopped' WHERE application_id=? AND status='Pending'",application.id);
    });
    res.json({ok:true});
  }));
  router.post("/jobs/:id/contact",route((req,res)=>{
    const job=lookup(req),address=field(req.body.email).toLowerCase(),evidence=assessDestination(field(req.body.evidence,2000));
    const fromCompany=Boolean(job.companySite && assessDestination(evidence.url,job.companySite).sameCompany);
    const fromPost=evidence.url===job.sourceUrl || evidence.url===job.applyUrl;
    if (!email.test(address)||evidence.suspicious||(!fromCompany&&!fromPost)||req.body.approved!==true) throw new Error("Confirm the published recruitment address on the company domain or original vacancy.");
    store.transaction(()=>{
      const name=field(req.body.name);
      const recruiter=name?randomUUID():null;
      if (recruiter) store.run("INSERT INTO recruiters VALUES(?,?,?)",recruiter,job.company.trim().replace(/\s+/g," ").toLowerCase(),name);
      store.run("INSERT INTO hr_contacts VALUES(?,?,?,?,1) ON CONFLICT(job_id,email) DO UPDATE SET evidence=excluded.evidence,recruiter_id=excluded.recruiter_id,approved=1",job.id,address,recruiter,evidence.url);
      store.event(store.application(job.id).id,"Recruitment contact verified",`${address} · ${evidence.url}`);
    });
    res.json({ok:true});
  }));
  router.post("/jobs/:id/status",route((req,res)=>{
    const job=lookup(req),status=field(req.body.status),evidence=field(req.body.evidence,2000),reference=field(req.body.reference);
    if (!(statuses as readonly string[]).includes(status)||!evidence) throw new Error("Choose a recorded status and enter evidence.");
    if (status==="Email Sent") throw new Error("The Gmail send receipt records this status.");
    const interviewTime=field(req.body.interviewTime);
    if (interviewTime && (!/[+-]\d\d:\d\d$|Z$/i.test(interviewTime)||!Number.isFinite(Date.parse(interviewTime)))) throw new Error("Use an interview timestamp with an explicit timezone offset.");
    store.transaction(()=>{
      const application=store.application(job.id);
      if (!store.get("SELECT id FROM application_events WHERE application_id=? AND kind=? AND detail=?",application.id,status,evidence)) store.event(application.id,status,evidence,reference||null);
      if (["HR Replied","Rejected","Interview Scheduled","Resume Shortlisted","Selected","Job Closed"].includes(status)) store.run("UPDATE email_followups SET status='Stopped' WHERE application_id=? AND status='Pending'",application.id);
      if (status==="Job Closed") store.run("UPDATE job_requirements SET state='Closed',updated=? WHERE id=?",now(),job.id);
      if (status==="Interview Scheduled") {
        const when=interviewTime?new Date(interviewTime).toISOString():null;
        if (!store.get("SELECT id FROM interview_records WHERE application_id=? AND time IS ? AND details=?",application.id,when,evidence)) store.run("INSERT OR IGNORE INTO interview_records VALUES(?,?,?,?)",randomUUID(),application.id,when,evidence);
      }
      if (["Resume Shortlisted","Interview Scheduled","Assessment Received"].includes(status)) store.run("INSERT OR IGNORE INTO notifications VALUES(?,?,?,?,?)",randomUUID(),application.id,"High",`${status} · ${job.company} · ${job.title}\n${evidence}`,now());
    });
    res.json({ok:true});
  }));

  router.get("/jobs/:id/prepare",route((req,res)=>{
    const job=lookup(req),profile=candidate(),resume=activeResume();
    res.json({...createDraft(profile,job),fields:mapApplication(profile),filename:resume?.filename??null,url:job.applyUrl,verification:job.state});
  }));
  router.post("/jobs/:id/browser-preview",route(async(req,res)=>{
    const job=lookup(req),resume=activeResume();
    if (job.state!=="Active"||!resume||req.body.openExternal!==true) throw new Error("An active verified vacancy, approved external preview and a resume are required.");
    const prior=store.get("SELECT e.id FROM application_events e JOIN applications a ON a.id=e.application_id WHERE a.job_id=? AND e.kind IN ('Application Submitted','Submission awaiting confirmation','Submission unconfirmed')",job.id);
    if (prior) throw new Error("This vacancy has an existing application attempt. Verify it manually before using another channel.");
    const id=randomUUID(),profile=candidate(),cover=field(req.body.cover,10_000)||createDraft(profile,job).body;
    for(const [key,preview] of previews) if(preview.expires<Date.now()) previews.delete(key);
    const preview=await browser.preview(job.id,job.applyUrl,job.companySite,profile,resume,cover);
    previews.set(id,{engineId:preview.id,browserApproval:preview.approval,jobId:job.id,resumeId:resume.id,expires:preview.expires});
    store.transaction(()=>{
      const application=store.application(job.id);
      store.run("INSERT INTO application_documents VALUES(?,?,?,?,?)",id,application.id,resume.id,JSON.stringify({cover,fields:preview.values,url:preview.url}),now());
      store.event(application.id,"Pending User Approval",`Browser preview ${id} at ${preview.url}`);
    });
    res.json({id,url:preview.url,values:preview.values,filled:preview.filled,resume:preview.resume,cover,expires:preview.expires});
  }));
  router.post("/jobs/:id/browser-submit",route(async(req,res)=>{
    const job=lookup(req),id=field(req.body.previewId),preview=previews.get(id);
    if (req.body.approved!==true||!preview||preview.jobId!==job.id||preview.expires<Date.now()||job.state!=="Active") throw new Error("Approve a current browser preview for this job.");
    const resume=store.get<Resume>("SELECT * FROM resumes WHERE id=?",preview.resumeId)!;
    const application=store.transaction(()=>{
      const a=store.application(job.id);
      if (store.get("SELECT id FROM application_events WHERE application_id=? AND kind IN ('Application Submitted','Submission awaiting confirmation','Submission unconfirmed')",a.id)) throw new Error("An application attempt already exists. Check the employer portal.");
      store.event(a.id,"Submission awaiting confirmation",`Approved preview ${id}`);
      return a;
    });
    previews.delete(id);
    try {
      const receipt=await browser.submit(preview.engineId,job.id,preview.browserApproval,resume.path);
      store.event(application.id,"Application Submitted",`${receipt.url} · ${receipt.evidence}`,receipt.reference);
      res.json(receipt);
    } catch (error) { store.event(application.id,"Submission unconfirmed",`Preview ${id}. Check the employer portal before retrying.`); throw error; }
  }));

  router.get("/gmail/connect",route((_req,res)=>res.json({url:gmail.authorizationUrl()})));
  router.post("/gmail/sync",route(async(_req,res)=>res.json({newMessages:await syncMail()})));
  router.post("/gmail/notifications/:id/import",route((req,res)=>{
    const message=store.get<{subject:string;body:string;status:string}>("SELECT subject,body,status FROM email_messages WHERE id=?",String(req.params.id));
    if (!message || message.status!=="LinkedIn notification") throw new Error("Choose an authorized LinkedIn notification.");
    res.json({post:{...parsePost(`${message.subject}\n${message.body}`),source:"LinkedIn Gmail notification"}});
  }));
  router.post("/jobs/:id/email-draft",route((req,res)=>{
    const job=lookup(req),profile=candidate(),resume=activeResume(),recipient=field(req.body.recipient).toLowerCase();
    if (!resume || job.state!=="Active" || !store.get("SELECT 1 FROM hr_contacts WHERE job_id=? AND lower(email)=? AND approved=1",job.id,recipient)) throw new Error("An active vacancy, verified recruiting recipient and resume are required.");
    const step=req.body.step===1||req.body.step===2?req.body.step:0;
    const draft=createDraft(profile,job);
    const application=store.application(job.id);
    if (step && !store.get("SELECT id FROM email_followups WHERE application_id=? AND step=? AND due<=? AND status='Pending'",application.id,step,dayIst())) throw new Error("This follow-up is not due or has already stopped.");
    if (step) { draft.subject=`Follow-up ${step} · ${draft.subject}`; draft.body=`Dear Hiring Team,\n\nI am following up on my application for ${job.title} at ${job.company}. I remain interested in the role and would be happy to provide any additional information.\n\nBest regards,\n${profile.name}`; }
    const id=randomUUID();
    store.transaction(()=>{
      if (store.get("SELECT id FROM email_messages WHERE application_id=? AND direction='out' AND subject=?",application.id,draft.subject)) throw new Error("An outreach draft or send attempt already exists for this application and step.");
      store.run("INSERT INTO email_messages VALUES(?,NULL,?,'out',?,?,?,'Awaiting approval',NULL,NULL,?)",id,application.id,recipient,draft.subject,field(req.body.body,10_000)||draft.body,now());
      store.run("INSERT INTO application_documents VALUES(?,?,?,?,?)",id,application.id,resume.id,JSON.stringify({email:recipient,step}),now());
      store.event(application.id,"Email draft",`Draft ${id} for ${recipient}`);
    });
    res.json({id,attachment:resume.filename});
  }));
  router.post("/emails/:id/send",route(async(req,res)=>{
    const id=String(req.params.id);
    if (req.body.approved!==true) throw new Error("This exact draft requires approval.");
    const row=store.get<Outgoing>("SELECT * FROM email_messages WHERE id=? AND direction='out'",id);
    if (!row||row.status!=="Awaiting approval") throw new Error("This draft is unavailable or was already processed.");
    if (!store.get("SELECT provider FROM connected_accounts WHERE provider='Gmail'")) throw new Error("Connect the intended Gmail account before approving this draft.");
    const document=store.get<{resume_id:string;draft:string}>("SELECT resume_id,draft FROM application_documents WHERE id=?",id)!;
    const resume=store.get<Resume>("SELECT * FROM resumes WHERE id=?",document.resume_id)!;
    const bytes=await readFile(resume.path);
    const step=(JSON.parse(document.draft) as {step:number}).step;
    store.transaction(()=>{
      const app=store.get<{job_id:string;status:string}>("SELECT job_id,status FROM applications WHERE id=?",row.application_id)!;
      const job=store.job(app.job_id);
      if (!job || job.state!=="Active" || !store.get("SELECT 1 FROM hr_contacts WHERE job_id=? AND email=? AND approved=1",job.id,row.email) || ["Rejected","Selected","Interview Scheduled","Resume Shortlisted","HR Replied"].includes(app.status)) throw new Error("The vacancy or contact no longer qualifies for outreach.");
      if (step&&!store.get("SELECT id FROM email_followups WHERE application_id=? AND step=? AND due<=? AND status='Pending'",row.application_id,step,dayIst())) throw new Error("This follow-up is no longer eligible.");
      if (!store.run("UPDATE email_messages SET status='Sending' WHERE id=? AND status='Awaiting approval'",id).changes) throw new Error("The draft was already approved.");
      store.event(row.application_id,"Email approved",`Draft ${id} to ${row.email}`);
    });
    try {
      const result=await gmail.send(row.email,row.subject,row.body,{filename:resume.filename,bytes});
      store.transaction(()=>{
        store.run("UPDATE email_messages SET status='Sent',external_id=?,thread_id=?,timestamp=? WHERE id=?",`gmail:${result.id}`,result.threadId??null,now(),id);
        store.event(row.application_id,"Email Sent",`Gmail ${result.id} to ${row.email}`);
        if(step)store.run("UPDATE email_followups SET status='Sent' WHERE application_id=? AND step=?",row.application_id,step);
        scheduleFollowup(store,row.application_id,step);
      });
      res.json({sent:true,id:result.id});
    } catch(error){store.run("UPDATE email_messages SET status='Delivery unconfirmed' WHERE id=?",id);throw error;}
  }));

  router.post("/sources",route((req,res)=>{
    const kind=field(req.body.kind),identifier=field(req.body.identifier),company=field(req.body.company);
    if (!["Greenhouse","Lever"].includes(kind)||!/^[\w-]{1,70}$/.test(identifier)||!company) throw new Error("Enter a company, supported ATS and public board identifier.");
    store.run("INSERT INTO job_sources VALUES(?,?,?,?,1) ON CONFLICT(kind,identifier) DO UPDATE SET company=excluded.company,enabled=1",randomUUID(),kind,identifier,company);
    res.json({ok:true});
  }));
  async function discover() {
    const sources=store.all<{kind:string;identifier:string;company:string}>("SELECT kind,identifier,company FROM job_sources WHERE enabled=1");
    const failures:string[]=sources.length ? [] : ["No public ATS boards configured."];
    let imported=0;
    for (const source of sources) {
      try {
        const result=await discoverSource(source);
        store.transaction(()=>{
          for (const vacancy of result.vacancies) if (!store.import(vacancy).duplicate) imported++;
          for (const previous of store.jobs().filter(job=>job.sourceBoard===source.identifier&&job.source===source.kind&&job.state==="Active")) {
            if (!result.activeUrls.has(previous.sourceUrl)) {
              store.run("UPDATE job_requirements SET state='Closed',updated=? WHERE id=?",now(),previous.id);
              const a=store.get<{id:string}>("SELECT id FROM applications WHERE job_id=?",previous.id);
              if (a) { store.event(a.id,"Verification","The vacancy was removed from its configured ATS board.");store.run("UPDATE email_followups SET status='Stopped' WHERE application_id=? AND status='Pending'",a.id); }
            }
          }
        });
      } catch (error) { failures.push(`${source.company}: ${error instanceof Error ? error.message : "Discovery failed"}`); }
    }
    return { imported, sources:sources.length, failures };
  }
  async function syncMail() {
    if(ongoing.has("gmail")) throw new Error("Gmail sync is already running.");
    ongoing.add("gmail");
    try { return await gmail.sync(); } finally { ongoing.delete("gmail"); }
  }
  router.post("/discovery/run",route(async(_req,res)=>{if(ongoing.has("discovery"))throw new Error("Discovery already running.");ongoing.add("discovery");try{res.json(await discover());}finally{ongoing.delete("discovery");}}));
  router.get("/reports/:day",route(async(req,res)=>{
    const requested=String(req.params.day);
    const day=requested==="master"?undefined:date(requested);
    if (day==="") throw new Error("Use YYYY-MM-DD or master.");
    const filename=day?`Akshay_Daily_Job_Report_${day.split("-").reverse().join("_")}.xlsx`:"Akshay_Master_Career_Tracker.xlsx";
    const contents=await careerWorkbook(store,day);
    res.set("Content-Disposition",`attachment; filename="${filename}"`).type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").send(contents);
  }));

  let timer: NodeJS.Timeout | undefined;
  if(env.CAREER_SCHEDULER==="true"){
    store.run("UPDATE automation_logs SET status='Interrupted',detail='The server stopped during this run.' WHERE status='Running'");
    const run=async(task:string,day:string,action:()=>Promise<unknown>)=>{
      if(ongoing.has(task))return;
      const id=randomUUID();
      const inserted=store.run("INSERT OR IGNORE INTO automation_logs VALUES(?,?,?,'Running','',?)",id,task,day,now());
      if(!inserted.changes && !store.run("UPDATE automation_logs SET id=?,status='Running',detail='',created=? WHERE task=? AND day=? AND status='Interrupted'",id,now(),task,day).changes)return;
      ongoing.add(task);
      try{ const result=await action(); store.run("UPDATE automation_logs SET status=?,detail=? WHERE id=?",typeof result==="object"&&result&&"failures" in result&&Array.isArray(result.failures)&&result.failures.length?"Needs review":"Completed",JSON.stringify(result),id); }
      catch(error){store.run("UPDATE automation_logs SET status='Failed',detail=? WHERE id=?",error instanceof Error?error.message:"Unknown error",id);}
      finally{ongoing.delete(task);}
    };
    const tick=async()=>{
      const day=dayIst();
      const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",hourCycle:"h23"}).format(new Date()));
      await run("expiry",day,async()=>({closed:expireJobs()}));
      if(hour>=1) await run("discovery",day,discover);
      if(store.get("SELECT provider FROM connected_accounts WHERE provider='Gmail'")) await run("Gmail inbox",`${day} ${hour}`,syncMail);
      if(hour>=8) await run("reports",day,async()=>{
        const daily=await careerWorkbook(store,day),master=await careerWorkbook(store);
        await writeFile(path.join(directory,`Akshay_Daily_Job_Report_${day.split("-").reverse().join("_")}.xlsx`),daily,{mode:0o600});
        await writeFile(path.join(directory,"Akshay_Master_Career_Tracker.xlsx"),master,{mode:0o600});
        return "Excel workbooks saved";
      });
    };
    timer=setInterval(()=>void tick().catch(()=>console.error("Career scheduler failed.")),60_000);
    timer.unref();
  }
  router.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{
    const message=error instanceof Error?error.message:"Career request failed.";
    res.status(error instanceof multer.MulterError?413:422).json({error:message.includes(directory)?"The local Career workspace could not access this file.":message});
  });
  return {router, close: () => { clearInterval(timer); store.db.close(); }};
}
