import type { AudioTrack, Sound } from "./reelAudio";
import type { LogoOverlay } from "./reel";

const sounds: Record<Sound, string> = { click: "Click", chime: "Chime", impact: "Impact" };

export default function ReelTrackTools({ tracks, duration, position, onTracks }: {
  tracks: AudioTrack[]; duration: number; position: () => number; onTracks: (value: AudioTrack[]) => void;
}) {
  function patch(id: string, value: Partial<AudioTrack>) {
    onTracks(tracks.map((track) => track.id === id ? { ...track, ...value } : track));
  }
  const start = () => Math.min(Math.max(0, duration - 0.1), Math.round(position() * 10) / 10);
  return <section className="tool-panel tool-stack" aria-labelledby="audio-track-title">
    <div className="tool-section-heading"><h3 id="audio-track-title">Audio tracks</h3><span>{tracks.length} tracks</span></div>
    <label className="field-stack">Audio tracks जोडा<input type="file" accept="audio/*" multiple onChange={(event) => {
      const added = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("audio/") && file.size && file.size <= 100 * 1024 * 1024)
        .map((file) => ({ id: crypto.randomUUID(), label: file.name, file, start: start(), trim: 0, gain: 0.75 }));
      onTracks([...tracks, ...added]);
      event.currentTarget.value = "";
    }} /></label>
    <div className="tool-actions">{(Object.keys(sounds) as Sound[]).map((sound) => <button type="button" className="secondary-button" key={sound}
      onClick={() => onTracks([...tracks, { id: crypto.randomUUID(), label: sounds[sound], start: start(), trim: 0, gain: 0.8, sound }])}>
      + {sounds[sound]}
    </button>)}</div>
    {tracks.map((track) => <article className="reel-track" key={track.id} aria-label={track.label}>
      <div className="tool-section-heading"><strong className="file-name">{track.label}</strong></div>
      <div className="editor-grid">
        <label className="field-stack">Track सुरू (सेकंद)<input type="number" min={0} max={duration} step=".1" value={track.start} onChange={(event) => patch(track.id, { start: Math.max(0, Math.min(duration, Number(event.target.value))) })} /></label>
        {track.file && <label className="field-stack">Audio trim (सेकंद)<input type="number" min={0} max={600} step=".1" value={track.trim} onChange={(event) => patch(track.id, { trim: Math.max(0, Number(event.target.value)) })} /></label>}
        <label className="field-stack">Track duration मर्यादा<input type="number" min=".1" max={duration} step=".1" value={track.end ?? ""} placeholder="पूर्ण clip"
          onChange={(event) => patch(track.id, { end: event.target.value ? Math.max(0.1, Math.min(duration, Number(event.target.value))) : undefined })} /></label>
        <label className="field-stack">Track volume<input type="range" min="0" max="1" step=".05" value={track.gain} onChange={(event) => patch(track.id, { gain: Number(event.target.value) })} /></label>
      </div>
      <label className="inline-check"><input type="checkbox" checked={Boolean(track.muted)} onChange={(event) => patch(track.id, { muted: event.target.checked })} /> Track mute</label>
      {track.file && <label className="inline-check"><input type="checkbox" checked={Boolean(track.voice)} onChange={(event) => patch(track.id, { voice: event.target.checked })} /> या track ला Voice filters लावा</label>}
      <div className="tool-actions">
        <button type="button" className="secondary-button" onClick={() => onTracks([...tracks,
          { ...track, id: crypto.randomUUID(), label: `${track.label} · प्रत`, start: start() }])}>Track ची प्रत जोडा</button>
        <button type="button" className="secondary-button" onClick={() => onTracks(tracks.filter(({ id }) => id !== track.id))}>Track काढा</button>
      </div>
    </article>)}
  </section>;
}

export function ReelLogoTools({ logo, onLogo, onOpenLogo }: { logo?: LogoOverlay; onLogo: (value?: LogoOverlay) => void; onOpenLogo: () => void }) {
  return <section className="tool-panel tool-stack" aria-labelledby="logo-tool-title">
    <h3 id="logo-tool-title">Logo overlay</h3>
    <button type="button" className="secondary-button" onClick={onOpenLogo}>Logo Studio उघडा</button>
    <label className="field-stack">Logo image<input type="file" accept="image/png,image/webp,image/jpeg,image/svg+xml" onChange={(event) => {
      const file = event.target.files?.[0];
      if (file && ["image/png", "image/webp", "image/jpeg", "image/svg+xml"].includes(file.type) && file.size <= 10 * 1024 * 1024 && file.size) {
        onLogo({ position: "top-right", size: 0.18, opacity: 0.9, ...logo, file });
      }
      event.currentTarget.value = "";
    }} /></label>
    {logo && <>
      <div className="editor-grid">
        <label className="field-stack">Logo position<select value={logo.x !== undefined ? "free" : logo.position} onChange={(event) => {
          const value = event.target.value;
          if (value === "free") onLogo({ ...logo, x: 0.5, y: 0.5 });
          else onLogo({ ...logo, position: value as LogoOverlay["position"], x: undefined, y: undefined });
        }}>
          <option value="top-left">वर डावे</option><option value="top-right">वर उजवे</option><option value="bottom-left">खाली डावे</option><option value="bottom-right">खाली उजवे</option>
          <option value="free">हवी ती जागा</option>
        </select></label>
        <label className="field-stack">Logo size<input type="range" min=".04" max=".9" step=".01" value={logo.size} onChange={(event) => onLogo({ ...logo, size: Number(event.target.value) })} /></label>
        {logo.x !== undefined && <><label className="field-stack">Logo X<input type="range" min="0" max="1" step=".01" value={logo.x} onChange={(event) => onLogo({ ...logo, x: Number(event.target.value) })} /></label>
          <label className="field-stack">Logo Y<input type="range" min="0" max="1" step=".01" value={logo.y ?? 0.5} onChange={(event) => onLogo({ ...logo, y: Number(event.target.value) })} /></label></>}
        <label className="field-stack">Logo opacity<input type="range" min=".05" max="1" step=".05" value={logo.opacity} onChange={(event) => onLogo({ ...logo, opacity: Number(event.target.value) })} /></label>
      </div>
      <div className="tool-actions"><span className="file-name">{logo.file.name}</span><button type="button" className="secondary-button" onClick={() => onLogo(undefined)}>Logo काढा</button></div>
    </>}
  </section>;
}
