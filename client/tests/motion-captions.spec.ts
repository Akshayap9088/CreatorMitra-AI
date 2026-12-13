import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

test.use({ actionTimeout: 12_000 });

test("script analysis creates timed Marathi clips with independent styling and draggable branding", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const editor = page.getByRole("dialog", { name: "Reel Builder" });
  await editor.getByRole("textbox", { name: "Reel script", exact: true }).fill(Array.from({ length: 18 }, (_, index) =>
    index === 0 ? "**श्रद्धा आणि ज्ञानाचा प्रयत्न!**" : `मराठी दृश्य ${index}.`).join("\n"));
  await editor.getByLabel("अंदाजित लांबी").selectOption("15");
  await editor.getByRole("button", { name: "Script मधून scenes तयार करा" }).click();
  await expect(editor.locator(".scene-tab")).toHaveCount(7);
  await expect(editor.locator(".builder-intro")).toContainText("15.0 s");
  await expect(editor.getByRole("textbox", { name: "Scene subtitle", exact: true })).toHaveValue("श्रद्धा आणि ज्ञानाचा प्रयत्न!");
  await editor.getByRole("combobox", { name: "Timeline zoom" }).selectOption("2");
  await expect(editor.getByLabel("Timeline tracks")).toHaveAttribute("style", /200%/);
  await editor.getByText("SRT captions import", { exact: true }).click();
  await editor.getByLabel("SRT मजकूर").fill("1\n00:00:00,100 --> 00:00:00,600\nकार्यक्रम आणि ज्ञान\n\n2\n00:00:00,700 --> 00:00:01,250\nश्रद्धा आणि प्रयत्न\nउद्योजकांसाठी स्वतंत्र संधी");
  await editor.getByRole("button", { name: "Timeline captions SRT ने बदला" }).click();
  await editor.getByRole("button", { name: "Scene 1 subtitle 2", exact: true }).click();
  await expect(editor.getByLabel("Timeline playhead")).toHaveValue("0.7");
  await expect(editor.getByLabel("Clip मजकूर")).toHaveValue("श्रद्धा आणि प्रयत्न\nउद्योजकांसाठी स्वतंत्र संधी");
  await editor.getByRole("button", { name: "दोन रंगांची Calligraphy" }).click();
  await editor.getByRole("combobox", { name: "Clip alignment", exact: true }).selectOption("right");
  await editor.getByRole("combobox", { name: "Clip motion", exact: true }).selectOption("reveal");
  await editor.getByLabel("Clip शेवट (सेकंद)").fill("1.3");
  await editor.getByLabel("Timeline playhead").fill("1.05");
  const logo = { name: "sample-logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="#fc2981"/></svg>') };
  await editor.getByLabel("Logo image").setInputFiles(logo);
  const mover = editor.getByRole("button", { name: "Preview logo move" });
  await mover.scrollIntoViewIfNeeded();
  const old = (await mover.boundingBox())!;
  if (info.project.name === "desktop") {
    await page.mouse.move(old.x + old.width / 2, old.y + old.height / 2);
    await page.mouse.down();
    await page.mouse.move(old.x + old.width / 2 - 40, old.y + old.height / 2 + 35, { steps: 5 });
    await page.mouse.up();
  } else await mover.press("ArrowLeft");
  await expect(editor.getByRole("combobox", { name: "Logo position" })).toHaveValue("free");
  const resize = editor.getByRole("button", { name: "Preview logo resize" });
  await resize.press("ArrowRight");
  await expect(editor.getByLabel("Logo size")).toHaveValue("0.2");
  const [srt] = await Promise.all([page.waitForEvent("download"), editor.getByRole("button", { name: "SRT डाउनलोड करा" }).click()]);
  expect(await readFile((await srt.path())!, "utf8")).toContain("00:00:00,700 --> 00:00:01,300\nश्रद्धा आणि प्रयत्न\nउद्योजकांसाठी स्वतंत्र संधी");
  if (process.env.CREATORMITRA_EVIDENCE && info.project.name === "desktop") {
    await mover.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.CREATORMITRA_EVIDENCE, "creatormitra-motion-captions.png") });
  }
});

test("the Marathi font library is shared with Logo Studio and Thumbnail and survives reload", async ({ page }) => {
  await page.goto("/");
  await page.locator(".sidebar nav").getByRole("button", { name: "Logo Studio", exact: true }).click();
  const logo = page.getByRole("dialog", { name: "Logo Studio" });
  const font = await readFile(new URL("../node_modules/@fontsource/kalam/files/kalam-devanagari-700-normal.woff2", import.meta.url));
  await logo.getByLabel("AMS / Infinity / Unicode font files जतन करा").setInputFiles({ name: "माझी अक्षररचना.woff2", mimeType: "font/woff2", buffer: font });
  await expect(logo.getByText(/1 imported fonts/)).toBeVisible();
  await logo.getByLabel("Module बदला").selectOption("Thumbnail");
  const thumbnail = page.getByRole("dialog", { name: "Thumbnail" });
  const thumbnailFonts = thumbnail.getByRole("combobox", { name: "Thumbnail font", exact: true });
  await thumbnailFonts.selectOption({ label: "माझी अक्षररचना" });
  await page.reload();
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  await reel.getByRole("button", { name: "रिकामा scene जोडा" }).click();
  await reel.getByLabel("मजकुरासाठी टायपिंग").selectOption("phonetic");
  const caption = reel.getByRole("textbox", { name: "Scene subtitle", exact: true });
  await caption.fill("shraddha dnyan kshama udyojakansathi Reel");
  await caption.press("Tab");
  await expect(caption).toHaveValue("श्रद्धा ज्ञान क्षमा उद्योजकांसाठी Reel");
  await reel.getByRole("combobox", { name: "Clip font", exact: true }).selectOption({ label: "माझी अक्षररचना" });
});
