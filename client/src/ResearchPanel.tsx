import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FocusEvent, KeyboardEvent } from "react";
import { categoryNames, createPublishingKit, findWikipedia, guides, matchingText, metaBestPractices, metaReels, soundCollection } from "./creatorResearch";
import type { Category } from "./creatorResearch";

type Field = HTMLInputElement | HTMLTextAreaElement;
export type TypingProps = (value: string, setValue: (next: string) => void) => {
  value: string;
  lang: string;
  autoComplete: string;
  spellCheck: boolean;
  onChange: (event: ChangeEvent<Field>) => void;
  onBlur: (event: FocusEvent<Field>) => void;
  onKeyDown: (event: KeyboardEvent<Field>) => void;
};

export function CategoryPicker({ value, onChange }: { value: Category[]; onChange: (next: Category[]) => void }) {
  return <fieldset className="category-picker">
    <legend>Content विषय</legend>
    <div>
      {(Object.keys(categoryNames) as Category[]).map((category) => <label key={category}>
        <input type="checkbox" checked={value.includes(category)} onChange={(event) => {
          onChange(event.target.checked ? [...value, category] : value.filter((entry) => entry !== category));
        }} />
        {categoryNames[category]}
      </label>)}
    </div>
  </fieldset>;
}

function SourceLink({ title, url }: { title: string; url: string }) {
  return <a href={url} target="_blank" rel="noreferrer">{title} ↗</a>;
}

export function PublishingPack({ subject, categories, tagLimit }: { subject: string; categories: Category[]; tagLimit?: number }) {
  const kit = createPublishingKit(subject, categories, tagLimit);
  const [feedback, setFeedback] = useState("");
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("मजकूर कॉपी झाला.");
    } catch {
      setFeedback("मजकूर निवडून कॉपी करा.");
    }
  }
  return <div className="publishing-pack">
    <article className="tool-panel"><h3>Hook आणि tagline</h3><p>{kit.hook}</p><p>{kit.tagline}</p></article>
    <article className="tool-panel"><h3>Instagram keywords आणि hashtags</h3><p>{kit.keywords.join(" · ")}</p><p className="tag-list">{kit.hashtags.join(" ")}</p></article>
    <article className="tool-panel"><h3>Description आणि comment prompt</h3><p className="preserve-lines">{kit.caption}</p><p>{kit.prompt}</p>
      <button type="button" className="secondary-button" onClick={() => void copy(kit.caption + "\n\n" + kit.prompt)}>Description कॉपी करा</button>
      <span className="tool-feedback" role="status">{feedback}</span>
    </article>
  </div>;
}

