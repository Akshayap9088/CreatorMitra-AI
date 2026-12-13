import { useEffect, useRef, useState } from "react";
import { frames, layouts, logoStyleCount, makeLogo, paintLogo, palettes, stickers, styleAt } from "./logoDesign";
import type { LogoDesign } from "./logoDesign";
import { downloadBlob, loadReelVisual } from "./reel";
import { bundledFonts } from "./ReelSubtitleTools";
import { readEditorProject, writeEditorProject } from "./reelProject";
import type { EditorFont } from "./reelProject";
import type { TypingProps } from "./ResearchPanel";
import { safePin } from "./SceneVisualTools";
import { prepareMarathiFont } from "./bundledFont";
import { mergeFonts, useFontLibrary } from "./FontLibrary";

type Pin = { id: string; title: string; link: string; thumbnail?: string };
type LogoProject = { design: LogoDesign; fonts: EditorFont[]; asset?: File; references: Pin[] };
const pageSize = 6;
const showcase = [300, 1706, 4354, 8062, 12191, 14999];

function LogoPreview({ design, asset, name, size = 512 }: { design: LogoDesign; asset?: File; name: string; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const cleanup: Array<() => void> = [];
    const context = canvas.current?.getContext("2d");
    if (context) {
      paintLogo(context, design);
      void Promise.all([
        loadReelVisual(asset, cleanup, controller.signal),
        prepareMarathiFont(design.font, design.bold ? 700 : 400).catch(() => undefined),
        design.tagline ? prepareMarathiFont("Noto Sans Devanagari", 600).catch(() => undefined) : undefined,
      ])
        .then(([image]) => { if (!controller.signal.aborted) paintLogo(context, design, image); })
        .catch(() => undefined);
    }
    return () => { controller.abort(); cleanup.forEach((close) => close()); };
  }, [design, asset]);
  return <canvas ref={canvas} width={size} height={size} aria-label={name} role="img" />;
}

