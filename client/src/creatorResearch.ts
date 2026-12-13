export const categoryNames = {
  food: "खाद्यभ्रमंती",
  fort: "किल्ले व ट्रेक",
  vlog: "दैनंदिन व्लॉग",
  story: "प्रेरणादायी कथा",
} as const;

export type Category = keyof typeof categoryNames;

export const guides: Record<Category, {
  description: string;
  keywords: string[];
  shots: string[];
  verify: string;
  music: [string, string];
  sources: { title: string; url: string }[];
}> = {
  food: {
    description: "पदार्थाचा पोत, चव, जागा आणि तुमचा प्रत्यक्ष अनुभव.",
    keywords: ["पुणे स्ट्रीट फूड", "मराठी फूड रिव्ह्यू", "Pune street food", "Maharashtra food vlog"],
    shots: ["तयार पदार्थाचा क्लोज-अप", "बनवण्याची प्रक्रिया", "मेनू किंवा दुकानाचा बोर्ड", "पहिल्या घासाची प्रतिक्रिया"],
    verify: "आजची किंमत, पत्ता, कामकाजाची वेळ, पदार्थाचे नाव आणि शूटची परवानगी तपासा.",
    music: ["अप्सरा आली · नटरंग", "गलती से मिस्टेक · जग्गा जासूस"],
    sources: [{ title: "महाराष्ट्र पर्यटन", url: "https://maharashtratourism.gov.in/" }],
  },
  fort: {
    description: "रस्ता, प्रत्यक्ष दिसणारे अवशेष, नजारा आणि प्रवासातील उपयोगी सूचना.",
    keywords: ["सह्याद्री ट्रेक", "महाराष्ट्रातील किल्ले", "Sahyadri trek", "Maharashtra forts"],
    shots: ["किल्ल्याचा किंवा दरवाज्याचा वाइड शॉट", "दिशादर्शक फलक", "वाट आणि पायऱ्या", "माथ्यावरचा नजारा"],
    verify: "सध्याचा प्रवेश, हवामान आणि स्थानिक सूचना तपासा. ऐतिहासिक दाव्यासाठी संदर्भ नोंदवा.",
    music: ["खेळ मांडला · नटरंग", "सफर · जब हॅरी मेट सेजल"],
    sources: [{ title: "भारतीय पुरातत्त्व सर्वेक्षण", url: "https://asi.nic.in/" }],
  },
  vlog: {
    description: "सुरुवात, एक लक्षात राहणारा प्रसंग आणि त्यानंतरचा अनुभव.",
    keywords: ["मराठी व्लॉग", "दैनंदिन जीवन", "Marathi daily vlog", "Weekend in Maharashtra"],
    shots: ["ठिकाण किंवा दिवसाची सुरुवात", "काम करतानाचा POV", "एक अनपेक्षित क्षण", "कॅमेऱ्यासमोर छोटा समारोप"],
    verify: "ठिकाणाचे नाव आणि शूटमध्ये दिसणाऱ्या व्यक्तींची परवानगी तपासा.",
    music: ["मन उधाण वाऱ्याचे · अग्गंबाई अरेच्चा!", "इलाही · ये जवानी है दीवानी"],
    sources: [],
  },
  story: {
    description: "व्यक्तीसमोरचे आव्हान, तिचा निर्णय आणि त्यातून काय बदलले.",
    keywords: ["प्रेरणादायी मराठी कथा", "खरी गोष्ट", "Marathi storytelling", "Inspirational journey"],
    shots: ["प्रसंग दाखवणारा क्लोज-अप", "पूर्वीची परिस्थिती", "बदलाची कृती", "परिणाम किंवा थेट संदेश"],
    verify: "व्यक्तीचे म्हणणे, घटनांचा क्रम, आकडे आणि चित्रफीत वापरण्याची परवानगी तपासा.",
    music: ["आभास हा · यंदा कर्तव्य आहे", "आशाएँ · इक्बाल"],
    sources: [],
  },
};

export const metaReels = "https://www.facebook.com/business/learn/lessons/what-are-fb-ig-reels";
export const soundCollection = "https://www.facebook.com/sound/collection/";
export const metaBestPractices = "https://about.fb.com/news/2024/10/best-practices-education-hub-creators-instagram/";

export function matchingText(value: string, query: string) {
  const normalized = value.normalize("NFC").toLocaleLowerCase();
  return query.normalize("NFC").toLocaleLowerCase().trim().split(/\s+/).every((word) => normalized.includes(word));
}

export function createPublishingKit(subject: string, categories: Category[], hashtagLimit = 5) {
  const selected = categories.length ? categories : ["vlog" as const];
  const title = subject.trim().replace(/\s+/g, " ").slice(0, 120);
  const keywords = [...new Set([title, ...selected.flatMap((category) => guides[category].keywords)])].filter(Boolean);
  const hashtags = [...new Set(keywords.map((keyword) => "#" + keyword.replace(/[^\p{L}\p{M}\p{N}_]/gu, "")).filter((tag) => tag.length > 1))].slice(0, Math.min(5, hashtagLimit));
  return {
    title,
    keywords,
    hashtags,
    hook: `${title} पाहायला तर गेलो, पण मला लक्षात राहिला तो हा एक क्षण.`,
    tagline: `${title} | एका मिनिटात प्रत्यक्ष अनुभव`,
    caption: `${title} — माझा प्रत्यक्ष अनुभव.\n\n${selected.map((category) => guides[category].description).join("\n")}\n\nतुम्ही गेलात तर सर्वात आधी काय पाहाल?\n\n${hashtags.join(" ")}`,
    prompt: "या विषयावर तुमचा प्रश्न किंवा पुढच्या Reel साठी ठिकाण comment करा.",
    checks: selected.map((category) => guides[category].verify),
  };
}

