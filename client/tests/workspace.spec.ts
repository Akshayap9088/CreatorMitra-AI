import { expect, test } from "@playwright/test";
import { join } from "node:path";

const storageKey = "creatormitra-calendar-v1";
const drafts = [
  { id: "satara", profile: "Satara Bloggers", title: "राजगड सफर", date: "2026-12-07", status: "मसुदा" },
  { id: "satara-latin", profile: "Satara Bloggers", title: "Kaas Plateau", date: "2026-12-06", status: "नियोजित" },
  { id: "puneri", profile: "Puneri Khaugalli", title: "पुणेरी मिसळ", date: "2026-12-07", status: "प्रकाशित" },
];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("Marathi and English typing produce a saved draft", async ({ page }, info) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.getByRole("button", { name: "माझा content तयार करा" }).click();
  const studio = page.getByRole("dialog", { name: "AI स्टुडिओ" });
  await studio.getByText("Script पर्याय", { exact: true }).click();
  await studio.getByLabel("AI Engine").selectOption("demo");
  const inputLanguage = studio.getByLabel(/Input language/);
  const typing = studio.getByLabel("मराठी कशी टाइप कराल?");
  const outputLanguage = studio.getByLabel(/Output language/);
  const topic = studio.getByRole("textbox", { name: "विषय", exact: true });
  await expect(inputLanguage).toHaveValue("english");
  await expect(typing).toHaveCount(0);
  await topic.pressSequentially("Creator notes");
  await expect(topic).toHaveValue("Creator notes");
  await inputLanguage.selectOption("marathi");
  await expect(topic).toHaveValue("Creator notes");
  await expect(typing).toHaveValue("phonetic");
  await expect(outputLanguage).toHaveValue("Marathi");
  await typing.selectOption("marathi");
  await topic.fill("सह्याद्री");
  await expect(topic).toHaveValue("सह्याद्री");
  await inputLanguage.selectOption("english");
  await expect(typing).toHaveCount(0);
  await expect(topic).toHaveValue("सह्याद्री");
  await inputLanguage.selectOption("marathi");
  await typing.selectOption("phonetic");
  await topic.fill("");
  await topic.pressSequentially("rajgad safar");
  await topic.press("Enter");
  await expect(topic).toHaveValue("राजगड सफर");
  const title = studio.getByLabel("Reel वर title");
  await title.pressSequentially("rajgad ");
  await expect(title).toHaveValue("राजगड ");
  await studio.getByRole("button", { name: "Voice-over script तयार करा" }).click();
  await expect(studio.getByRole("textbox", { name: "Voice-over script" })).toHaveValue(/राजगड/);
  await studio.getByRole("button", { name: "Calendar मध्ये मसुदा जतन करा" }).click();
  await expect(studio.getByText("मसुदा या browser मध्ये जतन झाला.")).toBeVisible();
  if (process.env.CREATORMITRA_EVIDENCE) {
    await title.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.CREATORMITRA_EVIDENCE, `creatormitra-${info.project.name}-studio.png`) });
  }
  await studio.getByLabel("Module बदला").selectOption("कॅलेंडर");
  const calendar = page.getByRole("dialog", { name: "कॅलेंडर" });
  await expect(calendar.getByText("राजगड सफर", { exact: true })).toBeVisible();
  await calendar.getByLabel("राजगड सफर स्थिती").selectOption("नियोजित");
  await page.reload();
  await expect(page.getByLabel("राजगड सफर स्थिती")).toHaveValue("नियोजित");
  expect(pageErrors).toEqual([]);
});

