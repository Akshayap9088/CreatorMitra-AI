import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const photo = {
  name: "sahyadri.svg",
  mimeType: "image/svg+xml",
  buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#226548"/><path fill="#e9cb82" d="M0 660 480 120 930 660Z"/></svg>'),
};

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("zoomed dashboard shortcuts and global search open the right workspaces and tools", async ({ page }, info) => {
  if (info.project.name === "desktop") await page.setViewportSize({ width: 960, height: 440 });
  await expect(page.getByRole("heading", { name: "Creator Dashboard" })).toBeVisible();
  const navBefore = await page.locator(".sidebar nav").boundingBox();
  await page.getByRole("button", { name: "Workspace निवडा", exact: true }).click();
  const options = page.getByRole("group", { name: "उपलब्ध workspaces" });
  expect((await options.boundingBox())!.y + (await options.boundingBox())!.height).toBeLessThanOrEqual((await page.locator(".sidebar nav").boundingBox())!.y);
  expect((await page.locator(".sidebar nav").boundingBox())!.y).toBeGreaterThan(navBefore!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await options.getByRole("button", { name: "Puneri Khaugalli" }).click();
  await expect(page).toHaveTitle("Puneri Khaugalli · CreatorMitra");
  const quick = page.locator(".quick-panel");
  for (const [label, title] of [
    ["AI content तयार करा", "AI स्टुडिओ"], ["विषय आणि hooks शोधा", "विषय संशोधन"],
    ["Script पासून Reel तयार करा", "Reel Builder"], ["नवीन video जोडा", "व्हिडिओ"],
    ["पोस्ट schedule करा", "कॅलेंडर"],
  ]) {
    await quick.getByRole("button", { name: label }).click();
    const dialog = page.getByRole("dialog", { name: title, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "बंद करा" }).click();
  }
  await page.getByRole("button", { name: /शेड्यूल केलेले/ }).click();
  await expect(page.getByRole("dialog").getByLabel("स्थितीनुसार पहा")).toHaveValue("शेड्यूल");
  await page.keyboard.press("Escape");
  await page.evaluate(() => localStorage.setItem("creatormitra-calendar-v1", JSON.stringify([
    { id: "fort", profile: "Satara Bloggers", title: "राजगड वाट", status: "मसुदा", date: "2026-12-07", content: "दरवाज्याजवळचा पहिला शॉट." },
  ])));
  await page.reload();
  await page.getByRole("button", { name: "Workspace निवडा", exact: true }).click();
  await page.getByRole("group", { name: "उपलब्ध workspaces" }).getByRole("button", { name: "Puneri Khaugalli" }).click();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "सर्वत्र शोधा" });
  const field = search.getByRole("searchbox");
  await expect(field).toBeFocused();
  await field.fill("subtitle");
  await expect(search.getByRole("button", { name: "Reel Builder", exact: true })).toBeVisible();
  await search.getByLabel("Global search टायपिंग").selectOption("phonetic");
  await field.fill("rajgad");
  await search.getByRole("button", { name: /राजगड वाट/ }).click();
  const calendar = page.getByRole("dialog", { name: "कॅलेंडर" });
  await expect(page).toHaveTitle("Satara Bloggers · CreatorMitra");
  await expect(calendar.getByText("दरवाज्याजवळचा पहिला शॉट.", { exact: true })).toBeVisible();
  await calendar.getByLabel("प्रकाशनासाठी नियोजित तारीख").fill("2026-12-10");
  await expect(calendar.getByLabel("प्रकाशनासाठी नियोजित तारीख")).toHaveValue("2026-12-10");
});

test("research shows references and hands a subject to the voice-over studio", async ({ page }, info) => {
  await page.route("https://mr.wikipedia.org/w/api.php?**", async (route) => {
    expect(new URL(route.request().url()).searchParams.get("gsrsearch")).toBe("राजगड");
    await route.fulfill({ json: { query: { pages: [{
      title: "राजगड", fullurl: "https://mr.wikipedia.org/wiki/Rajgad", extract: "राजगड हा महाराष्ट्रातील एक किल्ला आहे.",
    }] } } });
  });
  await page.getByRole("button", { name: "विषय आणि hooks शोधा" }).click();
  const research = page.getByRole("dialog", { name: "विषय संशोधन" });
  await research.getByLabel("विषय किंवा ठिकाण").fill("राजगड");
  await research.getByRole("button", { name: "Wikipedia संदर्भ शोधा" }).click();
  await expect(research.getByRole("link", { name: /^राजगड/ })).toHaveAttribute("href", "https://mr.wikipedia.org/wiki/Rajgad");
  await expect(research.getByText("राजगड हा महाराष्ट्रातील एक किल्ला आहे.")).toBeVisible();
  await research.getByLabel("मार्गदर्शक शोधा").fill("Pune street food");
  await expect(research.getByRole("heading", { name: "खाद्यभ्रमंती" })).toBeVisible();
  await expect(research.getByRole("heading", { name: "किल्ले व ट्रेक" })).toHaveCount(0);
  if (process.env.CREATORMITRA_EVIDENCE && info.project.name === "desktop") {
    await page.screenshot({ path: join(process.env.CREATORMITRA_EVIDENCE, "creatormitra-research.png") });
  }
  await research.getByLabel("खाद्यभ्रमंती", { exact: true }).check();
  await research.getByRole("button", { name: "विषय AI Studio मध्ये वापरा" }).click();
  const studio = page.getByRole("dialog", { name: "AI स्टुडिओ" });
  await expect(studio.getByRole("textbox", { name: "विषय", exact: true })).toHaveValue("राजगड");
  await studio.getByText("Script पर्याय", { exact: true }).click();
  await studio.getByLabel("AI Engine").selectOption("demo");
  await studio.getByRole("button", { name: "Voice-over script तयार करा" }).click();
  await expect(studio.getByRole("textbox", { name: "Voice-over script" })).toHaveValue(/राजगड/);
  await studio.getByRole("button", { name: "Reel Builder मध्ये script पाठवा" }).click();
  await expect(page.getByRole("dialog", { name: "Reel Builder" }).getByRole("textbox", { name: "Reel script", exact: true })).toHaveValue(/राजगड/);
});

