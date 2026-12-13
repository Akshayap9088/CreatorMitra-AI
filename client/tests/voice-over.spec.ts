import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("Studio hides retired modules and creates editable local narration and optional WAV", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "माझा content तयार करा" }).click();
  const studio = page.getByRole("dialog", { name: "AI स्टुडिओ" });
  const modules = studio.getByLabel("Module बदला");
  await expect(modules.locator("option").filter({ hasText: /Advanced Studio|AMS Unicode Converter/ })).toHaveCount(0);
  await expect(studio.getByLabel("Content प्रकार")).toHaveCount(0);
  await studio.getByRole("textbox", { name: "विषय", exact: true }).fill("३० दिवस, ३० मंदिरं");
  await studio.getByText("Script पर्याय", { exact: true }).click();
  await studio.getByLabel("AI Engine").selectOption("demo");
  await studio.getByLabel("Reel वर title").fill("समर्थ रामदास स्वामी समाधी मंदिर");
  await studio.getByRole("checkbox", { name: "Script सोबत आवाजही तयार करा" }).check();
  await studio.getByRole("button", { name: "Voice-over script तयार करा" }).click();
  const script = studio.getByRole("textbox", { name: "Voice-over script" });
  await expect(script).toHaveValue(/समर्थ रामदास स्वामी समाधी मंदिर/);
  const wavLink = studio.getByRole("link", { name: "WAV डाउनलोड करा" });
  await expect(wavLink).toBeVisible({ timeout: 20_000 });
  const download = page.waitForEvent("download");
  await wavLink.click();
  const bytes = await readFile((await (await download).path())!);
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
  expect(bytes.subarray(8, 12).toString()).toBe("WAVE");
  expect(bytes.length).toBeGreaterThan(1_000);
  await script.fill("संपादित मराठी निवेदन.");
  await expect(wavLink).toHaveCount(0);
  await studio.getByRole("button", { name: "Reel Builder मध्ये script पाठवा" }).click();
  await expect(page.getByRole("textbox", { name: "Reel script", exact: true })).toHaveValue("संपादित मराठी निवेदन.");
});

test("Auto sends the configured request and falls back to local narration when live AI fails", async ({ page }) => {
  await page.route("**/api/health", (route) => route.fulfill({
    json: { status: "ok", aiConfigured: true, aiProviders: { openai: true, gemini: true } },
  }));
  let requests = 0;
  await page.route("**/api/generate", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ voiceOverOnly: true, provider: "auto" });
    requests += 1;
    return requests === 1
      ? route.fulfill({ json: { mode: "live", provider: "gemini", content: "Concept: मसाल्याचा जवळचा शॉट\nVoice-over script\nमिसळीचा पहिला घास कसा घ्याल?" } })
      : route.fulfill({ status: 502, json: { error: "Unavailable" } });
  });
  await page.goto("/");
  await expect(page.getByText("API connected", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "माझा content तयार करा" }).click();
  const studio = page.getByRole("dialog", { name: "AI स्टुडिओ" });
  await studio.getByRole("textbox", { name: "विषय", exact: true }).fill("पुण्यातील मिसळ");
  const generate = studio.getByRole("button", { name: "Voice-over script तयार करा" });
  await generate.click();
  await expect(studio.getByRole("textbox", { name: "Voice-over script" })).toHaveValue("मिसळीचा पहिला घास कसा घ्याल?");
  await expect(studio.getByText("मसाल्याचा जवळचा शॉट")).toBeVisible();
  await generate.click();
  await expect(studio.getByText(/Live AI उपलब्ध नसल्यामुळे/)).toBeVisible();
  await expect(studio.getByRole("textbox", { name: "Voice-over script" })).toHaveValue(/पहिला घास घ्यायच्या आधी/);
});
