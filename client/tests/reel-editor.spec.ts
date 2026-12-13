import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

test.use({ actionTimeout: 12_000 });

const picture = {
  name: "reference.svg", mimeType: "image/svg+xml",
  buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="320"><rect width="180" height="320" fill="#144a38"/></svg>'),
};
const logo = {
  name: "reel-logo.svg", mimeType: "image/svg+xml",
  buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#ff4b2a"/></svg>'),
};

test("reel timeline plays, styles Marathi captions, mixes tracks and exports the logo", async ({ page }, info) => {
  test.setTimeout(75_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  const script = reel.getByRole("textbox", { name: "Reel script", exact: true });
  await script.fill("पुणेरी मिसळ.\nराजगडाची पहाट.");
  await reel.getByRole("button", { name: "Script मधून scenes तयार करा" }).click();
  await expect(reel.getByText("Offline चित्र · खाद्यभ्रमंती")).toBeVisible();
  await expect(reel.locator(".scene-tab")).toHaveCount(2);
  await reel.getByLabel("Scene लांबी").fill("2");
  await reel.getByLabel("Subtitle सुरू (सेकंद)").fill("0.4");
  await reel.getByLabel("Subtitle शेवट (सेकंद)").fill("1.8");
  await reel.getByLabel("Scene साठी फोटो किंवा video").setInputFiles(picture);
  await reel.getByRole("combobox", { name: "Effect", exact: true }).selectOption("pan");
  await reel.getByRole("button", { name: "Timeline scene 2" }).click();
  await reel.getByLabel("Scene लांबी").fill("2");
  await reel.getByRole("button", { name: "Timeline scene 1" }).click();
  await reel.getByLabel("Font शोधा").fill("kalam");
  await reel.getByLabel("Subtitle font").selectOption("Kalam");
  const font = await readFile(new URL("../node_modules/@fontsource/kalam/files/kalam-devanagari-700-normal.woff2", import.meta.url));
  await reel.getByLabel("स्वतःचे Unicode fonts").setInputFiles([{ name: "Kalam local.woff2", mimeType: "font/woff2", buffer: font }]);
  await expect(reel.getByText("22 project fonts")).toBeVisible();
  await reel.getByLabel("Subtitle motion").selectOption("highlight");
  await reel.getByLabel("Subtitle रंग", { exact: true }).fill("#ffee00");
  await reel.getByLabel("Logo image").setInputFiles(logo);
  await reel.getByLabel("Logo position").selectOption("top-left");
  await reel.getByRole("button", { name: "+ Chime", exact: true }).click();
  await expect(reel.getByRole("article", { name: "Chime" })).toBeVisible();
  const time = reel.getByLabel("Timeline playhead");
  await reel.getByRole("button", { name: "Play preview" }).click();
  await expect.poll(async () => Number(await time.inputValue())).toBeGreaterThan(0.2);
  await reel.getByRole("button", { name: "Pause preview" }).click();
  await time.fill("1");
  await reel.getByRole("button", { name: "Playhead वर कट करा" }).click();
  await expect(reel.locator(".scene-tab")).toHaveCount(3);
  await reel.getByRole("button", { name: "Timeline बदल मागे घ्या" }).click();
  await expect(reel.locator(".scene-tab")).toHaveCount(2);
  await script.fill("मिसळ test hook.\nराजगडाचा दुसरा shot.");
  await reel.getByRole("button", { name: "Script मधून scenes तयार करा" }).click();
  await expect(reel.getByRole("group", { name: "Script timeline बदल" })).toBeVisible();
  await reel.getByRole("button", { name: "Media ठेवून script लावा" }).click();
  await expect(reel.getByText("reference.svg", { exact: true })).toBeVisible();
  await time.fill("0.8");
  const stage = reel.locator("canvas");
  await expect.poll(() => stage.evaluate((canvas: HTMLCanvasElement) => {
    const pixel = canvas.getContext("2d")!.getImageData(33, 43, 1, 1).data;
    return pixel[0] > 180 && pixel[1] < 115;
  })).toBe(true);
  if (process.env.CREATORMITRA_EVIDENCE) {
    await reel.getByRole("heading", { name: "Scene timeline" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.CREATORMITRA_EVIDENCE, `creatormitra-${info.project.name}-video-editor.png`) });
  }
  const [srt] = await Promise.all([page.waitForEvent("download"), reel.getByRole("button", { name: "SRT डाउनलोड करा" }).click()]);
  expect(await readFile((await srt.path())!, "utf8")).toContain("00:00:00,400 --> 00:00:01,800");
  await reel.getByLabel("Video resolution").selectOption("720");
  await reel.getByRole("button", { name: "9:16 Reel export करा" }).click();
  const exported = reel.getByLabel("Export केलेला Reel");
  await exported.scrollIntoViewIfNeeded({ timeout: 30_000 });
  await expect.poll(() => exported.evaluate((video: HTMLVideoElement) => video.videoWidth)).toBe(720);
  const [video] = await Promise.all([page.waitForEvent("download"), reel.getByRole("link", { name: /Reel डाउनलोड करा/ }).click()]);
  const bytes = await readFile((await video.path())!);
  expect(bytes.includes(Buffer.from(video.suggestedFilename().endsWith(".mp4") ? "soun" : "A_OPUS"))).toBe(true);
  if (process.env.CREATORMITRA_EVIDENCE && info.project.name === "desktop") {
    await video.saveAs(join(process.env.CREATORMITRA_EVIDENCE, `creatormitra-edited-sample.${video.suggestedFilename().split(".").at(-1)}`));
  }
  expect(errors).toEqual([]);
});

