const restored = new Map<string, Promise<void>>();
const imported = new Map<string, File>();
const loaded = new Map<string, Promise<void>>();

export function registerFontFiles(fonts: Array<{ id: string; file: File }>) {
  fonts.forEach(({ id, file }) => { imported.set(id, file); });
}

async function restoreBundledFont(family: string, weight: number) {
  const sources: Array<{ url: URL; weight: number }> = [];
  for (const sheet of document.styleSheets) {
    if (!sheet.href || new URL(sheet.href).origin !== location.origin) continue;
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSFontFaceRule) || rule.style.getPropertyValue("font-family").replace(/^['"]|['"]$/g, "") !== family) continue;
      const source = rule.style.getPropertyValue("src").match(/url\(["']?([^)"']+\.woff2)["']?\)/);
      if (source) sources.push({ url: new URL(source[1], sheet.href), weight: Number(rule.style.getPropertyValue("font-weight")) });
    }
  }
  sources.sort((a, b) => Math.abs(a.weight - weight) - Math.abs(b.weight - weight));
  const source = sources[0];
  if (!source || !window.caches) throw new Error(`${family} font उघडता आला नाही.`);
  const cached = await caches.match(source.url.href, { ignoreVary: true });
  if (!cached) throw new Error(`${family} font cache मध्ये उपलब्ध नाही.`);
  const face = await new FontFace(family, await cached.arrayBuffer(), { weight: String(source.weight) }).load();
  document.fonts.add(face);
}

export async function prepareMarathiFont(family: string, weight: number) {
  const file = imported.get(family);
  if (file) {
    const current = loaded.get(family);
    if (current) return current;
    const loader = file.arrayBuffer().then(async (bytes) => {
      const face = await new FontFace(family, bytes, { weight: "400 700" }).load();
      document.fonts.add(face);
    }).catch((error) => { loaded.delete(family); throw error; });
    loaded.set(family, loader);
    return loader;
  }
  const key = `${family}:${weight}`;
  const existing = restored.get(key);
  if (existing) return existing;
  try {
    await document.fonts.load(`${weight} 32px "${family}"`, "PUBLIC मराठी");
  } catch {
    const pending = restored.get(key) ?? restoreBundledFont(family, weight).catch((error) => { restored.delete(key); throw error; });
    restored.set(key, pending);
    await pending;
  }
}