test("offline editor produces voiced portrait video and timed Marathi SRT", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const editor = page.getByRole("dialog", { name: "Reel Builder" });
  await editor.getByLabel("Reel script", { exact: true }).fill("नमस्कार मंडळी.\nराजगडाचा सुंदर नजारा.");
  await editor.getByRole("button", { name: "Script मधून scenes तयार करा" }).click();
  await expect(editor.locator(".scene-tab")).toHaveCount(2);
  await editor.getByLabel("Scene लांबी").fill("2");
  await editor.getByLabel("फोटो आणि clips आपोआप लावा").setInputFiles(photo);
  await expect(editor.getByText("1 media files रिकाम्या scenes मध्ये लावल्या.", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: /02 राजगडाचा सुंदर नजारा/ }).click();
  await editor.getByLabel("Scene लांबी").fill("2");
  await editor.getByLabel("Scene subtitle").fill("राजगडाची सफर.");
  await editor.getByLabel("Subtitle font").selectOption("Mukta");
  await editor.getByLabel("मजकूर alignment").selectOption("right");
  await editor.getByRole("button", { name: "Synthetic आवाज तयार करा" }).click();
  await expect(editor.getByText("Synthetic आवाज तयार झाला.", { exact: false })).toBeVisible({ timeout: 65_000 });
  const [srt] = await Promise.all([
    page.waitForEvent("download"),
    editor.getByRole("button", { name: "SRT डाउनलोड करा" }).click(),
  ]);
  const text = await readFile((await srt.path())!, "utf8");
  expect(text).toContain("00:00:02,000 --> 00:00:04,000");
  expect(text).toContain("राजगडाची सफर.");
  if (process.env.CREATORMITRA_EVIDENCE && info.project.name === "desktop") {
    await editor.getByRole("heading", { name: "Scene timeline" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.CREATORMITRA_EVIDENCE, "creatormitra-editor.png") });
  }
  await editor.getByLabel("Video resolution").selectOption(info.project.name === "desktop" ? "1080" : "720");
  await editor.getByRole("button", { name: "9:16 Reel export करा" }).click();
  const exported = editor.getByLabel("Export केलेला Reel");
  const width = info.project.name === "desktop" ? 1080 : 720;
  await exported.scrollIntoViewIfNeeded();
  await expect.poll(() => exported.evaluate((element: HTMLVideoElement) => element.videoWidth), { timeout: 20_000 }).toBe(width);
  expect(await exported.evaluate((element: HTMLVideoElement) => element.videoHeight)).toBe(width * 16 / 9);
  const [video] = await Promise.all([
    page.waitForEvent("download"),
    editor.getByRole("link", { name: /Reel डाउनलोड करा/ }).click(),
  ]);
  const file = await readFile((await video.path())!);
  expect(file.length).toBeGreaterThan(15_000);
  if (video.suggestedFilename().endsWith(".mp4")) {
    expect(file.subarray(4, 8).toString()).toBe("ftyp");
    expect(file.includes(Buffer.from("soun"))).toBe(true);
  }
  await editor.getByRole("button", { name: "SRT Video editor मध्ये उघडा" }).click();
  const videoTool = page.getByRole("dialog", { name: "व्हिडिओ" });
  await expect(videoTool.getByLabel("SRT subtitles · render मध्ये burn-in")).toHaveValue(/राजगडाची सफर/);
  await videoTool.getByLabel("Module बदला").selectOption("Reel Builder");
  await expect(editor.getByText("राजगडाची सफर.", { exact: true })).toBeVisible();
});

test("Thumbnail exports a PNG and Instagram settings can recheck the API", async ({ page }) => {
  await page.locator(".sidebar nav").getByRole("button", { name: "Thumbnail", exact: true }).click();
  const thumbnail = page.getByRole("dialog", { name: "Thumbnail" });
  await thumbnail.locator('input[type="file"]').setInputFiles(photo);
  await thumbnail.getByLabel("Thumbnail title").fill("सह्याद्री");
  await thumbnail.getByRole("button", { name: "मराठी Thumbnail तयार करा · PNG" }).click();
  await expect.poll(() => thumbnail.locator("img.thumbnail-preview").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1080);
  await thumbnail.getByLabel("Module बदला").selectOption("Instagram सेटअप");
  const setup = page.getByRole("dialog", { name: "Instagram सेटअप" });
  await expect(setup.getByRole("heading", { name: "Services स्थिती" })).toBeVisible();
  const health = page.waitForResponse((response) => response.url().endsWith("/api/health") && response.ok());
  await setup.getByRole("button", { name: "जोडणी तपासा" }).click();
  expect((await (await health).json()).status).toBe("ok");
  await setup.getByLabel("Module बदला").selectOption("Voice-over");
  await expect(page.getByRole("dialog", { name: "Voice-over" }).getByLabel("तुमचा narration text")).toBeVisible();
});
