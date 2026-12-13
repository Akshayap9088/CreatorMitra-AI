const commonWords: Record<string, string> = {
  aaj: "आज", aahe: "आहे", ahe: "आहे", aani: "आणि", ani: "आणि",
  aapla: "आपला", aapan: "आपण", aamhi: "आम्ही", cha: "चा", chi: "ची", che: "चे",
  chhan: "छान", chaha: "चहा", ek: "एक", khaugalli: "खाऊगल्ली",
  killa: "किल्ला", kuthe: "कुठे", machi: "माची", madhe: "मध्ये", maharashtra: "महाराष्ट्र",
  majha: "माझा", majhi: "माझी", marathi: "मराठी", mi: "मी", misal: "मिसळ",
  namaskar: "नमस्कार", pahila: "पहिला", pavsat: "पावसात", puneri: "पुणेरी",
  pune: "पुणे", rajgad: "राजगड", sahyadri: "सह्याद्री", safar: "सफर",
  sanjivani: "संजीवनी", satara: "सातारा", sinhagad: "सिंहगड", suvela: "सुवेळा",
  thikan: "ठिकाण", tumcha: "तुमचा", tumhi: "तुम्ही", vada: "वडा", velhe: "वेल्हे",
  swagat: "स्वागत", shradha: "श्रद्धा", shraddha: "श्रद्धा", dnyan: "ज्ञान", dnyaneshwar: "ज्ञानेश्वर",
  kshatra: "क्षत्र", kshama: "क्षमा", shikshan: "शिक्षण", prayatna: "प्रयत्न", prashna: "प्रश्न",
  karyakram: "कार्यक्रम", vyavsay: "व्यवसाय", vyavasay: "व्यवसाय", udyojak: "उद्योजक", udyojakansathi: "उद्योजकांसाठी",
  swatantra: "स्वतंत्र", rashtra: "राष्ट्र", shashtra: "शास्त्र", shastra: "शास्त्र", trikon: "त्रिकोण", vishesh: "विशेष",
  protsahan: "प्रोत्साहन", protsaahan: "प्रोत्साहन", krupaya: "कृपया", adhyaksha: "अध्यक्ष", mitra: "मित्र",
  sarv: "सर्व", sarva: "सर्व", prayog: "प्रयोग", kranti: "क्रांती", krushi: "कृषी", gruh: "गृह", drushya: "दृश्य",
  majkur: "मजकूर", manasala: "माणसाला", manasachi: "माणसाची", sathi: "साठी", saath: "साथ", ahech: "आहेच",
  pahate: "पहाटे", dhukyat: "धुक्यात", bhatakanti: "भटकंती", pavbhaji: "पावभाजी", khadyapadarth: "खाद्यपदार्थ",
  khup: "खूप", pahije: "पाहिजे", karu: "करू", kara: "करा", aamhala: "आम्हाला", sarvansathi: "सर्वांसाठी",
};

const vowels: Record<string, [string, string]> = {
  aa: ["आ", "ा"], ai: ["ऐ", "ै"], au: ["औ", "ौ"], ee: ["ई", "ी"],
  ii: ["ई", "ी"], oo: ["ऊ", "ू"], uu: ["ऊ", "ू"],
  a: ["अ", ""], i: ["इ", "ि"], u: ["उ", "ु"], e: ["ए", "े"], o: ["ओ", "ो"],
};

const consonants: Record<string, string> = {
  ksh: "क्ष", dny: "ज्ञ", jny: "ज्ञ", shr: "श्र", tr: "त्र", kh: "ख", gh: "घ", ch: "च", jh: "झ",
  th: "थ", dh: "ध", ph: "फ", bh: "भ", sh: "श", zh: "झ",
  T: "ट", Th: "ठ", D: "ड", Dh: "ढ", N: "ण", L: "ळ", Sh: "ष",
  k: "क", g: "ग", c: "च", j: "ज", t: "त", d: "द", n: "न",
  p: "प", f: "फ", b: "ब", m: "म", y: "य", r: "र", l: "ल",
  v: "व", w: "व", s: "स", h: "ह", q: "क", x: "क्स", z: "झ",
};

const latinToken = /[\p{L}\p{M}\p{N}_@#:/.'’+%\-]+/gu;
const english = new Set(["instagram", "youtube", "video", "reel", "reels", "caption", "subtitles", "creator", "public", "logo", "font", "script", "timeline", "preview", "food", "business", "studio"]);

function phoneticWord(word: string): string {
  const lower = word.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(commonWords, lower)) return commonWords[lower];
  if (english.has(lower) || /^[A-Z]{2,}$/u.test(word)) return word;
  let result = "";
  let hasConsonant = false;
  for (let start = 0; start < word.length;) {
    const candidates = [word.slice(start, start + 3), word.slice(start, start + 2), word[start]];
    const consonant = candidates.find((part) => consonants[part] || consonants[part.toLowerCase()]);
    if (consonant) {
      result += (hasConsonant ? "्" : "") + (consonants[consonant] ?? consonants[consonant.toLowerCase()]);
      start += consonant.length;
      hasConsonant = true;
      continue;
    }
    const vowel = candidates.find((part) => vowels[part.toLowerCase()]);
    if (!vowel) return word;
    result += vowels[vowel.toLowerCase()][hasConsonant ? 1 : 0];
    start += vowel.length;
    hasConsonant = false;
  }
  return result;
}

export function transliterateMarathi(value: string, includeUnfinished = true): string {
  return value.replace(latinToken, (token: string, offset: number) => {
    if (!includeUnfinished && offset + token.length === value.length) return token;
    // Preserve handles, URLs, numeric codes and mixed-script text.
    const plainWord = /^([A-Za-z]+)([.'’-]*)$/.exec(token);
    return plainWord ? phoneticWord(plainWord[1]) + plainWord[2] : token;
  });
}