export default function LogoStudio({ workspace, seed, typingProps, token, onReel }: {
  workspace: string; seed: string; typingProps: TypingProps; token: string; onReel: (file: File) => void;
}) {
  const puneri = workspace === "Puneri Khaugalli";
  const title = puneri ? "पुणेरी खाऊगल्ली" : "सातारा ब्लॉगर्स";
  const [project, setProject] = useState<LogoProject>({
    design: { title: seed || title, tagline: "", sticker: puneri ? 6 : 0, palette: puneri ? 2 : 0, frame: 0, layout: 0, font: "Kalam", bold: true, transparent: false },
    fonts: [], references: [],
  });
  const [ready, setReady] = useState(false);
  const [loadedFont, setLoadedFont] = useState("");
  const [fontQuery, setFontQuery] = useState("");
  const [inspiration, setInspiration] = useState("");
  const [pinUrl, setPinUrl] = useState("");
  const [searchResults, setSearchResults] = useState<Pin[]>([]);
  const [status, setStatus] = useState("");
  const [exporting, setExporting] = useState(false);
  const [searching, setSearching] = useState(false);
  const [page, setPage] = useState(-1);
  const storageKey = `logo:${workspace}`;
  const latest = useRef(project);
  const seedText = useRef(seed);
  const library = useFontLibrary();
  const { design, asset, references } = project;
  const fonts = mergeFonts(library.fonts, project.fonts);
  const edit = (value: Partial<LogoDesign>) => setProject((current) => ({ ...current, design: { ...current.design, ...value } }));
  useEffect(() => {
    let active = true;
    void readEditorProject<LogoProject>(storageKey).then((saved) => {
      if (active && saved) {
        if (saved.fonts?.length) library.addFonts(saved.fonts);
        setProject({ ...saved, design: { ...saved.design, title: seedText.current || saved.design.title } });
      }
    }).catch(() => { if (active) setStatus("जतन केलेला लोगो उघडता आला नाही."); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [storageKey]);
  useEffect(() => {
    latest.current = project;
    if (!ready) return;
    const timer = window.setTimeout(() => {
      void writeEditorProject(storageKey, project).catch(() => setStatus("लोगो या browser मध्ये जतन करता आला नाही."));
    }, 300);
    return () => clearTimeout(timer);
  }, [ready, project, storageKey]);
  useEffect(() => {
    if (ready) return () => { void writeEditorProject(storageKey, latest.current).catch(() => undefined); };
  }, [ready, storageKey]);

  const custom = fonts.find((font) => font.id === design.font);
  useEffect(() => {
    if (!custom) return;
    let active = true;
    void prepareMarathiFont(custom.id, 400).then(() => { if (active) setLoadedFont(custom.id); })
      .catch(() => { if (active) setStatus("हा font उघडता आला नाही. दुसरी font file निवडा."); });
    return () => { active = false; };
  }, [custom]);
  const preview = custom && loadedFont !== custom.id ? { ...design, font: "Kalam" } : design;
  const fontOptions = [...bundledFonts.map(([name, weight]) => ({ id: name, name, weight })),
    ...fonts.map(({ id, name }) => ({ id, name, weight: 400 }))].filter(({ name, id }) => id === design.font || name.toLocaleLowerCase().includes(fontQuery.trim().toLocaleLowerCase()));
  const term = `${inspiration.trim() || design.title.trim() || title} मराठी लोगो lettering`.slice(0, 150);
  const choices = page < 0 ? showcase : Array.from({ length: pageSize }, (_, index) => page * pageSize + index);

  function addFonts(files: File[]) {
    const known = new Set(fonts.map(({ file }) => `${file.name}/${file.size}/${file.lastModified}`));
    const additions = files.flatMap((file): EditorFont[] => {
      const key = `${file.name}/${file.size}/${file.lastModified}`;
      if (known.has(key) || !/\.(ttf|otf|woff2?)$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024) return [];
      known.add(key);
      return [{ id: `logo-font-${crypto.randomUUID()}`, name: file.name.replace(/\.[^.]+$/, ""), file }];
    });
    if (additions.length) { library.addFonts(additions); edit({ font: additions[0].id }); }
    setStatus(additions.length ? `${additions.length} fonts जोडले.` : "नवीन TTF, OTF, WOFF किंवा WOFF2 file निवडा. प्रत्येक file कमाल 10 MB.");
  }

  async function exportLogo(toReel: boolean) {
    setExporting(true);
    try {
      await Promise.all([
        prepareMarathiFont(design.font, design.bold ? 700 : 400),
        design.tagline ? prepareMarathiFont("Noto Sans Devanagari", 600) : undefined,
      ]);
      const blob = await makeLogo(design, toReel ? 1080 : 2048, asset);
      if (toReel) onReel(new File([blob], "creatormitra-logo.png", { type: "image/png" }));
      else { downloadBlob(blob, "creatormitra-logo.png"); setStatus("2048 × 2048 PNG तयार झाला."); }
    } catch (error) { setStatus(error instanceof Error ? error.message : "Logo export अयशस्वी."); }
    finally { setExporting(false); }
  }

  function saveReference(pin: Pin) {
    const link = safePin(pin.link);
    if (!link) { setStatus("वैध HTTPS Pinterest link द्या."); return; }
    setProject((current) => ({ ...current, references: [{ ...pin, link }, ...current.references.filter((item) => item.link !== link)].slice(0, 50) }));
    setPinUrl("");
    setStatus("Pinterest संदर्भ जतन झाला.");
  }

  return <div className="tool-stack logo-studio" aria-busy={!ready}>
    <div className="logo-workbench">
      <section className="tool-panel tool-stack logo-controls">
        <h3>मराठी लोगो तयार करा</h3>
        <label className="field-stack">लोगो नाव<input {...typingProps(design.title, (value) => edit({ title: value }))} maxLength={80} /></label>
        <label className="field-stack">टॅगलाइन<input {...typingProps(design.tagline, (value) => edit({ tagline: value }))} maxLength={100} /></label>
        <div className="tool-actions">
          <button type="button" className="primary-button" onClick={() => {
            const tag = `${design.title} ${design.tagline}`.toLowerCase();
            const food = /मिसळ|खाऊ|खाद्य|चहा|food|misal/u.test(tag);
            const trek = /किल्ला|राजगड|सह्याद्री|trek|fort/u.test(tag);
            const chosen = styleAt(Math.floor(Math.random() * logoStyleCount));
            setProject((current) => ({ ...current, design: { ...current.design, ...chosen, layout: 0,
              sticker: food ? 6 : trek ? 0 : chosen.sticker, palette: food ? 2 : trek ? 0 : chosen.palette,
              ink: undefined, accent: undefined, background: undefined,
            } }));
            setPage(-1);
          }}>नावावरून लोगो तयार करा</button>
          <button type="button" className="secondary-button" onClick={() => {
            const index = Math.floor(Math.random() * logoStyleCount);
            edit({ ...styleAt(index), ink: undefined, accent: undefined, background: undefined });
            setPage(Math.floor(index / pageSize));
          }}>नवीन style दाखवा</button>
        </div>
        <div className="editor-grid">
          <label className="field-stack">Sticker<select value={design.sticker} onChange={(event) => edit({ sticker: Number(event.target.value) })}>{stickers.map(([name], index) => <option value={index} key={name}>{name}</option>)}</select></label>
          <label className="field-stack">Palette<select value={design.palette} onChange={(event) => edit({ palette: Number(event.target.value), ink: undefined, accent: undefined, background: undefined })}>{palettes.map(([name], index) => <option value={index} key={name}>{name}</option>)}</select></label>
          <label className="field-stack">Frame<select value={design.frame} onChange={(event) => edit({ frame: Number(event.target.value) })}>{frames.map((name, index) => <option value={index} key={name}>{name}</option>)}</select></label>
          <label className="field-stack">Layout<select value={design.layout} onChange={(event) => edit({ layout: Number(event.target.value) })}>{layouts.map((name, index) => <option value={index} key={name}>{name}</option>)}</select></label>
        </div>
        <div className="logo-colors">
          <label className="field-stack">अक्षरांचा रंग<input type="color" value={design.ink ?? palettes[design.palette][2]} onChange={(event) => edit({ ink: event.target.value })} /></label>
          <label className="field-stack">Sticker रंग<input type="color" value={design.accent ?? palettes[design.palette][3]} onChange={(event) => edit({ accent: event.target.value })} /></label>
          <label className="field-stack">पार्श्वभूमी<input type="color" value={design.background ?? palettes[design.palette][1]} onChange={(event) => edit({ background: event.target.value })} /></label>
        </div>
        <div className="tool-actions">
          <label className="inline-check"><input type="checkbox" checked={design.bold} onChange={(event) => edit({ bold: event.target.checked })} /> Bold</label>
          <label className="inline-check"><input type="checkbox" checked={design.transparent} onChange={(event) => edit({ transparent: event.target.checked })} /> Transparent PNG</label>
        </div>
      </section>
      <section className="tool-panel tool-stack logo-stage">
        <h3>Logo preview</h3>
        <LogoPreview design={preview} asset={asset} name="Logo preview" />
        <div className="tool-actions">
          <button type="button" className="primary-button" disabled={!ready || !design.title.trim() || exporting || Boolean(custom && loadedFont !== custom.id)} onClick={() => void exportLogo(false)}>PNG डाउनलोड करा</button>
          <button type="button" className="secondary-button" disabled={!ready || !design.title.trim() || exporting || Boolean(custom && loadedFont !== custom.id)} onClick={() => void exportLogo(true)}>Reel मध्ये लोगो लावा</button>
        </div>
      </section>
    </div>
    <section className="tool-panel tool-stack">
      <div className="tool-section-heading"><h3>लोगो शैली</h3><span>{logoStyleCount.toLocaleString("en-IN")} combinations</span></div>
      <div className="logo-samples">{choices.map((index) => <button type="button" key={index} aria-label={`लोगो शैली ${index + 1}`} onClick={() => edit({ ...styleAt(index), ink: undefined, accent: undefined, background: undefined })}>
        <LogoPreview design={{ ...preview, ...styleAt(index), ink: undefined, accent: undefined, background: undefined, transparent: false }} name="" size={144} />
        <span>{stickers[styleAt(index).sticker][0]} · {frames[styleAt(index).frame]}</span>
      </button>)}</div>
      <div className="tool-actions">
        <button type="button" className="secondary-button" disabled={page < 1} onClick={() => setPage((value) => value - 1)}>आधीच्या शैली</button>
        <button type="button" className="secondary-button" disabled={page >= logoStyleCount / pageSize - 1} onClick={() => setPage((value) => value + 1)}>पुढच्या शैली</button>
        <label className="field-stack">शैली क्रमांक<input type="number" min={1} max={logoStyleCount} placeholder="1–15000" onChange={(event) => {
          const index = event.target.valueAsNumber - 1;
          if (Number.isInteger(index) && index >= 0 && index < logoStyleCount) {
            setPage(Math.floor(index / pageSize));
            edit({ ...styleAt(index), ink: undefined, accent: undefined, background: undefined });
          }
        }} /></label>
      </div>
    </section>
    <section className="tool-panel tool-stack">
      <h3>Marathi calligraphy fonts आणि stickers</h3>
      <div className="editor-grid">
        <label className="field-stack">लोगो font शोधा<input type="search" value={fontQuery} placeholder="Kalam, Amita, AMS, Infinity" onChange={(event) => setFontQuery(event.target.value)} /></label>
        <label className="field-stack">Logo font<select value={design.font} onChange={(event) => {
          const next = fontOptions.find(({ id }) => id === event.target.value);
          if (next) edit({ font: next.id, bold: next.weight === 700 });
        }}>{fontOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="field-stack">AMS / Infinity / Unicode font files जतन करा<input type="file" multiple accept=".ttf,.otf,.woff,.woff2" onChange={(event) => { addFonts(Array.from(event.target.files ?? [])); event.target.value = ""; }} /></label>
        <label className="field-stack">स्वतःचा sticker जोडा<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(event) => {
          const file = event.target.files?.[0];
          if (file?.size && file.size <= 10 * 1024 * 1024 && /^(image\/(png|jpeg|webp|svg\+xml))$/.test(file.type)) setProject((current) => ({ ...current, asset: file }));
          else if (file) setStatus("10 MB पर्यंतची PNG, JPG, WebP किंवा SVG file निवडा.");
          event.currentTarget.value = "";
        }} /></label>
      </div>
      <p className="subtext">{bundledFonts.length} bundled देवनागरी fonts · {fonts.length} imported fonts</p>
      {asset && <div className="tool-actions"><span>{asset.name}</span><button type="button" className="secondary-button" onClick={() => setProject((current) => ({ ...current, asset: undefined }))}>Custom sticker काढा</button></div>}
    </section>
    <section className="tool-panel tool-stack">
      <h3>Pinterest logo संदर्भ</h3>
      <label className="field-stack">Logo inspiration शोधा<input value={inspiration} onChange={(event) => setInspiration(event.target.value)} maxLength={120} placeholder={term} /></label>
      <div className="tool-actions">
        <a href={`https://www.pinterest.com/search/pins/?q=${encodeURIComponent(term)}`} target="_blank" rel="noreferrer">Pinterest वर logo संदर्भ शोधा ↗</a>
        {token && <button type="button" className="secondary-button" disabled={searching} onClick={() => {
          setSearching(true);
          const params = new URLSearchParams({ workspace, term });
          void fetch(`${import.meta.env.VITE_API_BASE_URL ?? ""}/api/advanced/pinterest/references?${params}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) })
            .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Pinterest preview मिळाले नाही."); setSearchResults(data.items); })
            .catch((error) => setStatus(error.message)).finally(() => setSearching(false));
        }}>Pinterest previews पहा</button>}
      </div>
      {!!searchResults.length && <div className="pin-grid">{searchResults.map((pin) => <article key={pin.id}><a href={pin.link} target="_blank" rel="noreferrer">{pin.thumbnail && <img src={pin.thumbnail} alt="" loading="lazy" />}{pin.title}</a><button type="button" className="secondary-button" onClick={() => saveReference(pin)}>संदर्भ जतन करा</button></article>)}</div>}
      <label className="field-stack">Pinterest Pin URL<input type="url" value={pinUrl} onChange={(event) => setPinUrl(event.target.value)} /></label>
      <button type="button" className="secondary-button" disabled={!pinUrl.trim()} onClick={() => saveReference({ id: pinUrl, link: pinUrl, title: "Pinterest Pin" })}>Pin जतन करा</button>
      {references.length > 0 && <ul className="logo-references">{references.map((pin) => <li key={pin.link}>
        <a href={pin.link} target="_blank" rel="noreferrer">{pin.title} ↗</a><button type="button" className="secondary-button" onClick={() => setProject((current) => ({ ...current, references: current.references.filter((item) => item.link !== pin.link) }))}>काढा</button>
      </li>)}</ul>}
    </section>
    {status && <p role="status" className="tool-feedback">{status}</p>}
  </div>;
}
