import { loadReelVisual } from "./reel";

export const stickers = [
  ["किल्ला", "M5 42V19h10v8h8V15h8v12h8v-8h10v23H5Z M22 42V33a5 5 0 0 1 10 0v9"],
  ["सह्याद्री", "M3 43 19 14l9 15 7-10 16 24H3Z M14 23l5 5 5-5 M31 25l4 4 4-4"],
  ["सूर्योदय", "M5 38h44 M8 46h38 M15 36a12 12 0 0 1 24 0 M27 9v7 M9 19l5 5 M45 19l-5 5"],
  ["भगवा ध्वज", "M12 46V8 M13 10h32L33 19l12 9H13 M8 46h17"],
  ["कमळ", "M27 44C8 43 4 33 6 25c8 0 14 5 21 19Zm0 0c19-1 23-11 21-19-8 0-14 5-21 19Zm0 0c-12-10-13-21 0-34 13 13 12 24 0 34Z"],
  ["पान", "M9 43C7 21 22 9 47 9c0 20-9 36-30 35 M7 47l28-26"],
  ["मिसळ वाटी", "M6 27h42C46 42 38 46 27 46S8 42 6 27Z M17 20c-6-6 7-5 1-12 M29 20c-6-6 7-5 1-12 M40 20c-6-6 7-5 1-12"],
  ["चहा", "M9 22h29v13a8 8 0 0 1-8 8H17a8 8 0 0 1-8-8V22Z M38 25h5a6 6 0 0 1 0 12h-5 M5 47h41 M20 17c-5-4 4-6 2-10 M29 17c-5-4 4-6 2-10"],
  ["मसाला", "M7 35c17 3 23-18 31-19 11-1 10 13-1 19-10 6-22 7-30 0Z M41 16c1-6 4-9 8-9 M12 13v8 M8 17h8"],
  ["चमचा", "M8 46 32 22 M30 23c-5-5 0-14 6-17 7-3 14 4 11 11-3 6-12 11-17 6Z M10 7l15 15 M16 5l12 12 M6 13l12 12 M25 22 46 46"],
  ["कॅमेरा", "M5 17h12l4-6h12l4 6h12v27H5V17Z M35 30a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z"],
  ["रील", "M7 18h40v28H7V18Z M7 18l-2-9 37-6 2 9-37 6 M15 17l5-10 M27 15l5-10 M22 24l13 8-13 8V24Z"],
  ["स्थान", "M27 48S11 32 11 22a16 16 0 1 1 32 0c0 10-16 26-16 26Z M33 22a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z"],
  ["कंपास", "M47 27a20 20 0 1 1-40 0 20 20 0 0 1 40 0Z M36 17l-5 14-13 6 5-14 13-6Z"],
  ["लेखणी", "M9 45l3-11L36 10l8 8-24 24-11 3Z M32 14l8 8 M12 34l8 8 M25 46h24"],
  ["पुस्तक", "M27 45c-6-5-13-7-22-6V12c9-1 16 1 22 7 6-6 13-8 22-7v27c-9-1-16 1-22 6V19"],
  ["तारा", "M27 5l6 15 16 1-12 10 4 16-14-9-14 9 4-16L5 21l16-1 6-15Z"],
  ["ठिणगी", "M27 5c0 13 9 22 22 22-13 0-22 9-22 22 0-13-9-22-22-22C18 27 27 18 27 5Z M45 5v10 M40 10h10"],
  ["दिवा", "M7 29h40c-1 11-8 15-20 15S8 40 7 29Z M27 25c-8-3-7-11 1-19 0 7 8 8 6 14-1 3-3 5-7 5Z M15 48h24"],
  ["वारसा कमान", "M6 47h42 M11 47V25a16 16 0 0 1 32 0v22 M18 47V28a9 9 0 0 1 18 0v19 M6 20h42 M27 5v11"],
] as const;

export const palettes = [
  ["सह्याद्री", "#183b2a", "#fcf3d7", "#e9b765"], ["पेशवाई", "#4d1421", "#fff1d7", "#ecb650"],
  ["केशरी", "#6a2910", "#fff0d0", "#ffac47"], ["कोकण", "#093f4a", "#f2fff9", "#87d9ce"],
  ["माती", "#5b3429", "#fff0db", "#dbac89"], ["गुलमोहर", "#652849", "#fff0f6", "#ff9fb5"],
  ["निळाई", "#222f62", "#eef4ff", "#98c0ff"], ["काळा सोनेरी", "#171515", "#fff5d5", "#e8bd6b"],
  ["मोरपीस", "#193c43", "#e9ffec", "#91de92"], ["हलदी", "#fff0be", "#392815", "#9e510c"],
  ["जांभूळ", "#321e54", "#ffecff", "#d9aaff"], ["दगड", "#31363e", "#fff2e5", "#ef9169"],
  ["हिरवाई", "#e5f0d8", "#243b1e", "#4d6e33"], ["विटकरी", "#f6dfd8", "#582539", "#9a4159"],
  ["शाई", "#f1efe1", "#1a254a", "#455b9f"],
] as const;

