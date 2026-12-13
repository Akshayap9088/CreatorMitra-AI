import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { readEditorProject, writeEditorProject } from "./reelProject";
import type { EditorFont } from "./reelProject";
import { registerFontFiles } from "./bundledFont";

const key = "shared:font-library";
const Context = createContext({ fonts: [] as EditorFont[], addFonts: (_fonts: EditorFont[]) => {} });

export function mergeFonts(...lists: EditorFont[][]) {
  return [...new Map(lists.flat().map((font) => [font.id, font])).values()];
}

export function FontLibraryProvider({ children }: { children: ReactNode }) {
  const [fonts, setFonts] = useState<EditorFont[]>([]);
  const [ready, setReady] = useState(false);
  const latest = useRef(fonts);
  latest.current = fonts;
  useEffect(() => {
    let active = true;
    void readEditorProject<EditorFont[]>(key).then((saved) => {
      if (active && saved) setFonts((current) => mergeFonts(saved, current));
    }).catch(() => undefined).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    registerFontFiles(fonts);
    if (ready) void writeEditorProject(key, fonts).catch(() => undefined);
  }, [fonts, ready]);
  return <Context.Provider value={{ fonts, addFonts: (additions) => {
    if (additions.every(({ id }) => latest.current.some((font) => font.id === id))) return;
    registerFontFiles(additions);
    setFonts((previous) => mergeFonts(previous, additions));
  } }}>{children}</Context.Provider>;
}

export const useFontLibrary = () => useContext(Context);
