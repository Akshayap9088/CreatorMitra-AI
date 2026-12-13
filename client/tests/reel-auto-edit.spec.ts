import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("auto edits uploaded footage into a narrated Marathi reel and saves the editable project", async ({ page }) => {
  test.setTimeout(100_000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  // Each fixture opens on a dark frame and has a subject on the right.
  const clips = await Promise.all([
    readFile(new URL("./fixtures/auto-edit-orange.webm", import.meta.url)),
    readFile(new URL("./fixtures/auto-edit-green.webm", import.meta.url)),
  ]);
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  await reel.getByRole("button", { name: "रिकामा scene जोडा" }).click();
  await reel.getByRole("textbox", { name: "Reel script", exact: true }).fill("पुणेरी मिसळ चाखूया. राजगडाची पहाट सुंदर आहे.");
  await reel.getByLabel("Auto Edit video clips").setInputFiles(clips.map((buffer, index) => ({
    name: index === 0 ? "मिसळ.webm" : "राजगडाची.webm", mimeType: "video/webm", buffer,
  })));
  await reel.getByRole("button", { name: "Auto Edit तयार करा" }).click();
  await expect(reel.getByText(/cuts, Voice-over, subtitles आणि thumbnail तयार झाले/u)).toBeVisible({ timeout: 45_000 });
  await expect(reel.locator(".scene-tab").first()).toContainText("पुणेरी मिसळ");
  await expect.poll(() => page.evaluate(async () => {
    const modulePath = "/src/reelProject.ts";
    const { readReelProject } = await import(modulePath);
    const project = await readReelProject("Satara Bloggers");
    return project?.thumbnail && {
      files: [...new Set(project.scenes.map((scene: { media: File }) => scene.media?.name))],
      cropped: project.scenes.some((scene: { focal: { x: number }; start: number }) => scene.focal.x > 0.6 && scene.start > 0),
      narrated: Object.keys(project.narration ?? {}).length === project.scenes.length,
    };
  })).toEqual({ files: ["मिसळ.webm", "राजगडाची.webm"], cropped: true, narrated: true });
  const [cover] = await Promise.all([
    page.waitForEvent("download"), reel.getByRole("button", { name: "Thumbnail डाउनलोड करा" }).click(),
  ]);
  const png = await readFile((await cover.path())!);
  expect(png.toString("ascii", 1, 4)).toBe("PNG");
  expect([png.readInt32BE(16), png.readInt32BE(20)]).toEqual([720, 1280]);
  const [captions] = await Promise.all([
    page.waitForEvent("download"), reel.getByRole("button", { name: "SRT डाउनलोड करा" }).click(),
  ]);
  expect(await readFile((await captions.path())!, "utf8")).toContain("राजगडाची पहाट सुंदर आहे.");
  await reel.getByLabel("Video resolution").selectOption("720");
  await reel.getByRole("button", { name: "9:16 Reel export करा" }).click();
  const output = reel.getByLabel("Export केलेला Reel");
  await expect(output).toBeVisible({ timeout: 35_000 });
  await expect.poll(() => output.evaluate((video: HTMLVideoElement) => video.videoWidth)).toBe(720);
  const [video] = await Promise.all([
    page.waitForEvent("download"), reel.getByRole("link", { name: /Reel डाउनलोड करा/ }).click(),
  ]);
  const bytes = await readFile((await video.path())!);
  expect(bytes.includes(Buffer.from(video.suggestedFilename().endsWith(".mp4") ? "soun" : "A_OPUS"))).toBe(true);
  await reel.getByRole("button", { name: "Timeline बदल मागे घ्या" }).click();
  await expect(reel.locator(".scene-tab")).toHaveCount(1);
  await expect(reel.getByRole("button", { name: "Thumbnail डाउनलोड करा" })).toHaveCount(0);
});
