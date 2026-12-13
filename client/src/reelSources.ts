type InstagramClip = { id: string; caption?: string };

function words(text: string) {
  return new Set(text.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []);
}

export async function sourceInstagramClips(workspace: string, script: string, code: string, signal: AbortSignal) {
  if (!code.trim()) throw new Error("Instagram Import साठी Server access code द्या.");
  const endpoint = `${import.meta.env.VITE_API_BASE_URL ?? ""}/api/advanced/instagram/reel-clips`;
  const query = new URLSearchParams({ workspace });
  async function request(path = "") {
    const response = await fetch(`${endpoint}${path}?${query}`, {
      cache: "no-store", headers: { Authorization: `Bearer ${code.trim()}` },
      signal: AbortSignal.any([signal, AbortSignal.timeout(50_000)]),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(error.error || "Instagram Reel आणता आली नाही.");
    }
    return response;
  }
  const { clips } = await (await request()).json() as { clips: InstagramClip[] };
  const keywords = words(script);
  const matches = clips.map(({ id, caption }) => ({
    id, matches: [...words(caption ?? "")].filter((word) => keywords.has(word)),
  })).filter((clip) => clip.matches.length)
    .sort((left, right) => right.matches.length - left.matches.length).slice(0, 3);
  if (!matches.length) throw new Error("जोडलेल्या Instagram खात्यात स्क्रिप्टशी जुळणारी Reel सापडली नाही. क्लिप्स निवडा किंवा स्क्रिप्टमधील विषय तपासा.");
  const files: File[] = [];
  for (const clip of matches) {
    const blob = await (await request(`/${encodeURIComponent(clip.id)}`)).blob();
    files.push(new File([blob], `${clip.matches.slice(0, 3).join("-")}-${clip.id}.mp4`, { type: blob.type }));
  }
  return files;
}
