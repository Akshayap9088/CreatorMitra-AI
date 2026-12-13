import { useEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import { logoBounds, prepareReelFonts, reelTimings, sceneCues } from "./reel";
import type { LogoOverlay, ReelStyle, Scene } from "./reel";
import { hasReelAudio, playReelAudio, prepareReelAudio } from "./reelAudio";
import type { ReelAudio } from "./reelAudio";
import { createReelPreview } from "./reelPreview";

function clock(seconds: number) {
  const ticks = Math.floor(seconds * 10 + 0.0001);
  return `${String(Math.floor(ticks / 600)).padStart(2, "0")}:${String(Math.floor(ticks % 600 / 10)).padStart(2, "0")}.${ticks % 10}`;
}

export default function ReelStage({ scenes, style, audio, selectedId, onSelect, cueId, onCue, onLogo, fontVersion, playhead, locked }: {
  scenes: Scene[];
  style: ReelStyle;
  audio: ReelAudio;
  selectedId: string;
  onSelect: (id: string) => void;
  cueId: string;
  onCue: (scene: string, cue: string) => void;
  onLogo: (logo: LogoOverlay) => void;
  fontVersion: number;
  playhead: MutableRefObject<number>;
  locked: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const skipSceneSeek = useRef("");
  const dragLogo = useRef<{ x: number; y: number; size: number; startX: number; startY: number; resize: boolean }>();
  const renderer = useRef<ReturnType<typeof createReelPreview>>();
  const paint = useRef<() => void>(() => {});
  const audioStop = useRef<() => void>(() => {});
  const audioContext = useRef<AudioContext>();
  const playGeneration = useRef(0);
  const frame = useRef(0);
  const playing = useRef(false);
  const [playingUI, setPlayingUI] = useState(false);
  const [starting, setStarting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [position, setPosition] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [zoom, setZoom] = useState(1);
  const [logoAspect, setLogoAspect] = useState(0);
  const timings = useMemo(() => reelTimings(scenes), [scenes]);
  const selectedStart = timings.starts[scenes.findIndex(({ id }) => id === selectedId)];
  const data = useRef({ scenes, style, timings });
  data.current = { scenes, style, timings };

  function stop() {
    playGeneration.current++;
    cancelAnimationFrame(frame.current);
    playing.current = false;
    renderer.current?.pause();
    audioStop.current();
    audioStop.current = () => {};
  }

  function pause() {
    stop();
    setPlayingUI(false);
    setStarting(false);
    setPosition(playhead.current);
  }

  function seek(seconds: number) {
    pause();
    playhead.current = Math.max(0, Math.min(seconds, data.current.timings.duration));
    setPosition(playhead.current);
    paint.current();
  }

  useEffect(() => {
    if (!canvas.current) return;
    renderer.current = createReelPreview(canvas.current, () => paint.current());
    paint.current();
    return () => {
      stop();
      renderer.current?.close();
      renderer.current = undefined;
      void audioContext.current?.close().catch(() => undefined);
      audioContext.current = undefined;
    };
  }, []);

  paint.current = () => {
    const { scenes: list, style: currentStyle, timings: timeline } = data.current;
    if (!list.length) return;
    const cursor = Math.min(Math.max(0, playhead.current), timeline.duration - 0.001);
    let index = timeline.starts.findIndex((start, at) => at === list.length - 1 || cursor < timeline.starts[at + 1] && cursor >= start);
    if (index < 0) index = 0;
    const state = renderer.current?.render(list[index], list[index + 1], currentStyle, cursor - timeline.starts[index], index, playing.current);
    if (state) {
      setFeedback(state.error ?? (state.loading ? "Preview media उघडत आहे…" : ""));
      setLogoAspect(state.logoAspect);
    }
  };

  useEffect(() => { paint.current(); }, [scenes, style]);
  useEffect(() => {
    let active = true;
    void prepareReelFonts(scenes, style).then(() => { if (active) paint.current(); }).catch(() => undefined);
    return () => { active = false; };
  }, [scenes, style, fontVersion]);
  useEffect(() => {
    if (skipSceneSeek.current === selectedId) { skipSceneSeek.current = ""; return; }
    if (selectedStart !== undefined) seek(selectedStart);
  }, [selectedId, selectedStart]);
  useEffect(() => { if (locked && (playing.current || starting)) pause(); }, [locked, starting]);

  async function play() {
    if (playing.current) { pause(); return; }
    const generation = ++playGeneration.current;
    const last = timings.duration;
    if (playhead.current >= last - 0.025) playhead.current = 0;
    const from = playhead.current;
    setStarting(true);
    setFeedback("");
    try {
      if (!muted && hasReelAudio(audio, scenes)) {
        const context = audioContext.current ?? (audioContext.current = new AudioContext());
        await context.resume();
        const clips = await prepareReelAudio(context, scenes, audio);
        if (generation !== playGeneration.current) return;
        audioStop.current = playReelAudio(context, context.destination, clips, from);
      }
      if (generation !== playGeneration.current) return;
      playing.current = true;
      setPlayingUI(true);
      const start = performance.now();
      let shown = -1;
      const step = (now: number) => {
        playhead.current = Math.min(last, from + (now - start) / 1000);
        paint.current();
        if (playhead.current >= last) { pause(); return; }
        if (now - shown >= 75) { shown = now; setPosition(playhead.current); }
        frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    } catch (error) {
      if (generation !== playGeneration.current) return;
      setFeedback(error instanceof Error ? error.message : "Preview audio चालला नाही.");
      pause();
    } finally {
      if (generation === playGeneration.current) setStarting(false);
    }
  }

  const duration = timings.duration;
  const width = (seconds: number) => `${duration ? seconds / duration * 100 : 0}%`;
  const laneStyle = (start: number, length: number) => ({ left: width(start), width: width(Math.max(0, Math.min(length, duration - start))) });
  const cursor = Math.min(duration, position);
  const box = style.logo && logoAspect ? logoBounds(style.logo, 360, 640, logoAspect) : undefined;
  const xPercent = (value: number) => `${value / 3.6}%`;
  const yPercent = (value: number) => `${value / 6.4}%`;

  return <section className="tool-panel reel-stage" aria-labelledby="preview-title">
    <div className="reel-stage-frame">
      <h3 id="preview-title">Reel preview</h3>
      <div ref={viewport} className="reel-canvas-wrap">
        <canvas width={360} height={640} ref={canvas} aria-label="निवडलेल्या scene चा preview" />
        {box && style.logo && !locked && !playingUI && <div className="logo-transform" style={{ left: xPercent(box.x), top: yPercent(box.y), width: xPercent(box.width), height: yPercent(box.height) }}>
          {[false, true].map((resize) => <button key={String(resize)} type="button" className={resize ? "logo-resize-grip" : "logo-move-grip"}
            aria-label={resize ? "Preview logo resize" : "Preview logo move"}
            onPointerDown={(event) => {
              event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
              dragLogo.current = { x: (box.x + box.width / 2) / 360, y: (box.y + box.height / 2) / 640,
                size: style.logo!.size, startX: event.clientX, startY: event.clientY, resize };
            }} onPointerMove={(event) => {
              const drag = dragLogo.current;
              const bounds = viewport.current?.getBoundingClientRect();
              if (!drag || !bounds || !style.logo || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const dx = (event.clientX - drag.startX) / bounds.width;
              const dy = (event.clientY - drag.startY) / bounds.height;
              const clamp = (value: number) => Math.max(0, Math.min(1, value));
              onLogo({ ...style.logo, x: clamp(drag.x + (drag.resize ? 0 : dx)), y: clamp(drag.y + (drag.resize ? 0 : dy)),
                size: drag.resize ? Math.max(0.04, Math.min(0.9, drag.size + dx * 2 + dy)) : drag.size });
            }} onLostPointerCapture={() => { dragLogo.current = undefined; }}
            onKeyDown={(event) => {
              if (!style.logo || !event.key.startsWith("Arrow")) return;
              event.preventDefault();
              const horizontal = event.key === "ArrowRight" ? 0.02 : event.key === "ArrowLeft" ? -0.02 : 0;
              const vertical = event.key === "ArrowDown" ? 0.02 : event.key === "ArrowUp" ? -0.02 : 0;
              onLogo({ ...style.logo, x: (box.x + box.width / 2) / 360 + (resize ? 0 : horizontal),
                y: (box.y + box.height / 2) / 640 + (resize ? 0 : vertical),
                size: resize ? Math.max(0.04, Math.min(0.9, style.logo.size + horizontal - vertical)) : style.logo.size });
            }} />)}
        </div>}
      </div>
      <div className="reel-transport">
        <button className="secondary-button" type="button" onClick={() => seek(0)} aria-label="Reel सुरुवातीला न्या">↤</button>
        <button className="secondary-button" type="button" onClick={() => seek((Math.round(playhead.current * 30) - 1) / 30)} aria-label="मागील frame">−1f</button>
        <button className="primary-button" type="button" disabled={locked || !duration} onClick={() => {
          if (starting && !playingUI) pause(); else void play();
        }}>{starting ? "Preview थांबवा" : playingUI ? "Pause preview" : "Play preview"}</button>
        <button className="secondary-button" type="button" onClick={() => seek((Math.round(playhead.current * 30) + 1) / 30)} aria-label="पुढचा frame">+1f</button>
        <button className="secondary-button" type="button" aria-pressed={muted} onClick={() => { pause(); setMuted(!muted); }}>
          {muted ? "Preview आवाज चालू करा" : "Preview म्यूट करा"}
        </button>
      </div>
      <output aria-label="Preview वेळ">{clock(cursor)} / {clock(duration)}</output>
      <input aria-label="Timeline playhead" className="reel-seek" type="range" min={0} max={duration} step={0.001} value={cursor} onChange={(event) => seek(Number(event.target.value))} />
      {!!feedback && <p role="status">{feedback}</p>}
    </div>
    <div className="timeline-tools tool-actions"><label>Timeline zoom <select value={zoom} onChange={(event) => setZoom(Number(event.target.value))}><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select></label></div>
    <div className="timeline-overflow"><div className="reel-lanes" aria-label="Timeline tracks" style={{ width: `${zoom * 100}%` }}>
      <div className="reel-lane reel-ruler"><span>वेळ</span><div>{Array.from({ length: 6 }, (_, index) => <span key={index} style={{ left: `${index * 20}%` }}>{clock(duration * index / 5)}</span>)}</div></div>
      <div className="reel-lane"><span>दृश्य</span><div>
        {scenes.map((scene, index) => <button type="button" key={scene.id} className="lane-clip"
          style={laneStyle(timings.starts[index], scene.seconds)} aria-label={`Timeline scene ${index + 1}`}
          title={scene.caption || `Scene ${index + 1}`} onClick={() => { onSelect(scene.id); seek(timings.starts[index]); }}>{index + 1}</button>)}
        <i className="lane-cursor" style={{ left: width(cursor) }} />
      </div></div>
      <div className="reel-lane"><span>Subtitles</span><div>
        {scenes.flatMap((scene, index) => sceneCues(scene).map((cue, captionIndex) => <button type="button" className="lane-caption"
          key={`${scene.id}:${cue.id}`} style={laneStyle(timings.starts[index] + cue.start, cue.end - cue.start)} title={cue.text}
          aria-label={`Scene ${index + 1} subtitle ${captionIndex + 1}`} aria-pressed={selectedId === scene.id && cueId === cue.id}
          onClick={() => {
            if (scene.id !== selectedId) skipSceneSeek.current = scene.id;
            onCue(scene.id, cue.id); seek(timings.starts[index] + cue.start);
          }}>{captionIndex + 1}</button>))}
        <i className="lane-cursor" style={{ left: width(cursor) }} />
      </div></div>
      {hasReelAudio(audio, scenes) && <div className="reel-lane"><span>आवाज</span><div>
        {(audio.music || audio.voice) && <i className="lane-audio" style={laneStyle(0, duration)} />}
        {scenes.map((scene, index) => (audio.narration.has(scene.id) || Boolean(scene.sourceVolume && scene.media?.type.startsWith("video/"))) &&
          <i key={scene.id} className="lane-audio" style={laneStyle(timings.starts[index], scene.seconds)} />)}
        {audio.tracks?.map((track) => !track.muted && <i key={track.id} title={track.label} className="lane-audio"
          style={laneStyle(track.start, track.end ?? (track.sound ? 0.5 : duration - track.start))} />)}
        <i className="lane-cursor" style={{ left: width(cursor) }} />
      </div></div>}
      {style.logo && <div className="reel-lane"><span>Logo</span><div><i className="lane-logo" style={laneStyle(0, duration)} /><i className="lane-cursor" style={{ left: width(cursor) }} /></div></div>}
    </div></div>
  </section>;
}
