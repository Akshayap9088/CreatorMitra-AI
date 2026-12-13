import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { addBusinessDays, classifyReply, dayIst } from "./careerLogic.js";
import { now, type CareerStore } from "./careerStore.js";

const api = "https://gmail.googleapis.com/gmail/v1/users/me";
const readScope = "https://www.googleapis.com/auth/gmail.readonly";
const sendScope = "https://www.googleapis.com/auth/gmail.send";
type Part = { mimeType?: string; body?: {data?:string}; parts?: Part[]; headers?: Array<{ name: string; value: string }> };
type Mail = { id: string; threadId?: string; internalDate?: string; snippet?: string; payload?: Part };
const plainBodies = (part?: Part): string[] => part ? [...(part.mimeType==="text/plain"&&part.body?.data ? [Buffer.from(part.body.data,"base64url").toString("utf8")] : []),...(part.parts??[]).flatMap(plainBodies)] : [];

export function createCareerGmail(store: CareerStore, env: NodeJS.ProcessEnv, secret: string) {
  const configured = Boolean(env.CAREER_GOOGLE_CLIENT_ID && env.CAREER_GOOGLE_CLIENT_SECRET && env.CAREER_GOOGLE_REDIRECT_URI);
  const client = () => new OAuth2Client(env.CAREER_GOOGLE_CLIENT_ID,env.CAREER_GOOGLE_CLIENT_SECRET,env.CAREER_GOOGLE_REDIRECT_URI);
  const states = new Map<string,number>();
  const secretKey = createHash("sha256").update(`career-gmail:${secret}`).digest();
  function encrypt(token: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm",secretKey,iv);
    const bytes = Buffer.concat([cipher.update(token,"utf8"),cipher.final()]);
    return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString("base64url");
  }
  async function authenticated() {
    const row = store.get<{ encrypted_token: string }>("SELECT encrypted_token FROM connected_accounts WHERE provider='Gmail'");
    if (!configured || !row) throw new Error("Connect an authorized Gmail account first.");
    const bytes = Buffer.from(row.encrypted_token,"base64url");
    const decipher=createDecipheriv("aes-256-gcm",secretKey,bytes.subarray(0,12));
    decipher.setAuthTag(bytes.subarray(12,28));
    const oauth=client();
    oauth.setCredentials({refresh_token:Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString("utf8")});
    return oauth;
  }
  return {
    configured,
    authorizationUrl() {
      if (!configured) throw new Error("Configure this app’s Gmail OAuth client on the server.");
      const state=randomBytes(24).toString("base64url");
      for (const [id,expiry] of states) if(expiry<Date.now()) states.delete(id);
      states.set(state,Date.now()+10*60_000);
      return client().generateAuthUrl({access_type:"offline",prompt:"consent",state,scope:[readScope,sendScope]});
    },
    async connect(state: string, code: string) {
      const expiry=states.get(state);
      states.delete(state);
      if (!expiry || expiry<Date.now() || !code) throw new Error("OAuth request expired or was declined.");
      const oauth=client();
      const {tokens}=await oauth.getToken(code);
      if (!tokens.refresh_token || ![readScope,sendScope].every(scope=>tokens.scope?.split(" ").includes(scope))) throw new Error("The authorized account did not grant the required Gmail permissions.");
      oauth.setCredentials(tokens);
      const {data} = await oauth.request<{emailAddress:string}>({url:`${api}/profile`,timeout:12000,retry:false});
      const expected=env.CAREER_GMAIL_ADDRESS?.trim().toLowerCase();
      if (expected && data.emailAddress.toLowerCase()!==expected) throw new Error("Authorize the configured Gmail address.");
      const previous=store.get<{email:string}>("SELECT email FROM connected_accounts WHERE provider='Gmail'");
      if (previous && previous.email.toLowerCase()!==data.emailAddress.toLowerCase()) throw new Error("Reconnect the same Gmail mailbox for this workspace.");
      store.run("INSERT INTO connected_accounts VALUES('Gmail',?,?,?) ON CONFLICT(provider) DO UPDATE SET email=excluded.email,encrypted_token=excluded.encrypted_token,updated=excluded.updated", data.emailAddress,encrypt(tokens.refresh_token),now());
    },
    async sync() {
      const oauth=await authenticated();
      const after=Math.floor((Date.now()-7*86400_000)/1000);
      const query=`after:${after} -in:sent -in:drafts -in:spam -in:trash {recruiter interview application assessment shortlisted hiring from:linkedin.com}`;
      let pageToken: string | undefined;
      let newMessages=0;
      do {
        const {data}=await oauth.request<{messages?: Array<{id:string}>;nextPageToken?:string}>({url:`${api}/messages`,params:{q:query,maxResults:50,pageToken},timeout:12000,retry:false});
        for (const item of data.messages ?? []) {
          if (store.get("SELECT id FROM email_messages WHERE external_id=?",`gmail:${item.id}`)) continue;
          const {data:mail}=await oauth.request<Mail>({url:`${api}/messages/${encodeURIComponent(item.id)}`,params:{format:"full"},timeout:12000,retry:false});
          const header=(name:string)=>mail.payload?.headers?.find(h=>h.name.toLowerCase()===name)?.value ?? "";
          const subject=header("subject");
          const sender=header("from").match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]?.toLowerCase() ?? "";
          const body=plainBodies(mail.payload).join("\n").slice(0,24_000);
          const snippet=mail.snippet ?? "";
          const stamp=mail.internalDate && Number.isFinite(Number(mail.internalDate)) ? new Date(Number(mail.internalDate)).toISOString() : null;
          const linked=mail.threadId && store.get<{ application_id: string }>("SELECT application_id FROM email_messages WHERE thread_id=? AND application_id IS NOT NULL LIMIT 1",mail.threadId);
          const contact=store.all<{ id:string; title:string }>(`SELECT a.id,json_extract(j.detail,'$.title') title FROM hr_contacts h JOIN job_requirements j ON j.id=h.job_id JOIN applications a ON a.job_id=j.id WHERE h.approved=1 AND lower(h.email)=?`,sender).filter(row=>subject.toLowerCase().includes(row.title.toLowerCase()));
          const application=linked ? linked.application_id : contact.length===1 ? contact[0].id : null;
          const linkedIn=/@linkedin\.com$/i.test(sender);
          const detected=classifyReply(subject,body||snippet);
          const conditional=/\b(?:if|once) you (?:are|have been) shortlisted\b|\bif your interview\b/i.test(body);
          const confirmed=Boolean(application && body && !conditional && !linkedIn && sender);
          const interviewStamp=detected==="Interview Scheduled" ? body.match(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})\b/i)?.[0] : undefined;
          const interviewTime=interviewStamp&&Number.isFinite(Date.parse(interviewStamp)) ? new Date(interviewStamp).toISOString() : null;
          const kind=detected==="Interview Scheduled"&&!interviewTime ? "Interview invitation" : detected;
          const status=linkedIn ? "LinkedIn notification" : confirmed ? kind : `Review · ${kind}`;
          store.transaction(()=>{
            const inserted=store.run("INSERT OR IGNORE INTO email_messages VALUES(?,?,?,?,?,?,?,?,?,?,?)",randomUUID(),`gmail:${item.id}`,application,"in",sender,subject,body||snippet,status,mail.threadId??null,stamp,now());
            if (!inserted.changes) return;
            if (application && !linkedIn) store.run("UPDATE email_followups SET status='Stopped' WHERE application_id=? AND status='Pending'",application);
            if (application && confirmed) {
              const evidence=`Gmail ${item.id} · ${subject} · ${sender}`;
              store.event(application,kind,evidence);
              if (interviewTime) store.run("INSERT OR IGNORE INTO interview_records VALUES(?,?,?,?)",randomUUID(),application,interviewTime,evidence);
              if (["Resume Shortlisted","Interview Scheduled","Assessment Received"].includes(detected)) {
                const title=detected==="Resume Shortlisted" ? "Recruiter confirmed your shortlist" : kind;
                store.run("INSERT OR IGNORE INTO notifications VALUES(?,?,?,?,?)",randomUUID(),application,"High",`${title}\n${subject}\n${sender}\nGmail message ${item.id}`,stamp??now());
              }
            }
          });
          newMessages++;
        }
        pageToken=data.nextPageToken;
      } while (pageToken);
      return newMessages;
    },
    async send(to: string, subject: string, body: string, attachment: {filename:string;bytes:Buffer}) {
      if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(to)) throw new Error("Use one verified email recipient.");
      const gmail=await authenticated();
      const boundary=`career-${randomBytes(12).toString("hex")}`;
      const encoded=(s:string)=>Buffer.from(s).toString("base64");
      const wrapped=(bytes:Buffer)=>bytes.toString("base64").match(/.{1,76}/g)?.join("\r\n")??"";
      const filename=attachment.filename.replace(/[^a-zA-Z0-9._ -]/g,"_");
      const mime=[`To: ${to}`,`Subject: =?UTF-8?B?${encoded(subject)}?=`,"MIME-Version: 1.0",`Content-Type: multipart/mixed; boundary="${boundary}"`,"",`--${boundary}`,"Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",wrapped(Buffer.from(body)),`--${boundary}`,`Content-Type: application/octet-stream; name="${filename}"`,`Content-Disposition: attachment; filename="${filename}"`,"Content-Transfer-Encoding: base64","",wrapped(attachment.bytes),`--${boundary}--`,""].join("\r\n");
      const {data}=await gmail.request<Mail>({url:`${api}/messages/send`,method:"POST",data:{raw:Buffer.from(mime).toString("base64url")},timeout:15000,retry:false});
      if (!data.id) throw new Error("Gmail did not return a message ID. Check Sent before retrying.");
      return data;
    },
  };
}

export function scheduleFollowup(store: CareerStore, application: string, step: number) {
  if (step >= 2) return;
  store.run("INSERT OR IGNORE INTO email_followups VALUES(?,?,?,?,'Pending')",randomUUID(),application,step+1,addBusinessDays(dayIst(),step===0?3:5));
}