test("draft search scopes results and clears on module, workspace and window exit", async ({ page, context }) => {
  await page.evaluate(({ key, items }) => localStorage.setItem(key, JSON.stringify(items)), { key: storageKey, items: drafts });
  await page.reload();
  const dashboardSearch = page.getByRole("search", { name: "Dashboard मधील मसुदे" }).getByRole("searchbox");
  await dashboardSearch.fill("kaas");
  await expect(page.getByText("Kaas Plateau", { exact: true })).toBeVisible();
  await expect(page.getByText("राजगड सफर", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "संपूर्ण calendar", exact: false }).first().click();
  const calendar = page.getByRole("dialog", { name: "कॅलेंडर" });
  const query = calendar.getByRole("searchbox");
  await expect(query).toHaveValue("");
  await calendar.getByLabel("शोधासाठी टायपिंग").selectOption("phonetic");
  await query.fill("rajgad");
  await expect(calendar.getByText("राजगड सफर", { exact: true })).toBeVisible();
  await expect(calendar.getByText("Kaas Plateau", { exact: true })).toHaveCount(0);
  await query.press("Enter");
  await expect(query).toHaveValue("राजगड");
  await calendar.getByLabel("Module बदला").selectOption("Thumbnail");
  await page.getByRole("dialog").getByLabel("Module बदला").selectOption("कॅलेंडर");
  await expect(query).toHaveValue("");
  await query.fill("राजगड");
  await calendar.getByRole("button", { name: "बंद करा" }).click();
  await expect(dashboardSearch).toHaveValue("");
  await page.getByRole("button", { name: "संपूर्ण calendar", exact: false }).first().click();
  await query.fill("राजगड");
  await query.press("Escape");
  await expect(calendar).toHaveCount(0);
  await expect(dashboardSearch).toHaveValue("");
  await page.getByRole("button", { name: "संपूर्ण calendar", exact: false }).first().click();
  await query.fill("राजगड");
  await calendar.getByLabel("Workflow workspace निवडा").selectOption("Puneri Khaugalli");
  await expect(query).toHaveValue("");
  await expect(page).toHaveTitle("Puneri Khaugalli · CreatorMitra");
  await expect(calendar.getByText("पुणेरी मिसळ", { exact: true })).toBeVisible();
  await expect(calendar.getByText("राजगड सफर", { exact: true })).toHaveCount(0);
  await query.fill("मिसळ");
  const url = page.url();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(url);
  await expect(reopened.getByRole("searchbox")).toHaveValue("");
  await expect(reopened.getByText("राजगड सफर", { exact: true })).toBeVisible();
});

test("closing Studio clears its session and keeps saved drafts", async ({ page, context }) => {
  await page.clock.install();
  await page.reload();
  await expect(page.getByText("API connected", { exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Auto-refresh" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "आता रिफ्रेश करा" })).toHaveCount(0);
  let checks = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/health")) checks++; });
  await page.clock.fastForward(31_000);
  expect(checks).toBe(0);
  await page.getByRole("button", { name: "माझा content तयार करा" }).click();
  const studio = page.getByRole("dialog", { name: "AI स्टुडिओ" });
  const topic = studio.getByRole("textbox", { name: "विषय", exact: true });
  await topic.fill("पुण्यातील मिसळ");
  await studio.getByRole("button", { name: "Voice-over script तयार करा" }).click();
  await expect(studio.getByRole("textbox", { name: "Voice-over script" })).toHaveValue(/पहिला घास/);
  await studio.getByRole("button", { name: "Calendar मध्ये मसुदा जतन करा" }).click();
  await studio.getByRole("button", { name: "बंद करा" }).click();
  await page.getByRole("button", { name: "माझा content तयार करा" }).click();
  await expect(topic).toHaveValue("");
  await expect(studio.getByRole("textbox", { name: "Voice-over script" })).toHaveCount(0);
  await studio.getByRole("button", { name: "बंद करा" }).click();
  await expect(page.getByText("पुण्यातील मिसळ", { exact: true })).toBeVisible();
  const otherTab = await context.newPage();
  await otherTab.goto(page.url());
  await otherTab.evaluate(({ key, items }) => localStorage.setItem(key, JSON.stringify(items)), { key: storageKey, items: drafts });
  await expect(page.getByText("राजगड सफर", { exact: true })).toBeVisible();
});

test("workspace chrome and studio fit the viewport while the form scrolls", async ({ page }, info) => {
  if (info.project.name === "mobile") await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("button", { name: "Workspace निवडा", exact: true }).click();
  await page.getByRole("group", { name: "उपलब्ध workspaces" }).getByRole("button", { name: "Puneri Khaugalli" }).click();
  await expect(page.locator(".breadcrumbs")).toContainText("Puneri Khaugalli");
  await expect(page.locator(".hero-kicker")).toHaveText("Puneri Khaugalli");
  await expect(page.locator(".brand img")).toHaveJSProperty("complete", true);
  expect(await page.locator(".brand img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (process.env.CREATORMITRA_EVIDENCE && info.project.name === "desktop") {
    await page.screenshot({ path: join(process.env.CREATORMITRA_EVIDENCE, "creatormitra-puneri-workspace.png"), fullPage: true });
  }
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1440, height: 560 });
  await page.getByRole("button", { name: "माझा content तयार करा" }).click();
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name: "बंद करा" });
  const before = await close.boundingBox();
  await dialog.getByText("Script पर्याय", { exact: true }).click();
  await dialog.getByLabel("Reel वर title").scrollIntoViewIfNeeded();
  expect(await close.boundingBox()).toEqual(before);
  const body = await dialog.locator(".workflow-body").evaluate((element) => ({
    overflow: element.scrollWidth > element.clientWidth + 1,
    top: element.scrollTop,
    contained: element.getBoundingClientRect().bottom <= window.innerHeight,
  }));
  expect(body).toEqual({ overflow: false, contained: true, top: expect.any(Number) });
  expect(body.top).toBeGreaterThan(0);
  await close.click();
  await expect(dialog).toHaveCount(0);
});
