import type { CueStyle, ReelStyle } from "./reel";

export const latinFonts = ["Poppins", "Bebas Neue", "Montserrat"] as const;
export type CaptionPreset = { id: string; name: string; style: CueStyle };
const centered: CueStyle = { align: "center", position: "center", size: 52, font: "Noto Sans Devanagari" };
const gold = "#ffdc3e";
const white = "#ffffff";

export const captionPresets: CaptionPreset[] = [
  { id: "white-yellow", name: "White + Yellow Cinematic", style: { ...centered, subtitle: { weight: 700, color: white, accentColor: gold, accentLines: true, opacity: 0, outline: true, shadow: true, motion: "rise", wordsPerLine: 6, twoLines: true } } },
  { id: "white", name: "White Bold", style: { ...centered, font: "Mukta", subtitle: { color: white, opacity: 0, weight: 700 } } },
  { id: "yellow", name: "Yellow Highlight", style: { ...centered, font: "Baloo 2", subtitle: { color: gold, opacity: 0, shadow: true, motion: "pop" } } },
  { id: "outline", name: "White with Black Outline", style: { ...centered, subtitle: { color: white, opacity: 0, outline: true, outlineWidth: 0.14 } } },
  { id: "badge", name: "Yellow Background", style: { ...centered, subtitle: { background: gold, color: "#16120b", opacity: 1, motion: "pop" } } },
  { id: "serif", name: "Marathi Serif", style: { ...centered, font: "Noto Serif Devanagari", subtitle: { color: gold, opacity: 0, motion: "fade", shadow: true } } },
  { id: "karaoke", name: "Karaoke Highlight", style: { ...centered, position: "bottom", subtitle: { color: white, accentColor: gold, opacity: 0.6, outline: true, motion: "highlight" } } },
  { id: "minimal", name: "Cinematic Minimal", style: { ...centered, font: "Tiro Devanagari Marathi", subtitle: { color: white, opacity: 0, weight: 400, motion: "fade", shadow: true } } },
  { id: "public", name: "PUBLIC · Red Shadow", style: { ...centered, font: "Khand", size: 72, subtitle: { color: gold, accentColor: "#ff3239", accentLines: true, englishFont: "Bebas Neue", outline: true, shadow: true, shadowColor: "#a50f19", shadowBlur: 0.08, opacity: 0, motion: "pop", twoLines: true } } },
  { id: "caption", name: "CAPTION · Red on Black", style: { ...centered, size: 66, font: "Martel", subtitle: { color: "#ff4c51", accentColor: gold, accentLines: true, englishFont: "Montserrat", background: "#100d0d", opacity: 0.96, motion: "slide" } } },
  ...([
    ["heritage", "सोनरी वारसा", "Tiro Devanagari Marathi", "#ffd48b", "#452619", "fade", "center", 400],
    ["ink", "काळी शाई", "Kalam", "#1d1327", "#fff3d5", "rise", "center", 700],
    ["saffron", "भगवा ठसा", "Modak", "#ffb45f", "#471b12", "pop", "center", 400],
    ["mint", "हिरवी किनार", "Eczar", "#baf6c0", "#122822", "slide", "left", 700],
    ["lavender", "जांभळी संध्याकाळ", "Gotu", "#ede3ff", "#38215a", "fade", "right", 400],
    ["street", "Street Food", "Yatra One", "#ffe35b", "#622725", "pop", "left", 400],
    ["fort", "सह्याद्री गाथा", "Rozha One", "#fbe7be", "#202c39", "reveal", "center", 400],
    ["news", "Headline Strip", "Rajdhani", "#ffffff", "#aa1626", "slide", "left", 700],
    ["warm", "गावची गोष्ट", "Laila", "#ffe1b2", "#493526", "rise", "center", 700],
    ["mono", "Studio Mono", "Hind", "#151515", "#ffffff", "none", "center", 700],
    ["sky", "निळा पडदा", "Sahitya", "#d3ebff", "#17314a", "fade", "right", 700],
    ["market", "बाजार कट्टा", "Sarpanch", "#ffff7b", "#21393b", "highlight", "center", 700],
  ] as const).map(([id, name, font, color, background, motion, align, weight]): CaptionPreset => ({ id, name,
    style: { ...centered, font, align, subtitle: { color, background, motion, weight, accentColor: gold, opacity: 0.9 } } })),
];

export function applyCaptionPreset(base: ReelStyle, preset: CueStyle): ReelStyle {
  return { ...base, ...preset, x: preset.x, y: preset.y, subtitle: {
    color: white, background: "#101010", opacity: 0, motion: "none", outline: false, weight: 700, ...preset.subtitle,
  } };
}
