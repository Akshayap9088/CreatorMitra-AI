import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("Make Reel saves the current project before creating or opening another project", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Make Reel", exact: true }).click();
  await expect(page).toHaveURL(/\/make-reel$/u);
  await expect(page.getByRole("heading", { name: "Make Reel", exact: true })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/make-reel.webmanifest");
  const manifest = await (await page.request.get("/make-reel.webmanifest")).json();
  expect(manifest).toMatchObject({ id: "/make-reel", start_url: "/make-reel", display: "standalone" });
  await page.getByLabel("मजकुरासाठी टायपिंग").selectOption("phonetic");
  const name = page.getByLabel("Project नाव");
  const script = page.getByRole("textbox", { name: "Reel script", exact: true });
  const project = page.getByLabel("Saved projects");
  await name.fill("सातारा");
  await script.pressSequentially("rajgad ");
  await expect(script).toHaveValue("राजगड ");
  await page.getByRole("button", { name: "रिकामा scene जोडा" }).click();
  await page.getByRole("button", { name: "New project" }).click();
  await expect(script).toHaveValue("");
  await expect(page.locator(".scene-tab")).toHaveCount(0);
  await name.fill("पुणे");
  await script.fill("पुणेरी मिसळ");
  await page.getByRole("button", { name: "Save project" }).click();
  await expect(page.getByText("Project जतन झाला.", { exact: true })).toBeVisible();
  await project.selectOption({ label: "सातारा" });
  await page.getByRole("button", { name: "Open project" }).click();
  await expect(script).toHaveValue(/राजगड/u);
  await expect(page.locator(".scene-tab")).toHaveCount(1);
  await script.fill("राजगडाची पहाट");
  await page.getByRole("button", { name: "New project" }).click();
  await expect(script).toHaveValue("");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(script).toHaveValue("");
  await project.selectOption({ label: "पुणे" });
  await page.getByRole("button", { name: "Open project" }).click();
  await expect(script).toHaveValue("पुणेरी मिसळ");
  await project.selectOption({ label: "सातारा" });
  await page.getByRole("button", { name: "Open project" }).click();
  await expect(script).toHaveValue("राजगडाची पहाट");
});

function voiceFixture() {
  const rate = 8000;
  const data = Buffer.alloc(44 + rate * 2);
  data.write("RIFF");
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(rate * 2, 40);
  return data;
}

test("a new project can use a saved voice and matching connected Instagram footage", async ({ page }) => {
  test.setTimeout(75_000);
  const clip = await readFile(new URL("./fixtures/auto-edit-orange.webm", import.meta.url));
  const downloaded: string[] = [];
  const spoken: string[] = [];
  await page.route("**/api/advanced/instagram/reel-clips**", async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer browser-test-key");
    const url = new URL(request.url());
    expect(url.searchParams.get("workspace")).toBe("Satara Bloggers");
    if (url.pathname.endsWith("/reel-clips")) {
      return route.fulfill({ json: { clips: [{ id: "10000", caption: "सातारा प्रवास" }, { id: "20000", caption: "पुणेरी मिसळ" }] } });
    }
    downloaded.push(url.pathname.split("/").pop()!);
    return route.fulfill({ contentType: "video/webm", body: clip });
  });
  await page.route("**/api/advanced/voice-clone", (route) => route.fulfill({
    status: 201, json: { handle: "saved-profile", requiresVerification: false },
  }));
  await page.route("**/api/advanced/voice-clone/speech", (route) => {
    const request = route.request().postDataJSON();
    expect(request.handle).toBe("saved-profile");
    spoken.push(request.text);
    return route.fulfill({ contentType: "audio/wav", body: voiceFixture() });
  });
  await page.goto("/make-reel", { waitUntil: "domcontentloaded" });
  await page.getByText("Voice clone · ElevenLabs", { exact: true }).click();
  await page.getByLabel("Server access code", { exact: true }).fill("browser-test-key");
  await page.getByLabel("Voice clone नमुना").setInputFiles({ name: "voice.wav", mimeType: "audio/wav", buffer: voiceFixture() });
  await page.getByRole("checkbox", { name: /मला हा आवाज clone/u }).check();
  await page.getByRole("button", { name: "Voice clone तयार करा" }).click();
  const reuse = page.getByRole("checkbox", { name: /जतन केलेला ElevenLabs आवाज/u });
  await expect(reuse).toBeVisible();
  await page.getByRole("button", { name: "New project" }).click();
  await expect(page.getByText("नवीन project तयार झाला.", { exact: true })).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("textbox", { name: "Reel script", exact: true }).fill("पुणेरी मिसळ");
  await reuse.check();
  await page.getByRole("checkbox", { name: /जोडलेल्या Instagram खात्यातून/u }).check();
  await page.getByLabel("Auto Edit Server access code").fill("browser-test-key");
  await page.getByRole("button", { name: "Auto Edit तयार करा" }).click();
  await expect(page.getByText(/cuts, Voice-over, subtitles आणि thumbnail तयार झाले/u)).toBeVisible({ timeout: 30_000 });
  expect(spoken).toEqual(["पुणेरी मिसळ"]);
  expect(downloaded).toEqual(["20000"]);
});