test("batch visual requests create one image per missing scene and Pinterest stays a reference", async ({ page }) => {
  const requests: string[] = [];
  await page.route("**/api/advanced/scene-image", async (route) => {
    expect(route.request().headers().authorization).toBe("Bearer editor-demo-code");
    const body = route.request().postDataJSON();
    requests.push(body.prompt);
    const gifAsPngFixture = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==", "base64");
    await route.fulfill({ status: 200, contentType: "image/png", body: gifAsPngFixture });
  });
  await page.route("**/api/advanced/pinterest/references?**", (route) => route.fulfill({ json: {
    items: [{ id: "123456", title: "Misal composition", link: "https://www.pinterest.com/pin/123456/" }],
  } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  await reel.getByRole("textbox", { name: "Reel script", exact: true }).fill("पुणेरी मिसळ.\nराजगडाची पहाट.");
  await reel.getByRole("button", { name: "Script मधून scenes तयार करा" }).click();
  await reel.getByText("Visuals · Mood, AI चित्रे आणि Pinterest", { exact: true }).click();
  await reel.getByLabel("Visual tools access code").fill("editor-demo-code");
  await reel.getByRole("button", { name: "सर्व 2 रिकाम्या scenes साठी AI चित्रे" }).click();
  await expect(reel.getByText("2 AI चित्रे रिकाम्या scenes मध्ये जोडली.")).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[0]).toMatch(/^पुणेरी मिसळ/u);
  expect(requests[1]).toMatch(/^राजगडाची पहाट/u);
  await reel.getByRole("button", { name: "Pinterest previews पहा" }).click();
  await reel.getByRole("button", { name: "संदर्भ म्हणून ठेवा" }).click();
  await expect(reel.getByRole("link", { name: /जतन केलेला संदर्भ/ })).toHaveAttribute("href", "https://www.pinterest.com/pin/123456/");
  await expect(reel.getByText(/^ai-scene-/u)).toHaveCount(1);
});

test("uploaded video advances in the stage and can be scrubbed back", async ({ page }) => {
  await page.goto("/");
  const clip = await readFile(new URL("./fixtures/reel-scrub.webm", import.meta.url));
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  await reel.getByRole("button", { name: "रिकामा scene जोडा" }).click();
  await reel.getByLabel("Scene साठी फोटो किंवा video").setInputFiles({ name: "motion.webm", mimeType: "video/webm", buffer: clip });
  const stage = reel.locator("canvas");
  await stage.scrollIntoViewIfNeeded();
  const frameColor = () => stage.evaluate((canvas: HTMLCanvasElement) => {
    const color = canvas.getContext("2d")!.getImageData(150, 250, 1, 1).data;
    return color[0] > 180 && color[1] < 50 ? "red" : color[1] > 180 && color[0] < 50 ? "green" : "other";
  });
  await expect.poll(frameColor).toBe("red");
  await reel.getByRole("button", { name: "Play preview" }).click();
  await expect.poll(frameColor, { intervals: [100] }).toBe("green");
  await reel.getByRole("button", { name: "Pause preview" }).click();
  await reel.getByLabel("Timeline playhead").fill("0.1");
  await expect.poll(frameColor).toBe("red");
});
