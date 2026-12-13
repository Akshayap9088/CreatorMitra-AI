import { expect, test } from "@playwright/test";

test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  permissions: ["microphone"],
});

test("records, filters, previews, duplicates and deletes a Reel voice-over", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  await reel.getByRole("button", { name: "रिकामा scene जोडा" }).click();
  await reel.getByLabel("Voice tone").selectOption("warm");
  await reel.getByRole("checkbox", { name: "Noise reduction" }).check();
  await reel.getByRole("checkbox", { name: "आवाजाची पातळी समान करा" }).check();
  await reel.getByRole("button", { name: "Voice-over रेकॉर्ड करा" }).click();
  const stop = reel.getByRole("button", { name: /Recording थांबवा/ });
  await expect(stop).toContainText("1s /", { timeout: 10_000 });
  await stop.click();
  await expect(reel.getByLabel("नवीन recording ऐका")).toBeVisible();
  await reel.getByRole("button", { name: "Recording Reel मध्ये लावा" }).click();
  await expect(reel.getByText("reel-recording.webm", { exact: true })).toBeVisible();
  await reel.getByRole("button", { name: "Filters सह आवाज ऐका" }).click();
  await expect(reel.getByRole("button", { name: "Filters सह आवाज ऐका" })).toBeVisible({ timeout: 8_000 });
  await expect(reel.getByText("Voice-over preview ऐकता आला नाही.")).toHaveCount(0);
  await reel.getByRole("button", { name: "Voice clip ची प्रत timeline मध्ये जोडा" }).click();
  const copy = reel.getByRole("article", { name: "reel-recording.webm · प्रत" });
  await expect(copy.getByRole("checkbox", { name: "या track ला Voice filters लावा" })).toBeChecked();
  await copy.getByRole("button", { name: "Track काढा" }).click();
  await reel.getByLabel("Scene लांबी").fill("2");
  await reel.getByLabel("Video resolution").selectOption("720");
  await reel.getByRole("button", { name: "9:16 Reel export करा" }).click();
  await expect(reel.getByRole("link", { name: /Reel डाउनलोड करा/ })).toBeVisible({ timeout: 30_000 });
  await reel.getByRole("button", { name: "Voice-over काढा", exact: true }).click();
  await expect(reel.getByText("reel-recording.webm", { exact: true })).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  await expect(reel.getByLabel("Voice tone")).toHaveValue("warm");
  await expect(reel.getByRole("checkbox", { name: "Noise reduction" })).toBeChecked();
});

test("requires consent and manages an online voice clone", async ({ page }) => {
  test.setTimeout(60_000);
  const calls: string[] = [];
  await page.route("**/api/advanced/voice-clone*", async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer browser-test-key");
    calls.push(request.method());
    if (request.method() === "DELETE") return route.fulfill({ status: 204 });
    return route.fulfill({ status: 201, json: { handle: "test-clone-handle", requiresVerification: false } });
  });
  await page.route("**/api/advanced/voice-clone/speech", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ handle: "test-clone-handle", text: "नमस्कार" });
    calls.push("speech");
    return route.fulfill({ contentType: "audio/mpeg", body: "mock audio" });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Offline Reel Builder" }).click();
  const reel = page.getByRole("dialog", { name: "Reel Builder" });
  await reel.getByRole("button", { name: "रिकामा scene जोडा" }).click();
  await reel.getByText("Voice clone · ElevenLabs", { exact: true }).click();
  await reel.getByLabel("Server access code", { exact: true }).fill("browser-test-key");
  await reel.getByLabel("Voice clone नमुना").setInputFiles({ name: "voice.wav", mimeType: "audio/wav", buffer: Buffer.from("mock sample") });
  const create = reel.getByRole("button", { name: "Voice clone तयार करा" });
  await expect(create).toBeDisabled();
  await reel.getByRole("checkbox", { name: /मला हा आवाज clone/ }).check();
  await reel.getByLabel("Voice clone नमुना").setInputFiles({ name: "updated.wav", mimeType: "audio/wav", buffer: Buffer.from("updated sample") });
  await expect(create).toBeDisabled();
  await reel.getByRole("checkbox", { name: /मला हा आवाज clone/ }).check();
  await create.click();
  await reel.getByLabel("Clone ने बोलायचा मजकूर").fill("नमस्कार");
  await reel.getByRole("button", { name: "Clone voice Reel मध्ये लावा" }).click();
  await expect(reel.getByText("cloned-voice.mp3", { exact: true })).toBeVisible();
  await reel.getByRole("button", { name: "Online voice clone काढा" }).click();
  await expect(create).toBeVisible();
  await expect(reel.getByText("cloned-voice.mp3", { exact: true })).toBeVisible();
  expect(calls).toEqual(["POST", "speech", "DELETE"]);
});
