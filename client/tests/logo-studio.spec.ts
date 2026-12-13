import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

test.use({ actionTimeout: 12_000 });

test("Marathi text becomes a styled logo with PNG export and Reel overlay", async ({ page }, info) => {
  test.setTimeout(75_000);
  await page.goto("/");
  await page.locator(".sidebar nav").getByRole("button", { name: "Logo Studio", exact: true }).click();
  const studio = page.getByRole("dialog", { name: "Logo Studio" });
  await studio.getByLabel("लोगो नाव").fill("राजगड");
  await studio.getByLabel("टॅगलाइन").fill("सह्याद्रीची गोष्ट");
  await studio.getByRole("button", { name: "नावावरून लोगो तयार करा" }).click();
  await expect(studio.getByRole("combobox", { name: "Sticker", exact: true })).toHaveValue("0");
  await expect(studio.getByText("15,000 combinations")).toBeVisible();
  await studio.getByLabel("शैली क्रमांक").fill("15000");
  await expect(studio.getByRole("button", { name: "लोगो शैली 15000" })).toBeVisible();
  await studio.getByRole("combobox", { name: "Frame", exact: true }).selectOption("0");
  await studio.getByRole("combobox", { name: "Layout", exact: true }).selectOption("0");
  await studio.getByRole("combobox", { name: "Sticker", exact: true }).selectOption("0");
  await studio.getByRole("combobox", { name: "Palette", exact: true }).selectOption("0");
  await studio.getByRole("checkbox", { name: "Transparent PNG" }).check();
  const preview = studio.getByRole("img", { name: "Logo preview", exact: true });
  await expect.poll(() => preview.evaluate((canvas: HTMLCanvasElement) => canvas.getContext("2d")!.getImageData(0, 0, 1, 1).data[3])).toBe(0);
  await studio.getByLabel("Pinterest Pin URL").fill("https://www.pinterest.com/pin/123456/");
  await studio.getByRole("button", { name: "Pin जतन करा", exact: true }).click();
  await expect(studio.getByRole("link", { name: "Pinterest Pin ↗" })).toHaveAttribute("href", "https://www.pinterest.com/pin/123456/");
  const font = await readFile(new URL("../node_modules/@fontsource/kalam/files/kalam-devanagari-700-normal.woff2", import.meta.url));
  await studio.getByLabel("AMS / Infinity / Unicode font files जतन करा").setInputFiles([
    { name: "Studio Kalam.woff2", mimeType: "font/woff2", buffer: font },
    { name: "Studio Kalam second.woff2", mimeType: "font/woff2", buffer: font },
  ]);
  await expect(studio.getByText(/2 imported fonts/)).toBeVisible();
  const [png] = await Promise.all([page.waitForEvent("download"), studio.getByRole("button", { name: "PNG डाउनलोड करा", exact: true }).click()]);
  const bytes = await readFile((await png.path())!);
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([2048, 2048]);
  if (process.env.CREATORMITRA_EVIDENCE && info.project.name === "desktop") {
    await png.saveAs(join(process.env.CREATORMITRA_EVIDENCE, "creatormitra-marathi-logo.png"));
    await preview.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.CREATORMITRA_EVIDENCE, "creatormitra-logo-studio.png") });
  }
  await studio.getByRole("button", { name: "Reel मध्ये लोगो लावा" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  await reel.getByRole("button", { name: "रिकामा scene जोडा" }).click();
  await expect(reel.getByText("creatormitra-logo.png", { exact: true })).toBeVisible();
  await reel.getByRole("button", { name: "Logo Studio उघडा" }).click();
  await expect(studio.getByLabel("लोगो नाव")).toHaveValue("राजगड");
  await expect(studio.getByRole("link", { name: "Pinterest Pin ↗" })).toBeVisible();
});
