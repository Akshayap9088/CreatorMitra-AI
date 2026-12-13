import createEngine from "espeak-ng";

type Request = { binary: string; language: "mr" | "hi" | "en"; speed: number; lines: { id: string; caption: string }[] };

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const response = await fetch(data.binary);
    if (!response.ok) throw new Error("Offline voice engine डाउनलोड झाला नाही.");
    const module = await WebAssembly.compile(await response.arrayBuffer());
    const clips: { id: string; wav: ArrayBuffer }[] = [];
    for (const { id, caption } of data.lines) {
      if (!caption.trim()) continue;
      const engine = await createEngine({
        arguments: ["-v", data.language, "-s", String(data.speed), "-b", "1", "-w", "speech.wav", "--", caption],
        instantiateWasm(imports, done) {
          const instance = new WebAssembly.Instance(module, imports);
          done(instance, module);
          return instance.exports;
        },
      });
      const wav = engine.FS.readFile("speech.wav").slice().buffer as ArrayBuffer;
      clips.push({ id, wav });
    }
    self.postMessage({ clips }, { transfer: clips.map(({ wav }) => wav) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "आवाज तयार करता आला नाही." });
  }
};
