export type LegacyMap = {
  version: 1;
  label: string;
  rules: Array<{ legacy: string; unicode: string } | { legacy: string; move: "prebase-i" | "reph" }>;
};

const prebaseI = "\u{f0000}";
const trailingReph = "\u{f0001}";
const reserved = /[\u{f0000}\u{f0001}]/u;
const devanagariConsonant = "[क-हक़-य़ॸ-ॿ]़?";
const cluster = `${devanagariConsonant}(?:्[\u200c\u200d]?${devanagariConsonant})*`;
const vowelMarks = "[\u0900-\u0903\u093a-\u093c\u093e-\u094c\u094e-\u094f\u0951-\u0957\u0962-\u0963]*";

export function parseLegacyMap(value: string): LegacyMap {
  const document: unknown = JSON.parse(value.replace(/^\uFEFF/, ""));
  if (!document || typeof document !== "object" || !("version" in document) || document.version !== 1 ||
    !("label" in document) || typeof document.label !== "string" || !document.label.trim() || document.label.length > 100 ||
    !("rules" in document) || !Array.isArray(document.rules) || !document.rules.length || document.rules.length > 4096) {
    throw new Error("Mapping मध्ये version 1, font चे label आणि rules द्या.");
  }
  const keys = new Set<string>();
  for (const entry of document.rules) {
    if (!entry || typeof entry !== "object" || typeof entry.legacy !== "string" ||
      !entry.legacy || entry.legacy.length > 32 || reserved.test(entry.legacy) || keys.has(entry.legacy)) {
      throw new Error("प्रत्येक legacy key वेगळी असावी आणि 32 अक्षरांपर्यंत असावी.");
    }
    const validUnicode = typeof entry.unicode === "string" && entry.unicode.length <= 64 && !reserved.test(entry.unicode);
    const validMove = entry.move === "prebase-i" || entry.move === "reph";
    if (validUnicode === validMove) throw new Error("प्रत्येक rule मध्ये unicode किंवा move यापैकी एक पर्याय द्या.");
    keys.add(entry.legacy);
  }
  return document as LegacyMap;
}

export function convertLegacyMarathi(source: string, map: LegacyMap) {
  if (reserved.test(source)) throw new Error("Input मध्ये converter साठी राखीव glyph marker आहे.");
  const entries = new Map<string, LegacyMap["rules"]>();
  for (const rule of [...map.rules].sort((first, second) => second.legacy.length - first.legacy.length)) {
    const first = rule.legacy[0];
    const candidates = entries.get(first) ?? [];
    candidates.push(rule);
    entries.set(first, candidates);
  }
  const unresolved = new Set<string>();
  const output: string[] = [];
  let applied = 0;
  for (let index = 0; index < source.length;) {
    const rule = entries.get(source[index])?.find(({ legacy }) => source.startsWith(legacy, index));
    if (rule) {
      output.push("unicode" in rule ? rule.unicode : rule.move === "reph" ? trailingReph : prebaseI);
      index += rule.legacy.length;
      applied++;
    } else {
      const glyph = String.fromCodePoint(source.codePointAt(index)!);
      output.push(glyph);
      if (!/[\p{Script=Devanagari}\p{White_Space}\p{Punctuation}\p{Number}]/u.test(glyph)) unresolved.add(glyph);
      index += glyph.length;
    }
  }
  const text = output.join("")
    .replace(new RegExp(`${prebaseI}(${cluster})`, "gu"), "$1ि")
    .replace(new RegExp(`(${cluster}${vowelMarks})${trailingReph}`, "gu"), "र्$1")
    .replace(new RegExp(prebaseI, "gu"), () => { unresolved.add("इकार"); return "ि"; })
    .replace(new RegExp(trailingReph, "gu"), () => { unresolved.add("रेफ"); return "र्"; })
    .normalize("NFC");
  return { text, applied, unresolved: [...unresolved] };
}

export const exampleLegacyMap = JSON.stringify({
  version: 1, label: "Format example",
  rules: [
    { legacy: "k", unicode: "क" },
    { legacy: "sh", unicode: "ष" },
    { legacy: "i", move: "prebase-i" },
    { legacy: "R", move: "reph" },
  ],
}, null, 2);
