import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

test.use({ actionTimeout: 12_000 });

test("Marathi Auto Captions preserve provider words and export editable styles", async ({ page }, info) => {
  test.setTimeout(70_000);
  await page.route("**/api/videos", (route) => route.fulfill({ status: 201, json: { id: "1796636494500-caption.mp4" } }));
  await page.route("**/api/videos/*/transcribe", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ provider: "sarvam", language: "mr" });
    await route.fulfill({ json: { provider: "sarvam", text: "PUBLIC श्रद्धा ज्ञान", srt: "", segments: [
      { text: "PUBLIC श्रद्धा ज्ञान", start: 0.1, end: 1.15, words: [{ text: "PUBLIC", start: 0.1, end: 0.28 },
        { text: "श्रद्धा", start: 0.38, end: 0.66 }, { text: "ज्ञान", start: 0.75, end: 1.14 }] },
    ] } });
  });
  await page.goto("/");
  const bytes = await readFile(new URL("./fixtures/caption-input.mp4", import.meta.url));
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  await reel.getByText("Marathi AI Auto Subtitle & Caption Studio", { exact: true }).click();
  await reel.getByLabel("Auto subtitles साठी video").setInputFiles({ name: "sample.mp4", mimeType: "video/mp4", buffer: bytes });
  await reel.getByRole("combobox", { name: "Speech provider", exact: true }).selectOption("sarvam");
  await reel.getByRole("combobox", { name: "Caption generation mode", exact: true }).selectOption("karaoke");
  await reel.getByRole("button", { name: "मराठी Auto Subtitles तयार करा" }).click();
  await expect(reel.getByText(/शब्दांचे timestamps उपलब्ध/)).toBeVisible();
  await reel.getByRole("button", { name: "Scene 1 subtitle 1" }).click();
  await reel.getByText("Word timestamps संपादित करा", { exact: true }).click();
  await expect(reel.getByRole("spinbutton", { name: "Word 2 start", exact: true })).toHaveValue("0.38");
  await reel.getByRole("textbox", { name: "Word 2", exact: true }).fill("विश्वास");
  await expect(reel.getByLabel("Clip मजकूर")).toHaveValue("PUBLIC विश्वास ज्ञान");
  await reel.getByLabel("Timeline playhead").fill("0.6");
  await reel.getByRole("button", { name: "Subtitle split करा" }).click();
  await expect(reel.getByRole("button", { name: "Scene 1 subtitle 2" })).toBeVisible();
  await reel.getByRole("button", { name: "पुढचा subtitle merge करा" }).click();
  await reel.getByText("Marathi Text & Typography Studio", { exact: true }).click();
  await expect(reel.getByText("22 styles", { exact: true })).toBeVisible();
  await reel.getByRole("button", { name: "White + Yellow Cinematic", exact: true }).click();
  await reel.getByRole("button", { name: "सर्व subtitles वर style लावा" }).click();
  await expect(reel.getByRole("combobox", { name: "Clip स्थान", exact: true })).toHaveValue("center");
  await reel.getByLabel("Custom style नाव").fill("माझी Cinematic Style");
  await reel.getByRole("button", { name: "Custom style जतन करा" }).click();
  await expect(reel.getByRole("button", { name: "माझी Cinematic Style", exact: true })).toBeVisible();
  const [vtt] = await Promise.all([page.waitForEvent("download"), reel.getByRole("button", { name: "VTT डाउनलोड करा", exact: true }).click()]);
  const [ass] = await Promise.all([page.waitForEvent("download"), reel.getByRole("button", { name: "ASS डाउनलोड करा", exact: true }).click()]);
  expect(await readFile((await vtt.path())!, "utf8")).toMatch(/WEBVTT[\s\S]*00:00:00\.100 --> 00:00:01\.150[\s\S]*विश्वास/u);
  expect(await readFile((await ass.path())!, "utf8")).toMatch(/\\pos\(360,640\)[\s\S]*&H3edcff&/iu);
  if (process.env.CREATORMITRA_EVIDENCE && info.project.name === "desktop") {
    await reel.getByLabel("Timeline playhead").fill("0.65");
    await reel.getByRole("heading", { name: "Subtitle आणि title presets", exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.CREATORMITRA_EVIDENCE, "creatormitra-typography-studio.png") });
  }
});