export const frames = ["मुद्रा", "अंडाकृती", "चौकट", "ढाल", "षट्कोन", "हिरा", "कमान", "तिकीट", "ठिपके", "मोकळी"];
export const layouts = ["मध्यभागी", "डावी खूण", "लहान खूण", "खालची खूण", "मोठी मुद्रा"];
export const logoStyleCount = stickers.length * palettes.length * frames.length * layouts.length;

export function styleAt(index: number) {
  const sticker = index % stickers.length;
  index = Math.floor(index / stickers.length);
  const palette = index % palettes.length;
  index = Math.floor(index / palettes.length);
  return { sticker, palette, frame: index % frames.length, layout: Math.floor(index / frames.length) % layouts.length };
}

export type LogoDesign = {
  title: string; tagline: string; sticker: number; palette: number; frame: number; layout: number;
  font: string; bold: boolean; transparent: boolean; ink?: string; accent?: string; background?: string;
};

function drawFrame(context: CanvasRenderingContext2D, id: number) {
  if (id === 9) return;
  context.beginPath();
  if (id === 0 || id === 8) {
    if (id === 8) context.setLineDash([1, 9]);
    context.arc(256, 256, 209, 0, 2 * Math.PI);
  } else if (id === 1) context.ellipse(256, 256, 219, 185, 0, 0, 2 * Math.PI);
  else if (id === 2 || id === 7) context.roundRect(53, id === 2 ? 53 : 97, 406, id === 2 ? 406 : 318, id === 2 ? 41 : 14);
  else if (id === 6) {
    context.moveTo(66, 448); context.lineTo(66, 225); context.bezierCurveTo(66, -8, 446, -8, 446, 225);
    context.lineTo(446, 448); context.closePath();
  } else {
    const points = id === 3 ? [[66, 90], [446, 90], [418, 333], [256, 458], [94, 333]]
      : id === 4 ? [[133, 70], [379, 70], [463, 256], [379, 442], [133, 442], [49, 256]]
        : [[256, 49], [471, 256], [256, 463], [41, 256]];
    points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    context.closePath();
  }
  context.stroke();
  context.setLineDash([]);
}

export function paintLogo(context: CanvasRenderingContext2D, design: LogoDesign, asset?: CanvasImageSource) {
  const { width, height } = context.canvas;
  const [, base, text, highlight] = palettes[design.palette];
  const accent = design.accent ?? highlight;
  context.clearRect(0, 0, width, height);
  context.save();
  context.scale(width / 512, height / 512);
  if (!design.transparent) { context.fillStyle = design.background ?? base; context.fillRect(0, 0, 512, 512); }
  context.strokeStyle = accent;
  context.lineWidth = 3;
  context.lineCap = "round";
  context.lineJoin = "round";
  drawFrame(context, design.frame);

  const icon = [[256, 177, 92], [145, 246, 75], [256, 154, 53], [256, 338, 63], [256, 170, 131]][design.layout];
  {
    const [x, y, size] = icon;
    if (asset && asset instanceof HTMLImageElement) {
      const factor = size / Math.max(asset.width, asset.height);
      context.drawImage(asset, x - asset.width * factor / 2, y - asset.height * factor / 2, asset.width * factor, asset.height * factor);
    } else {
      context.save();
      context.translate(x - size / 2, y - size / 2);
      context.scale(size / 54, size / 54);
      context.lineWidth = 2.6;
      context.stroke(new Path2D(stickers[design.sticker][1]));
      context.restore();
    }
  }
  const x = design.layout === 1 ? 299 : 256;
  const y = [286, 247, 260, 227, 294][design.layout];
  const available = design.layout === 1 ? 214 : design.frame === 5 ? 290 : 344;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = design.ink ?? text;
  const family = `"${design.font}", "Noto Sans Devanagari", sans-serif`;
  const title = design.title.trim().replace(/\s+/gu, " ");
  let size = design.layout === 2 ? 68 : 56;
  context.font = `${design.bold ? 700 : 400} ${size}px ${family}`;
  if (context.measureText(title).width > available) {
    size *= available / context.measureText(title).width;
    context.font = `${design.bold ? 700 : 400} ${Math.max(16, size)}px ${family}`;
  }
  context.fillText(title, x, y, available);
  context.fillStyle = accent;
  context.font = '600 20px "Noto Sans Devanagari", sans-serif';
  context.fillText(design.tagline.trim(), x, y + 40, available);
  context.restore();
}

export async function makeLogo(design: LogoDesign, size: number, sticker?: File) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Logo canvas उपलब्ध नाही.");
  const cleanup: Array<() => void> = [];
  try {
    const asset = await loadReelVisual(sticker, cleanup, new AbortController().signal);
    paintLogo(context, design, asset);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PNG save झाले नाही.")), "image/png"));
  } finally { cleanup.forEach((close) => close()); }
}
