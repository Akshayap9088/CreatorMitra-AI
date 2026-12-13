import { captionRange, defaultSubtitle } from "./reel";
import type { CueStyle, ReelStyle, Scene, SubtitleCue, SubtitleStyle } from "./reel";
import { bundledFonts } from "./ReelSubtitleTools";
import type { EditorFont } from "./reelProject";
import type { TypingProps } from "./ResearchPanel";

const motions: Array<[SubtitleStyle["motion"], string]> = [
  ["none", "स्थिर"], ["fade", "Fade"], ["rise", "Slide up"], ["pop", "Pop"], ["highlight", "शब्द highlight"], ["slide", "Slide left"], ["reveal", "Reveal"],
];

export default function CaptionTimelineTools({ scene, cueId, select, update, fonts, global, typingProps, time }: {
  scene: Scene; cueId: string; select: (id: string) => void; update: (patch: Partial<Scene>) => void;
  fonts: EditorFont[]; global: ReelStyle; typingProps: TypingProps; time: () => number;
}) {
  const primary: SubtitleCue = { id: "primary", text: scene.caption, ...captionRange(scene), style: scene.captionStyle };
  const cues = scene.cues ?? [];
  const active = cues.find((cue) => cue.id === cueId) ?? primary;
  const override = active.style ?? {};
  const look = override.subtitle ?? {};
  const families = [...bundledFonts.map(([name]) => ({ id: name, name })), ...fonts];

  function change(next: Partial<SubtitleCue>) {
    if (active.id === "primary") {
      update({ ...(next.text === undefined ? {} : { caption: next.text }), ...(next.start === undefined ? {} : { captionIn: next.start }),
        ...(next.end === undefined ? {} : { captionOut: next.end }), ...("style" in next ? { captionStyle: next.style } : {}) });
    } else update({ cues: cues.map((cue) => cue.id === active.id ? { ...cue, ...next, generated: false } : cue) });
  }
  const paint = (style: Partial<SubtitleStyle>) => change({ style: { ...override, subtitle: { ...look, ...style } } });
  const format = (style: CueStyle) => change({ style: { ...override, ...style } });

  function replaceActive(replacements: SubtitleCue[], drop: string[] = []) {
    update({ ...(active.id === "primary" || drop.includes("primary") ? { caption: "", captionIn: undefined, captionOut: undefined } : {}),
      cues: [...cues.filter((cue) => cue.id !== active.id && !drop.includes(cue.id)), ...replacements].sort((a, b) => a.start - b.start) });
    select(replacements[0].id);
  }
  const next = [primary, ...cues].filter((cue) => cue.id !== active.id && cue.text.trim() && cue.start >= active.end - 0.001)
    .sort((a, b) => a.start - b.start)[0];

  function split(at: number) {
    const words = active.text.trim().split(/\s+/u);
    if (words.length < 2) return;
    const point = at > active.start && at < active.end ? at : (active.start + active.end) / 2;
    const cut = active.words?.length === words.length ? active.words.findIndex((word) => (word.start + word.end) / 2 >= point) : -1;
    const index = Math.max(1, Math.min(words.length - 1, cut > 0 ? cut : Math.round((point - active.start) / (active.end - active.start) * words.length)));
    replaceActive([
      { ...active, id: crypto.randomUUID(), text: words.slice(0, index).join(" "), end: point, words: active.words?.slice(0, index) },
      { ...active, id: crypto.randomUUID(), text: words.slice(index).join(" "), start: point, words: active.words?.slice(index) },
    ]);
  }

  return <section className="tool-panel tool-stack cue-inspector" aria-labelledby="cue-title">
    <div className="tool-section-heading"><h3 id="cue-title">Subtitle clips</h3><span>{cues.length + Number(Boolean(scene.caption.trim()))} clips</span></div>
    <div className="tool-actions">
      <label className="field-stack">Subtitle clip<select value={active.id} onChange={(event) => select(event.target.value)}>
        <option value="primary">मुख्य subtitle</option>
        {cues.map((cue, index) => <option key={cue.id} value={cue.id}>{index + 2} · {cue.text.slice(0, 36) || "नवीन subtitle"}</option>)}
      </select></label>
      <button className="secondary-button" type="button" disabled={cues.length >= 60} onClick={() => {
        const start = Math.max(0, Math.min(scene.seconds - 0.1, Math.round(time() * 10) / 10));
        const cue = { id: crypto.randomUUID(), start, end: Math.min(scene.seconds, start + 1.6), text: "" };
        update({ cues: [...cues, cue] }); select(cue.id);
      }}>Playhead वर subtitle जोडा</button>
      {active.id !== "primary" && <button className="secondary-button" type="button" onClick={() => { update({ cues: cues.filter(({ id }) => id !== active.id) }); select("primary"); }}>Subtitle clip हटवा</button>}
    </div>
    <div className="tool-actions">
      <button type="button" className="secondary-button" disabled={active.text.trim().split(/\s+/u).length < 2 || active.end <= active.start}
        onClick={() => split(Math.round(time() * 30) / 30)}>Subtitle split करा</button>
      <button type="button" className="secondary-button" disabled={!active.text.trim() || !next} onClick={() => {
        if (!next) return;
        replaceActive([{ ...active, id: crypto.randomUUID(), text: `${active.text.trim()}\n${next.text.trim()}`, end: next.end,
          words: active.words?.length && next.words?.length ? [...active.words, ...next.words] : undefined }], [next.id]);
      }}>पुढचा subtitle merge करा</button>
    </div>
    {active.id !== "primary" && <>
      <label className="field-stack">Clip मजकूर<textarea {...typingProps(active.text, (text) => change({ text: text.normalize("NFC") }))} rows={2} maxLength={500} /></label>
      <div className="editor-grid">
        <label className="field-stack">Clip सुरू (सेकंद)<input type="number" min={0} max={Math.min(scene.seconds, active.end)} step=".01" value={Number(active.start.toFixed(3))}
          onChange={(event) => change({ start: Math.max(0, Math.min(active.end, Number(event.target.value))) })} /></label>
        <label className="field-stack">Clip शेवट (सेकंद)<input type="number" min={active.start} max={scene.seconds} step=".01" value={Number(active.end.toFixed(3))}
          onChange={(event) => change({ end: Math.max(active.start, Math.min(scene.seconds, Number(event.target.value))) })} /></label>
      </div>
    </>}
    <div className="tool-actions">
      <button type="button" className="secondary-button" onClick={() => change({ style: { position: "bottom", subtitle: { motion: "highlight", outline: true, color: "#ffffff", accentColor: "#ffd84e", opacity: 0.52 } } })}>Karaoke</button>
      <button type="button" className="secondary-button" onClick={() => change({ style: { position: "top", align: "center", font: "Noto Sans Devanagari", size: 54,
        subtitle: { accentFont: "Kalam", accentColor: "#ffdd54", color: "#ffffff", accentLines: true, outline: true, shadow: true, opacity: 0, motion: "rise" } } })}>दोन रंगांची Calligraphy</button>
      <button type="button" className="secondary-button" onClick={() => change({ style: { position: "center", size: 64,
        subtitle: { motion: "pop", color: "#ffdd48", outline: true, shadow: true, opacity: 0 } } })}>Bold headline</button>
      <button type="button" className="secondary-button" onClick={() => change({ style: undefined })}>Project style वापरा</button>
    </div>
    {!!active.words?.length && <details className="editor-details"><summary>Word timestamps संपादित करा</summary><div className="caption-word-list">
      {active.words.map((word, index) => {
        const replace = (patch: Partial<typeof word>) => {
          const changed = active.words!.map((item, at) => at === index ? { ...item, ...patch } : item);
          const chunks = active.text.trim().split(/(\s+)/u);
          const text = patch.text === undefined ? active.text : chunks.length === changed.length * 2 - 1
            ? chunks.map((part, at) => at % 2 === 0 ? changed[at / 2].text : part).join("") : changed.map((item) => item.text).join(" ");
          change({ words: changed, text });
        };
        return <div className="caption-word" key={index}>
          <input aria-label={`Word ${index + 1}`} {...typingProps(word.text, (text) => replace({ text }))} />
          <input aria-label={`Word ${index + 1} start`} type="number" min={active.start} max={word.end} step=".01" value={Number(word.start.toFixed(3))}
            onChange={(event) => replace({ start: Math.max(active.start, Math.min(word.end, Number(event.target.value))) })} />
          <input aria-label={`Word ${index + 1} end`} type="number" min={word.start} max={active.end} step=".01" value={Number(word.end.toFixed(3))}
            onChange={(event) => replace({ end: Math.max(word.start, Math.min(active.end, Number(event.target.value))) })} />
        </div>;
      })}
    </div></details>}
    <div className="editor-grid">
      <label className="field-stack">Clip font<select value={override.font ?? ""} onChange={(event) => format({ font: event.target.value || undefined })}><option value="">Project font</option>{families.map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}</select></label>
      <label className="field-stack">Clip motion<select value={look.motion ?? global.subtitle?.motion ?? "none"} onChange={(event) => paint({ motion: event.target.value as SubtitleStyle["motion"] })}>{motions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label className="field-stack">Clip alignment<select value={override.align ?? global.align} onChange={(event) => format({ align: event.target.value as CanvasTextAlign })}><option value="left">डावे</option><option value="center">मध्य</option><option value="right">उजवे</option></select></label>
      <label className="field-stack">Clip स्थान<select value={override.position ?? global.position} onChange={(event) => format({ position: event.target.value as ReelStyle["position"] })}><option value="top">वर</option><option value="center">मध्य</option><option value="bottom">खाली</option></select></label>
      <label className="field-stack">Clip रंग<input type="color" value={look.color ?? global.subtitle?.color ?? defaultSubtitle.color} onChange={(event) => paint({ color: event.target.value })} /></label>
      <label className="field-stack">दुसऱ्या ओळीचा रंग<input type="color" value={look.accentColor ?? global.subtitle?.accentColor ?? global.accent} onChange={(event) => paint({ accentLines: true, accentColor: event.target.value })} /></label>
      <label className="field-stack">दुसऱ्या ओळीचा font<select value={("accentFont" in look ? look.accentFont : global.subtitle?.accentFont) ?? ""} onChange={(event) => paint({ accentLines: true, accentFont: event.target.value || undefined })}><option value="">Clip font</option>{families.map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}</select></label>
      <label className="field-stack">Clip अक्षर आकार<input type="range" min="28" max="94" step="1" value={override.size ?? global.size} onChange={(event) => format({ size: Number(event.target.value) })} /></label>
    </div>
    <details className="editor-details"><summary>Advanced clip typography</summary><div className="editor-grid">
      <label className="field-stack">Clip X<input type="range" min=".14" max=".86" step=".01" value={override.x ?? global.x ?? 0.5} onChange={(event) => format({ x: Number(event.target.value) })} /></label>
      <label className="field-stack">Clip Y<input type="range" min=".08" max=".85" step=".01" value={override.y ?? global.y ?? 0.5} onChange={(event) => format({ y: Number(event.target.value) })} /></label>
      <label className="field-stack">Outline width<input type="range" min="0" max=".24" step=".01" value={look.outlineWidth ?? 0.1} onChange={(event) => paint({ outline: Number(event.target.value) > 0, outlineWidth: Number(event.target.value) })} /></label>
      <label className="field-stack">Shadow blur<input type="range" min="0" max="1" step=".05" value={look.shadowBlur ?? 0} onChange={(event) => paint({ shadow: Number(event.target.value) > 0, shadowBlur: Number(event.target.value) })} /></label>
      <label className="field-stack">Clip background<input type="color" value={look.background ?? global.subtitle?.background ?? defaultSubtitle.background} onChange={(event) => paint({ background: event.target.value, opacity: look.opacity ?? 0.85 })} /></label>
      <label className="field-stack">Clip background opacity<input type="range" min="0" max="1" step=".05" value={look.opacity ?? global.subtitle?.opacity ?? defaultSubtitle.opacity} onChange={(event) => paint({ opacity: Number(event.target.value) })} /></label>
      <label className="inline-check"><input type="checkbox" checked={look.twoLines ?? global.subtitle?.twoLines ?? false} onChange={(event) => paint({ twoLines: event.target.checked })} /> दोन ओळी</label>
      <label className="inline-check"><input type="checkbox" checked={(look.weight ?? global.subtitle?.weight ?? 700) === 700} onChange={(event) => paint({ weight: event.target.checked ? 700 : 400 })} /> Clip Bold</label>
      <label className="field-stack">Line spacing<input type="range" min="1.1" max="2.1" step=".05" value={look.lineSpacing ?? 1.36} onChange={(event) => paint({ lineSpacing: Number(event.target.value) })} /></label>
      <label className="field-stack">Latin letter spacing<input type="range" min="0" max="8" step=".5" value={look.letterSpacing ?? 0} onChange={(event) => paint({ letterSpacing: Number(event.target.value) })} /></label>
      <label className="field-stack">एका ओळीत कमाल शब्द<input type="number" min="1" max="40" value={look.wordsPerLine ?? ""} onChange={(event) => paint({ wordsPerLine: Number(event.target.value) || undefined })} /></label>
      <label className="field-stack">एका ओळीत कमाल अक्षरे<input type="number" min="8" max="120" value={look.charsPerLine ?? ""} onChange={(event) => paint({ charsPerLine: Number(event.target.value) || undefined })} /></label>
      <label className="field-stack">Exit animation<select value={look.exit ?? "none"} onChange={(event) => paint({ exit: event.target.value as SubtitleStyle["exit"] })}><option value="none">स्थिर</option><option value="fade">Fade out</option><option value="slide">Slide out</option></select></label>
    </div></details>
  </section>;
}