type OfflineDraft = {
  topic: string;
  profile: string;
  tone: string;
  format: "Reel script" | "Caption" | "Story" | "Content pack";
  business: string;
  place: string;
  price: string;
  notes: string;
  language: "Marathi" | "English" | "Bilingual";
  hookStyle: string;
  reelDuration: number;
  hashtagCount: number;
  videoTitle: string;
  categories: Category[];
};

export function createDemoDraft(options: OfflineDraft) {
  const topic = options.topic.trim();
  const categories = options.categories.length ? options.categories : ["vlog" as const];
  const kit = createPublishingKit(topic, categories, options.hashtagCount);
  const facts = [options.business, options.place, options.price, options.notes].map((value) => value.trim()).filter(Boolean);
  const shotIdeas = [...new Set(categories.flatMap((category) => guides[category].shots))];
  const start = Math.round(options.reelDuration * 0.2);
  const middle = Math.round(options.reelDuration * 0.53);
  const finish = Math.round(options.reelDuration * 0.8);
  const title = options.videoTitle.trim() || topic;
  const variant = {
    Curiosity: kit.hook,
    Question: `${topic} पाहायला गेलात तर सगळ्यात आधी काय शोधाल?`,
    Challenge: `${topic} मधला सर्वात लक्षात राहणारा क्षण ओळखा.`,
    Story: `${topic} पाहायला निघालो, आणि या एका प्रसंगाने संपूर्ण गोष्ट बदलली.`,
  }[options.hookStyle] ?? kit.hook;
  const tags = kit.hashtags.slice(0, options.hashtagCount).join(" ");
  const story = options.format === "Story" || options.format === "Content pack";
  const reel = options.format === "Reel script" || options.format === "Content pack";
  const marathi = [
    `Tagline · ${kit.tagline}`,
    `🎬 Hook पर्याय\n1. ${variant}\n2. या एका shot नंतर ${topic} कडे पाहण्याचा माझा दृष्टिकोन बदलला.\n3. तुमच्या यादीत ${topic} असायला हवे का? माझा अनुभव पाहा.`,
    reel ? `🎞️ Shot plan\n0–${start}s · ${shotIdeas[0]}\n${start}–${middle}s · ${shotIdeas[1]}\n${middle}–${finish}s · ${shotIdeas[2]}\n${finish}–${options.reelDuration}s · ${shotIdeas[3]} आणि छोटा प्रश्न.\n\n🎙️ Voice-over script\nआज आपण पाहतोय ${topic}. ${options.notes.trim() || "शूटमधला माझा आवडता क्षण आता दाखवतो."} ${kit.prompt}\n\n📱 On-screen title · ${title}` : "",
    `📝 Caption\n${kit.caption}\n${facts.length ? facts.join(" · ") + "\n" : ""}${kit.prompt}`,
    story ? `Instagram Story\n1 · ${topic} चा पहिला शॉट आणि प्रश्न.\n2 · ${shotIdeas[2]} आणि खात्रीचा तपशील.\n3 · Poll · असे अजून कोणते विषय पाहायला आवडतील?` : "",
    `Keywords · ${kit.keywords.join(" · ")}\nHashtags · ${tags}`,
    `गाण्यांच्या कल्पना · ${guides[categories[0]].music.join(" / ")}\nपडताळणी · ${kit.checks.join(" ")}`,
  ].filter(Boolean);
  const english = [
    `Tagline · ${topic} in my own words`,
    `🎬 Hook ideas\n1. One moment changed how I saw ${topic}.\n2. What would you notice first about ${topic}?\n3. Would you make time for ${topic}? Here is my experience.`,
    reel ? `Shot plan\n0–${start}s · Show the topic in one clear shot.\n${start}–${middle}s · Establish the setting.\n${middle}–${finish}s · Show one first-hand detail.\n${finish}–${options.reelDuration}s · Share your takeaway and ask a question.\n\n🎙️ Voice-over script\nToday we're exploring ${topic}. ${options.notes.trim() || "Here is the moment I wanted to share."} What would you like to see next?\n\nOn-screen title · ${title}` : "",
    `Caption · My first-hand experience with ${topic}. ${facts.join(" · ")} What would you explore first?\nKeyword ideas · ${kit.keywords.join(" · ")}\nHashtags · ${tags}`,
    story ? "Instagram Story\n1 · An opening image and a question.\n2 · A first-hand detail.\n3 · A poll about what to explore next." : "",
  ].filter(Boolean);
  return [
    `${options.format} · ${options.profile} · ${options.tone}`,
    ...(options.language !== "English" ? marathi : []),
    ...(options.language !== "Marathi" ? english : []),
  ].join("\n\n");
}

export async function findWikipedia(query: string, language: "mr" | "en", signal: AbortSignal) {
  const url = new URL(`https://${language}.wikipedia.org/w/api.php`);
  url.search = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrlimit: "5", gsrnamespace: "0",
    prop: "extracts|info", exintro: "1", explaintxt: "1", exsentences: "2", inprop: "url",
    format: "json", formatversion: "2", origin: "*",
  }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Wikipedia शोध उपलब्ध नाही.");
  const data = await response.json() as { query?: { pages?: { title: string; fullurl: string; extract?: string; index?: number }[] }; error?: unknown };
  if (data.error) throw new Error("Wikipedia शोध उपलब्ध नाही.");
  return (data.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).flatMap((page) => {
    if (!page.fullurl) return [];
    const result = new URL(page.fullurl);
    return result.origin === url.origin ? [{ title: page.title, url: result.href, summary: page.extract?.slice(0, 500) }] : [];
  });
}
