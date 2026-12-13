import { randomUUID } from "node:crypto";
import { chromium, type Browser, type Page } from "playwright";
import { assessDestination, mapApplication, type Candidate } from "./careerLogic.js";

export type BrowserRule = { host: string; submit: string; confirmation: string; reference?: string };
type Session = { browser: Browser; page: Page; job: string; approval: string; expires: number; rule: BrowserRule; timer: NodeJS.Timeout; origin: string };
const sensitive = /captcha|recaptcha|hcaptcha|one.time (?:password|code)|\botp\b|social security|\baadhaar\b|bank account|credit card|payment details|criminal record|salary history/i;
const guarded = /captcha|recaptcha|hcaptcha|turnstile/i;

async function checkForm(page: Page) {
  const inputs = await page.locator("input:visible, select:visible, textarea:visible").evaluateAll(nodes=>nodes.map(node=>{
    const input=node as HTMLInputElement;
    const label = [...(input.labels ?? [])].map(x=>x.textContent).join(" ");
    return [input.type,label,input.name,input.placeholder,input.getAttribute("aria-label")].join(" ");
  }));
  const challenge = await page.locator("iframe:visible").evaluateAll(nodes=>nodes.map(node=>`${node.getAttribute("src")} ${node.getAttribute("title")}`));
  if (inputs.some(value=>sensitive.test(value) || /^(?:password|checkbox|radio)\s/.test(value)) || challenge.some(value=>guarded.test(value))) throw new Error("This form requires manual review for consent, sensitive fields or a challenge.");
}

export function createCareerBrowser(rules: BrowserRule[], headless = false) {
  const sessions = new Map<string,Session>();
  async function close(id: string) {
    const session = sessions.get(id);
    if (!session) return;
    sessions.delete(id);
    clearTimeout(session.timer);
    await session.browser.close().catch(()=>undefined);
  }
  return {
    supported: rules.map(rule=>rule.host),
    async preview(job: string, destination: string, companySite: string, candidate: Candidate, resume: { path: string; filename: string }, cover: string) {
      const assessed = assessDestination(destination, companySite);
      const url = new URL(assessed.url);
      const rule = rules.find(item=>item.host===url.hostname);
      if (!rule || assessed.suspicious || (!assessed.sameCompany && !assessed.knownAts)) throw new Error("This site requires manual application. No approved browser adapter matches it.");
      if (sessions.size >= 3) throw new Error("Close an existing application preview before starting another.");
      const browser = await chromium.launch({ headless });
      try {
        const context = await browser.newContext({ acceptDownloads: false, serviceWorkers: "block" });
        const page = await context.newPage();
        let redirected = false;
        await context.route("**/*", request=>{
          const item = request.request();
          const incoming = new URL(item.url());
          if (incoming.origin !== url.origin) {
            if (item.isNavigationRequest() && item.frame() === page.mainFrame()) redirected = true;
            return request.abort();
          }
          if (!/^(GET|HEAD|OPTIONS)$/.test(item.method())) return request.abort();
          return request.continue();
        });
        await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:20_000});
        if (redirected || new URL(page.url()).origin !== url.origin) throw new Error("Application redirected outside the approved origin.");
        await checkForm(page);
        const values = mapApplication(candidate);
        const mappings = [
          ["First name", /^first name\b/i, values.firstName],
          ["Last name", /^last name\b/i, values.lastName],
          ["Full name", /^(?:full )?name\b/i, values.fullName],
          ["Email", /^email\b/i, values.email],
          ["Phone", /^(?:phone|mobile)\b/i, values.phone],
          ["Location", /^location\b/i, values.location],
          ["Cover letter", /^cover letter\b/i, cover],
        ] as const;
        const filled: string[] = [];
        for (const [label,name,value] of mappings) {
          const input = page.getByRole("textbox",{name}).filter({visible:true});
          if (value && await input.count()===1 && await input.isEditable()) { await input.fill(value); filled.push(label); }
        }
        const attachment = page.locator('input[type="file"]').filter({visible:true});
        if (await attachment.count()!==1) throw new Error("No single resume upload field was found. Continue manually.");
        if (await page.locator(rule.submit).count()!==1) throw new Error("The configured submit control was not found. Continue manually.");
        if (await page.locator(rule.confirmation).first().isVisible()) throw new Error("The page already shows a confirmation. Continue manually.");
        const incomplete = await page.locator("input[required]:visible,textarea[required]:visible,select[required]:visible").evaluateAll(nodes=>nodes.flatMap(node=>{
          const element = node as HTMLInputElement;
          return !element.value && element.type !== "file" ? [element.labels?.[0]?.textContent || element.name || "Unlabeled field"] : [];
        }));
        if (incomplete.length) throw new Error(`Manual entry is needed for ${incomplete.join(", ")}.`);
        const id = randomUUID();
        const approval = randomUUID();
        const expires = Date.now()+10*60_000;
        const timer = setTimeout(()=>void close(id),10*60_000);
        timer.unref();
        sessions.set(id,{browser,page,job,approval,expires,rule,timer,origin:url.origin});
        return { id, approval, expires, url:page.url(), values, filled, resume:resume.filename, cover };
      } catch (error) { await browser.close().catch(()=>undefined); throw error; }
    },
    async submit(id: string, job: string, approval: string, resumePath: string) {
      const session=sessions.get(id);
      if (!session || session.job!==job || session.approval!==approval || session.expires<Date.now()) throw new Error("Preview expired or approval does not match.");
      session.approval="";
      try {
        const { page, rule } = session;
        if (new URL(page.url()).origin !== session.origin) throw new Error("The application destination changed.");
        await checkForm(page);
        const file = page.locator('input[type="file"]').filter({visible:true});
        if (await file.count()!==1 || await page.locator(rule.submit).count()!==1 || await page.locator(rule.confirmation).first().isVisible()) {
          throw new Error("The application form changed. Review the portal manually.");
        }
        const context = page.context();
        await context.unroute("**/*");
        await context.route("**/*", route=>new URL(route.request().url()).origin===session.origin ? route.continue() : route.abort());
        await file.setInputFiles(resumePath);
        await page.locator(rule.submit).click({timeout:10_000});
        await page.locator(rule.confirmation).first().waitFor({state:"visible",timeout:12_000});
        const evidence = (await page.locator(rule.confirmation).first().innerText()).trim();
        if (!evidence || new URL(page.url()).origin !== session.origin) throw new Error("No configured receipt was visible. Verify the result before retrying.");
        const reference = rule.reference ? await page.locator(rule.reference).first().textContent({timeout:2_000}).catch(()=>null) : null;
        return { evidence: evidence.slice(0,1000), reference:reference?.trim() || null, url:page.url() };
      } finally { await close(id); }
    }, close,
  };
}
