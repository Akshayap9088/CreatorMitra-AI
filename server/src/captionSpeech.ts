type Timed = { text: string; start: number; end: number };
export type SpeechCaption = Timed & { words: Timed[] };

function timings(value: unknown): Timed[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const text = entry?.text ?? entry?.word;
    const { start, end } = entry ?? {};
    return typeof text === "string" && text.trim() && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start
      ? [{ text: text.trim().normalize("NFC"), start, end }] : [];
  }).sort((a, b) => a.start - b.start);
}

function phrases(words: Timed[], maxWords: number) {
  const groups: Timed[][] = [];
  let group: Timed[] = [];
  for (const word of words) {
    if (group.length && (group.length >= maxWords || word.start - group[group.length - 1].end > 0.65 || word.end - group[0].start > 5)) {
      groups.push(group); group = [];
    }
    group.push(word);
    if (/[.!?।॥][”’"']?$/u.test(word.text)) { groups.push(group); group = []; }
  }
  if (group.length) groups.push(group);
  return groups.map((part): SpeechCaption => ({ start: part[0].start, end: part[part.length - 1].end,
    text: part.map((word) => word.text).join(" "), words: part }));
}

export async function transcribeAudio(provider: "whisper" | "sarvam", key: string, audio: Buffer, language: "mr" | "auto", offset: number, signal?: AbortSignal) {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: "audio/mpeg" }), "speech.mp3");
  const sarvam = provider === "sarvam";
  if (sarvam) {
    form.append("model", "saaras:v4"); form.append("mode", "codemix");
    form.append("language_code", language === "mr" ? "mr-IN" : "unknown");
    form.append("timestamp_granularity", "word");
  } else {
    form.append("model", "whisper-1"); form.append("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "segment"); form.append("timestamp_granularities[]", "word");
    if (language === "mr") form.append("language", "mr");
  }
  const response = await fetch(sarvam ? "https://api.sarvam.ai/speech-to-text" : "https://api.openai.com/v1/audio/transcriptions", {
    method: "POST", body: form, headers: sarvam ? { "api-subscription-key": key } : { Authorization: `Bearer ${key}` }, signal,
  });
  if (!response.ok) throw new Error(`Speech provider HTTP ${response.status}.`);
  const body = await response.json() as { transcript?: string; text?: string; segments?: unknown; words?: unknown };
  const words = timings(body.words);
  const segments = timings(body.segments);
  const captions: SpeechCaption[] = segments.length ? segments.flatMap((segment) => {
    const part = words.filter((word) => (word.start + word.end) / 2 >= segment.start && (word.start + word.end) / 2 < segment.end);
    if (part.length && (part.length > 10 || segment.end - segment.start > 5 || /[.!?।]\s+\S/u.test(segment.text))) return phrases(part, 10);
    return [{ ...segment, words: part }];
  }) : phrases(words, 10);
  const shift = (item: Timed) => ({ ...item, start: item.start + offset, end: item.end + offset });
  return { text: body.transcript ?? body.text ?? "", segments: captions.map((segment) => ({ ...shift(segment), words: segment.words.map(shift) })) };
}
