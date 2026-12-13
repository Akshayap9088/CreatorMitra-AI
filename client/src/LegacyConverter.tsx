import { useState } from "react";
import { convertLegacyMarathi, exampleLegacyMap, parseLegacyMap } from "./legacyMarathi";
import { downloadBlob } from "./reel";

export default function LegacyConverter({ workspace, onUse, onLogo }: { workspace: string; onUse: (text: string) => void; onLogo: (text: string) => void }) {
  const [source, setSource] = useState("");
  const [schema, setSchema] = useState("");
  const [result, setResult] = useState<ReturnType<typeof convertLegacyMarathi>>();
  const [output, setOutput] = useState("");
  const [message, setMessage] = useState("");
  const store = `creatormitra-legacy-maps:${workspace}`;
  const [saved, setSaved] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(store) ?? "{}"); } catch { return {}; }
  });
  function loadMapping(value: string) { setSchema(value); setResult(undefined); }
  return <div className="tool-stack">
    <form className="tool-panel tool-stack" onSubmit={(event) => {
      event.preventDefault();
      try {
        if (!schema.trim() && /\p{Script=Devanagari}/u.test(source)) {
          const text = source.normalize("NFC");
          setOutput(text);
          setResult({ text, applied: 0, unresolved: [] });
          setMessage("Unicode मराठी मजकूर Logo Studio किंवा Reel Builder साठी तयार आहे.");
          return;
        }
        const map = parseLegacyMap(schema);
        const converted = convertLegacyMarathi(source, map);
        setOutput(converted.text);
        setResult(converted);
        setMessage(`${map.label} · ${converted.applied} rules लागू झाले.`);
      } catch (error) {
        setResult(undefined);
        setMessage(error instanceof Error ? error.message : "Mapping वापरता आला नाही.");
      }
    }}>
      <h3>AMS किंवा legacy देवनागरी ते Unicode</h3>
      <p>मराठी Unicode मजकूर थेट वापरा. जुन्या AMS किंवा Infinity encoding साठी मूळ font चा mapping निवडा किंवा जोडा. रूपांतर या device वर होते.</p>
      <label className="field-stack">Legacy मजकूर<textarea value={source} onChange={(event) => { setSource(event.target.value); setResult(undefined); }} maxLength={50_000} rows={6} required /></label>
      {!!Object.keys(saved).length && <label className="field-stack">जतन केलेला font mapping<select value="" onChange={(event) => loadMapping(saved[event.target.value])}>
        <option value="">Mapping निवडा</option>{Object.keys(saved).map((name) => <option key={name}>{name}</option>)}
      </select></label>}
      <label className="field-stack">Font mapping JSON<textarea value={schema} onChange={(event) => loadMapping(event.target.value)} rows={4} maxLength={400_000} /></label>
      <div className="tool-actions">
        <label className="field-stack">Mapping file उघडा<input type="file" accept=".json,application/json" onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file || file.size > 800_000) { setMessage("800 KB पर्यंतची JSON file निवडा."); return; }
          void file.text().then(loadMapping).catch(() => setMessage("Mapping file वाचता आली नाही."));
          event.currentTarget.value = "";
        }} /></label>
        <button className="secondary-button" type="button" onClick={() =>
          downloadBlob(new Blob([exampleLegacyMap], { type: "application/json" }), "legacy-mapping-format-example.json")}>Mapping format नमुना</button>
        <button className="secondary-button" type="button" disabled={!schema.trim()} onClick={() => {
          try {
            const map = parseLegacyMap(schema);
            const next = { ...saved, [map.label]: schema };
            localStorage.setItem(store, JSON.stringify(next));
            setSaved(next);
            setMessage(`${map.label} mapping या workspace मध्ये जतन झाला.`);
          } catch (error) { setMessage(error instanceof Error ? error.message : "Mapping जतन झाला नाही."); }
        }}>Mapping जतन करा</button>
        <button className="primary-button">Unicode मध्ये रूपांतर करा</button>
      </div>
    </form>
    {message && <p className="tool-feedback" role="status">{message}</p>}
    {result && <section className="tool-panel tool-stack">
      <label className="field-stack">Unicode मजकूर<textarea lang="mr" value={output} rows={6} onChange={(event) => setOutput(event.target.value)} /></label>
      {!!result.unresolved.length && <p>हाताने तपासा · {result.unresolved.slice(0, 40).join(" · ")}</p>}
      <div className="tool-actions">
        <button className="secondary-button" onClick={() => downloadBlob(new Blob([output], { type: "text/plain;charset=utf-8" }), "marathi-unicode.txt")}>Unicode TXT डाउनलोड करा</button>
        <button className="primary-button" onClick={() => onUse(output)}>Reel Builder मध्ये वापरा</button>
        <button className="primary-button" disabled={!output.trim()} onClick={() => onLogo(output)}>Logo Studio मध्ये वापरा</button>
      </div>
    </section>}
  </div>;
}
