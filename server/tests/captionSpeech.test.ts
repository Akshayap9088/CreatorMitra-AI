import test from "node:test";
import assert from "node:assert/strict";
import { transcribeAudio } from "../src/captionSpeech.js";

test("actual provider timestamps are kept and Sarvam chunks retain their timeline offset", async (testContext) => {
  const calls = testContext.mock.method(globalThis, "fetch", async (url, options) => {
    const form = options?.body as FormData;
    assert.equal((form.get("file") as File).type, "audio/mpeg");
    if (String(url).includes("sarvam")) {
      assert.equal(form.get("language_code"), "mr-IN");
      assert.equal(form.get("model"), "saaras:v4");
      assert.equal(form.get("mode"), "codemix");
      assert.equal(form.get("timestamp_granularity"), "word");
      return Response.json({ transcript: "PUBLIC नमस्कार!", words: [
        { text: "PUBLIC", start: 0.1, end: 0.7 }, { text: "नमस्कार!", start: 0.8, end: 1.3 },
      ] });
    }
    assert.deepEqual(form.getAll("timestamp_granularities[]"), ["segment", "word"]);
    assert.equal(form.get("language"), "mr");
    return Response.json({ text: "ज्ञान आणि श्रद्धा", segments: [{ text: "ज्ञान आणि श्रद्धा", start: 1, end: 2.75 }],
      words: [{ word: "ज्ञान", start: 1.1, end: 1.5 }, { word: "श्रद्धा", start: 2.1, end: 2.6 }, { word: "bad", start: -1, end: 0 }] });
  });
  const sarvam = await transcribeAudio("sarvam", "fixture", Buffer.from([1]), "mr", 28);
  assert.deepEqual(sarvam.segments[0], { text: "PUBLIC नमस्कार!", start: 28.1, end: 29.3,
    words: [{ text: "PUBLIC", start: 28.1, end: 28.7 }, { text: "नमस्कार!", start: 28.8, end: 29.3 }] });
  const whisper = await transcribeAudio("whisper", "fixture", Buffer.from([1]), "mr", 0);
  assert.equal(whisper.segments[0].end, 2.75);
  assert.deepEqual(whisper.segments[0].words.map((word) => word.start), [1.1, 2.1]);
  assert.equal(calls.mock.callCount(), 2);
});
