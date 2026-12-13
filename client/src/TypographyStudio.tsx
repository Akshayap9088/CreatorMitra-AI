import { useState } from "react";
import type { CSSProperties } from "react";
import { captionPresets, latinFonts } from "./captionPresets";
import type { CaptionPreset } from "./captionPresets";
import { bundledFonts } from "./ReelSubtitleTools";
import type { EditorFont } from "./reelProject";
import type { CueStyle, ReelStyle } from "./reel";

function readList<T>(key: string): T[] {
  try { const value = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(value) ? value : []; } catch { return []; }
}
const styleKey = "creatormitra:caption-presets-v1";
const favouriteKey = "creatormitra:font-favourites-v1";
const recentKey = "creatormitra:recent-caption-fonts-v1";

export default function TypographyStudio({ style, fonts, apply, insertTitle }: { style: ReelStyle; fonts: EditorFont[]; apply: (style: CueStyle, all: boolean) => void; insertTitle: (text: string, style: CueStyle) => void }) {
  const [saved, setSaved] = useState(() => readList<CaptionPreset>(styleKey));
  const [favourite, setFavourite] = useState(() => readList<string>(favouriteKey));
  const [recent, setRecent] = useState(() => readList<string>(recentKey));
  const [styleName, setStyleName] = useState("");
  const [selected, setSelected] = useState(captionPresets[0].id);
  const [fontFilter, setFontFilter] = useState("all");
  const [sample, setSample] = useState("PUBLIC · मराठी Caption\nविश्वासाची नवी सुरुवात");
  const [message, setMessage] = useState("");
  const presets = [...captionPresets, ...saved];
  const preset = presets.find(({ id }) => id === selected) ?? presets[0];
  const families = [...bundledFonts.map(([name]) => ({ name, id: name })), ...fonts];
  const shown = families.filter(({ id }) => fontFilter === "all" || id === style.font || (fontFilter === "favourite" ? favourite : recent).includes(id));

  function save<T>(key: string, items: T[], set: (value: T[]) => void) {
    set(items);
    try { localStorage.setItem(key, JSON.stringify(items)); } catch { setMessage("या browser मध्ये कायमचे जतन झाले नाही."); }
  }

  return <details className="tool-panel editor-details" id="typography-studio">
    <summary>Marathi Text &amp; Typography Studio</summary>
    <div className="tool-stack">
      <div className="tool-section-heading"><h3>Subtitle आणि title presets</h3><span>{captionPresets.length} styles</span></div>
      <label className="field-stack">Font preview मजकूर<textarea rows={2} maxLength={120} value={sample} onChange={(event) => setSample(event.target.value)} /></label>
      <div className="caption-preset-grid">{presets.map((item) => {
        const look = item.style.subtitle;
        const css = { "--sample-ink": look?.color, "--sample-accent": look?.accentLines ? look.accentColor : look?.color,
          "--sample-bg": look?.opacity ? look.background : "#171a1b", "--sample-font": `"${look?.englishFont ?? ""}", "${item.style.font ?? "Noto Sans Devanagari"}", sans-serif`,
          "--sample-weight": look?.weight ?? 700, "--sample-stroke": look?.outline ? "1px #111" : "0 transparent" } as CSSProperties;
        return <button type="button" key={item.id} aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
          <span aria-hidden="true" className="caption-preset-sample" style={css}>{sample.split("\n").slice(0, 2).map((line, index) => <b key={index}>{line}</b>)}</span>{item.name}
        </button>;
      })}</div>
      <div className="tool-actions">
        <button className="secondary-button" type="button" onClick={() => apply(preset.style, false)}>निवडलेल्या clip वर style लावा</button>
        <button className="primary-button" type="button" onClick={() => apply(preset.style, true)}>सर्व subtitles वर style लावा</button>
        <button className="secondary-button" type="button" disabled={!sample.trim()} onClick={() => insertTitle(sample.trim(), preset.style)}>Animated title scene जोडा</button>
      </div>
      <div className="editor-grid">
        <label className="field-stack">Font गट<select value={fontFilter} onChange={(event) => setFontFilter(event.target.value)}><option value="all">मराठी आणि custom</option><option value="favourite">आवडते</option><option value="recent">अलीकडे वापरलेले</option></select></label>
        <label className="field-stack">Studio Devanagari font<select value={style.font} onChange={(event) => {
          const font = event.target.value;
          save(recentKey, [font, ...recent.filter((id) => id !== font)].slice(0, 12), setRecent);
          apply({ ...style, font }, false);
        }}>{shown.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="field-stack">English display font<select value={style.subtitle?.englishFont ?? ""} onChange={(event) => apply({ ...style, subtitle: { ...style.subtitle, englishFont: event.target.value || undefined } }, false)}>
          <option value="">Use clip typeface</option>{latinFonts.map((font) => <option key={font}>{font}</option>)}
        </select></label>
        <button type="button" className="secondary-button" onClick={() => save(favouriteKey,
          favourite.includes(style.font) ? favourite.filter((font) => font !== style.font) : [...favourite, style.font], setFavourite)}>{favourite.includes(style.font) ? "आवडीतून काढा" : "Font आवडीत जतन करा"}</button>
      </div>
      <div className="tool-actions"><label className="field-stack">Custom style नाव<input maxLength={48} value={styleName} onChange={(event) => setStyleName(event.target.value)} /></label>
        <button type="button" className="secondary-button" disabled={!styleName.trim()} onClick={() => {
          const { font, size, align, position, subtitle, x, y } = style;
          const next = { id: crypto.randomUUID(), name: styleName.trim(), style: { font, size, align, position, subtitle, x, y } };
          save(styleKey, [...saved, next], setSaved); setSelected(next.id); setStyleName("");
        }}>Custom style जतन करा</button></div>
      {message && <p role="status">{message}</p>}
    </div>
  </details>;
}