export default function ResearchPanel({ initialSubject, initialFilter, categories, onCategories, typingProps, onUse }: {
  initialSubject: string;
  initialFilter: string;
  categories: Category[];
  onCategories: (next: Category[]) => void;
  typingProps: TypingProps;
  onUse: (subject: string) => void;
}) {
  const [subject, setSubject] = useState(initialSubject);
  const [filter, setFilter] = useState(initialFilter);
  const [language, setLanguage] = useState<"mr" | "en">("mr");
  const [results, setResults] = useState<Awaited<ReturnType<typeof findWikipedia>>>([]);
  const [searchMessage, setSearchMessage] = useState("");
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function searchReferences() {
    const query = subject.trim();
    if (!query) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setResults([]);
    setSearchMessage("संदर्भ शोधत आहे…");
    const timeout = window.setTimeout(() => controller.abort(new Error("शोधासाठी जास्त वेळ लागला.")), 10_000);
    try {
      const found = await findWikipedia(query, language, controller.signal);
      if (request.current !== controller || controller.signal.aborted) return;
      setResults(found);
      setSearchMessage(found.length ? `“${query}” साठी ${found.length} संदर्भ` : "संदर्भ सापडले नाहीत. ठिकाण किंवा विषयाचे पर्यायी नाव वापरा.");
    } catch {
      if (request.current === controller && (!controller.signal.aborted || controller.signal.reason instanceof Error && controller.signal.reason.name !== "AbortError")) {
        setSearchMessage("Online शोध उपलब्ध नाही. खालील offline मार्गदर्शक वापरता येतील.");
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  const matchingGuides = (Object.keys(guides) as Category[]).filter((key) =>
    matchingText([categoryNames[key], guides[key].description, ...guides[key].keywords, ...guides[key].shots].join(" "), filter));
  const mediaSearch = (type: "image" | "video") =>
    `https://commons.wikimedia.org/w/index.php?${new URLSearchParams({ title: "Special:MediaSearch", type, search: subject.trim() })}`;

  return <div className="research-panel">
    <form className="tool-panel tool-stack" onSubmit={(event) => { event.preventDefault(); void searchReferences(); }}>
      <label className="field-stack">विषय किंवा ठिकाण
        <input {...typingProps(subject, setSubject)} maxLength={140} required placeholder="उदा. राजगड किल्ला किंवा पुणेरी मिसळ" />
      </label>
      <CategoryPicker value={categories} onChange={onCategories} />
      <div className="tool-actions">
        <label className="field-stack">संदर्भांची भाषा
          <select value={language} onChange={(event) => setLanguage(event.target.value as "mr" | "en")}>
            <option value="mr">मराठी</option><option value="en">English</option>
          </select>
        </label>
        <button className="secondary-button">Wikipedia संदर्भ शोधा</button>
        <button className="primary-button" type="button" disabled={!subject.trim()} onClick={() => onUse(subject.trim())}>विषय AI Studio मध्ये वापरा</button>
      </div>
    </form>
    {searchMessage && <p className="tool-feedback" role="status">{searchMessage}</p>}
    {results.length > 0 && <ul className="source-results">{results.map((result) => <li key={result.url} className="tool-panel">
      <SourceLink title={result.title} url={result.url} />
      {result.summary && <p>{result.summary}</p>}
    </li>)}</ul>}
    {subject.trim() && <>
      <div className="source-links">
        <SourceLink title="Wikimedia Commons फोटो" url={mediaSearch("image")} />
        <SourceLink title="Wikimedia Commons clips" url={mediaSearch("video")} />
        <span>Media वापरण्यापूर्वी त्याचा परवाना आणि attribution तपासा.</span>
      </div>
      <PublishingPack key={subject.trim()} subject={subject} categories={categories} />
    </>}
    <section className="tool-panel tool-stack" aria-labelledby="guide-title">
      <h3 id="guide-title">Offline शूटिंग मार्गदर्शक</h3>
      <label className="field-stack">मार्गदर्शक शोधा
        <input type="search" {...typingProps(filter, setFilter)} placeholder="उदा. ट्रेक, व्लॉग, food" />
      </label>
      <div className="guide-grid">
        {matchingGuides.map((category) => <article key={category}>
          <h4>{categoryNames[category]}</h4>
          <p>{guides[category].description}</p>
          <ul>{guides[category].shots.map((shot) => <li key={shot}>{shot}</li>)}</ul>
          <p>{guides[category].verify}</p>
          <p><strong>मराठी / हिंदी गाण्यांच्या कल्पना</strong><br />{guides[category].music.join(" / ")}</p>
          {guides[category].sources.map((source) => <SourceLink key={source.url} {...source} />)}
        </article>)}
      </div>
      {!matchingGuides.length && <p>या शोधाशी जुळणारा मार्गदर्शक सापडला नाही.</p>}
      <p>गाण्यांची निवड तुमच्या Instagram account च्या Audio Library मध्ये तपासा.</p>
      <div className="source-links"><SourceLink title="Meta Sound Collection" url={soundCollection} /><SourceLink title="Meta Reels मार्गदर्शक" url={metaReels} /></div>
    </section>
    <section className="tool-panel">
      <h3>Instagram Reel चाचणी</h3>
      <p>पहिल्या शॉटमध्ये विषय दाखवा, captions वाचनीय ठेवा आणि काय मिळेल ते सुरुवातीला सांगा. एकाच footage वर दोन hooks वापरून watch time आणि shares मधला फरक Insights मध्ये पाहा. Audio आणि trend formats तुमच्या Professional Dashboard मध्ये पडताळा.</p>
      <SourceLink title="Instagram Best Practices" url={metaBestPractices} />
    </section>
  </div>;
}
