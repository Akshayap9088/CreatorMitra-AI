import { useMemo, useState } from "react";
import { defaultSubtitle } from "./reel";
import type { ReelStyle, SubtitleStyle } from "./reel";
import type { EditorFont } from "./reelProject";

export const bundledFonts = [
  ["Noto Sans Devanagari", 700], ["Noto Serif Devanagari", 700], ["Mukta", 700],
  ["Amita", 400], ["Modak", 400], ["Rajdhani", 700], ["Kalam", 700],
  ["Tiro Devanagari Marathi", 400], ["Martel", 700], ["Baloo 2", 700], ["Yatra One", 400],
  ["Eczar", 700], ["Gotu", 400], ["Khand", 700], ["Kurale", 400], ["Laila", 700],
  ["Rozha One", 400], ["Sahitya", 700], ["Sarpanch", 700], ["Tiro Devanagari Hindi", 400], ["Hind", 700],
] as const;

type DeviceFont = { fullName: string; family: string; postscriptName: string; blob: () => Promise<Blob> };
type LocalFontsWindow = Window & { queryLocalFonts?: () => Promise<DeviceFont[]> };

export default function ReelSubtitleTools({ style, fonts, customFont, onStyle, onFonts }: {
  style: ReelStyle;
  fonts: EditorFont[];
  customFont?: File;
  onStyle: (style: ReelStyle) => void;
  onFonts: (fonts: EditorFont[], select: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [local, setLocal] = useState<DeviceFont[]>([]);
  const [selectedLocal, setSelectedLocal] = useState("");
  const [message, setMessage] = useState("");
  const localApi = (window as LocalFontsWindow).queryLocalFonts;
  const subtitle = style.subtitle ?? defaultSubtitle;
  const all = useMemo(() => [
    ...bundledFonts.map(([name, weight]) => ({ id: name, name, weight })),
    ...fonts.map(({ id, name }) => ({ id, name, weight: 700 as const })),
    ...(customFont ? [{ id: "Imported subtitle font", name: customFont.name, weight: 700 as const }] : []),
  ], [fonts, customFont]);
  const normalized = query.trim().toLowerCase();
  const matched = all.filter(({ id, name }) => id === style.font || name.toLowerCase().includes(normalized));
  const localMatches = local.filter((font) => `${font.fullName} ${font.family}`.toLowerCase().includes(normalized)).slice(0, 200);
  const patch = (value: Partial<SubtitleStyle>) => onStyle({ ...style, subtitle: { ...subtitle, ...value } });

  function addFonts(entries: { name: string; file: File }[]) {
    const keys = new Set(fonts.map(({ file }) => `${file.name}:${file.size}:${file.lastModified}`));
    const imported: EditorFont[] = [];
    for (const entry of entries) {
      const { file, name } = entry;
      if (!file.size || file.size > 10 * 1024 * 1024 || !/\.(ttf|otf|woff2?)$/i.test(file.name)) continue;
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (keys.has(key)) continue;
      keys.add(key);
      imported.push({ id: `reel-font-${crypto.randomUUID()}`, name, file });
    }
    if (!imported.length) { setMessage("नवीन Unicode TTF, OTF, WOFF किंवा WOFF2 fonts निवडा (प्रत्येकी कमाल 10 MB)."); return; }
    onFonts([...fonts, ...imported], imported[0].id);
    setQuery("");
    setMessage(`${imported.length} fonts project मध्ये जोडले.`);
  }

  return <section className="tool-panel tool-stack reel-type-tools" aria-labelledby="subtitle-tools-title">
    <div className="tool-section-heading"><h3 id="subtitle-tools-title">Subtitle styles</h3><span>{all.length} project fonts</span></div>
    <label className="field-stack">Font शोधा<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="उदा. Kalam, Modak, AMS" /></label>
    <div className="editor-grid">
      <label className="field-stack">Subtitle font<select value={style.font} onChange={(event) => {
        const chosen = all.find(({ id }) => id === event.target.value);
        if (chosen) onStyle({ ...style, font: chosen.id, subtitle: { ...subtitle, weight: chosen.weight } });
      }}>{matched.map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}</select></label>
      <label className="field-stack">अक्षर आकार<select value={style.size} onChange={(event) => onStyle({ ...style, size: Number(event.target.value) })}>
        <option value={34}>लहान</option><option value={44}>मध्यम</option><option value={52}>मोठा</option><option value={64}>Headline</option>
      </select></label>
      <label className="field-stack">मजकूर alignment<select value={style.align} onChange={(event) => onStyle({ ...style, align: event.target.value as CanvasTextAlign })}>
        <option value="left">डावे</option><option value="center">मध्य</option><option value="right">उजवे</option>
      </select></label>
      <label className="field-stack">Subtitle स्थान<select value={style.position} onChange={(event) => onStyle({ ...style, position: event.target.value as ReelStyle["position"] })}>
        <option value="top">वर</option><option value="center">मध्य</option><option value="bottom">खाली</option>
      </select></label>
      <label className="field-stack">Subtitle रंग<input type="color" value={subtitle.color} onChange={(event) => patch({ color: event.target.value })} /></label>
      <label className="field-stack">Subtitle background रंग<input type="color" value={subtitle.background} onChange={(event) => patch({ background: event.target.value })} /></label>
      <label className="field-stack">Background opacity<input type="range" min="0" max="1" step=".05" value={subtitle.opacity} onChange={(event) => patch({ opacity: Number(event.target.value) })} /></label>
      <label className="field-stack">Subtitle motion<select value={subtitle.motion} onChange={(event) => patch({ motion: event.target.value as SubtitleStyle["motion"] })}>
        <option value="none">स्थिर</option><option value="fade">Fade</option><option value="rise">Slide up</option><option value="pop">Pop</option><option value="highlight">शब्द highlight</option>
      </select></label>
    </div>
    <div className="tool-actions">
      <label className="inline-check"><input type="checkbox" checked={subtitle.outline} onChange={(event) => patch({ outline: event.target.checked })} /> अक्षरांची outline</label>
      <label className="inline-check"><input type="checkbox" checked={subtitle.weight === 700} onChange={(event) => patch({ weight: event.target.checked ? 700 : 400 })} /> Bold</label>
    </div>
    <label className="field-stack">स्वतःचे Unicode fonts<input type="file" multiple accept=".ttf,.otf,.woff,.woff2" onChange={(event) => {
      addFonts(Array.from(event.target.files ?? []).map((file) => ({ file, name: file.name.replace(/\.(ttf|otf|woff2?)$/i, "") })));
      event.currentTarget.value = "";
    }} /></label>
    <div className="tool-actions">
      <button className="secondary-button" type="button" disabled={!localApi} onClick={() => {
        if (!localApi) return;
        void localApi.call(window).then((items) => { setLocal(items); setMessage(`${items.length} device font faces. नाव शोधून हवा असलेला font project मध्ये जोडा.`); })
          .catch(() => setMessage("Device fonts साठी browser ची परवानगी मिळाली नाही. Font files निवडूनही जोडता येतात."));
      }}>Device fonts शोधा</button>
    </div>
    {local.length > 0 && <div className="tool-actions">
      <label className="field-stack">Device font<select value={selectedLocal} onChange={(event) => setSelectedLocal(event.target.value)}>
        <option value="">Font निवडा</option>
        {localMatches.map((item) => <option key={item.postscriptName} value={item.postscriptName}>{item.fullName}</option>)}
      </select></label>
      <button className="secondary-button" type="button" disabled={!selectedLocal} onClick={() => {
        const item = local.find((font) => font.postscriptName === selectedLocal);
        if (item) void item.blob().then((blob) => addFonts([{ name: item.fullName, file: new File([blob], `${item.postscriptName}.ttf`, { lastModified: 0 }) }]))
          .catch(() => setMessage("निवडलेला device font वाचता आला नाही."));
      }}>निवडलेला font जोडा</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </section>;
}
