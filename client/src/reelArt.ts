export type VisualTheme = "food" | "fort" | "vlog" | "story";
export type SceneMood = "warm" | "calm" | "bold" | "neutral";
export type SceneArt = { theme: VisualTheme; mood: SceneMood; seed: number };

const palettes = {
  warm: ["#382218", "#8c3d25", "#f5be70", "#ffd894"],
  calm: ["#122731", "#265363", "#b5d6ae", "#e3eabd"],
  bold: ["#2e1942", "#49347f", "#f5ae79", "#fcdd9b"],
  neutral: ["#122920", "#396550", "#acdca5", "#dcdfb0"],
};

export function suggestSceneArt(caption: string, fallback: VisualTheme, index: number): SceneArt {
  const text = caption.toLowerCase();
  const theme = /मिसळ|खाद्य|चव|भाजी|थाळी|food|cooking|misal|vada/iu.test(text) ? "food" :
    /किल्ल|गड|सह्याद्री|भटकंती|mountain|fort|trek|rajgad/iu.test(text) ? "fort" :
      /प्रेरणा|प्रवासाची गोष्ट|संकल्प|inspiration|challenge/iu.test(text) ? "story" : fallback;
  const mood = /शांत|पहाट|धुक|calm|quiet/iu.test(text) ? "calm" :
    /उत्साह|झटपट|धम्माल|!|energetic|fast/iu.test(text) ? "bold" :
      theme === "food" ? "warm" : "neutral";
  let seed = index + 1;
  for (const character of text) seed = (Math.imul(seed, 31) + character.codePointAt(0)!) >>> 0;
  return { theme, mood, seed };
}

export function paintSceneArt(context: CanvasRenderingContext2D, art: SceneArt, progress: number) {
  const { width, height } = context.canvas;
  const [near, far, accent, light] = palettes[art.mood];
  const sky = context.createLinearGradient(0, 0, width * 0.4, height);
  sky.addColorStop(0, near);
  sky.addColorStop(0.67, far);
  sky.addColorStop(1, near);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  context.save();
  context.scale(width / 100, height / 100);
  const shift = (art.seed % 21) - 10 + progress * 3;
  context.globalAlpha = 0.75;
  context.fillStyle = light;
  context.beginPath();
  context.arc(72 + shift / 2, 25, 8, 0, 2 * Math.PI);
  context.fill();
  context.globalAlpha = 1;
  if (art.theme === "fort") {
    for (const [layer, shade] of [[0, accent], [1, far], [2, near]] as const) {
      context.fillStyle = shade;
      context.beginPath();
      context.moveTo(0, 61 + layer * 10);
      for (let step = 0; step <= 7; step++) {
        const jitter = ((art.seed >>> step) % 9) - 4;
        context.lineTo(step * 17, 52 + layer * 9 + (step % 2 ? -12 : 4) + jitter);
      }
      context.lineTo(100, 100); context.lineTo(0, 100); context.closePath(); context.fill();
    }
    context.fillStyle = light;
    context.fillRect(43, 43, 22, 7);
    for (const x of [43, 49, 56, 62]) context.fillRect(x, 40, 3, 4);
    context.fillStyle = near;
    context.fillRect(51, 46, 5, 5);
  } else if (art.theme === "food") {
    context.fillStyle = accent;
    context.beginPath(); context.ellipse(50, 59, 32, 13, 0, 0, Math.PI * 2); context.fill();
    context.fillStyle = near;
    context.beginPath(); context.ellipse(50, 57, 28, 8, 0, 0, Math.PI * 2); context.fill();
    for (let i = 0; i < 19; i++) {
      const angle = i * 2.4;
      const radius = 4 + ((art.seed >>> (i % 20)) % 24);
      context.fillStyle = i % 3 === 0 ? light : i % 3 === 1 ? far : accent;
      context.beginPath(); context.ellipse(50 + Math.cos(angle) * radius * 0.84, 57 + Math.sin(angle) * radius * 0.19, 2.4, 1.2, angle, 0, Math.PI * 2); context.fill();
    }
    context.strokeStyle = light;
    context.globalAlpha = 0.45;
    context.lineWidth = 1;
    for (const x of [40, 50, 60]) {
      context.beginPath(); context.moveTo(x + shift / 8, 48);
      context.bezierCurveTo(x - 5, 43, x + 5, 40, x, 35); context.stroke();
    }
  } else {
    context.globalAlpha = 0.32;
    context.strokeStyle = light;
    context.lineWidth = 0.6;
    for (let index = 0; index < 6; index++) {
      context.beginPath();
      context.ellipse(55 + shift, 46, 13 + index * 6, 9 + index * 4, 0, 0, Math.PI * 2);
      context.stroke();
    }
    context.globalAlpha = 0.95;
    context.fillStyle = accent;
    context.beginPath();
    context.moveTo(0, 77); context.lineTo(34, 54); context.lineTo(51, 68);
    context.lineTo(81, 46); context.lineTo(100, 61); context.lineTo(100, 100); context.lineTo(0, 100);
    context.closePath(); context.fill();
  }
  context.restore();
}
