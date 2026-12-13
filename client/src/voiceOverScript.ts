const angles = {
  food: {
    pattern: /खाद्य|खाऊ|खाण|चव|पदार्थ|रेसिपी|मिसळ|वडापाव|वडा पाव|बिर्याणी|जेवण|food|recipe|restaurant|cafe|misal|biryani|vada pav|burger|taste/iu,
    focus: "पहिला घास घ्यायच्या आधी पदार्थाचा रंग आणि पोत बघा.",
    body: "पहिल्या घासात आधी काय जाणवतं, आणि नंतर कोणती चव टिकते? सोबतच्या पदार्थामुळे त्यात काय फरक पडतो, तेही पाहूया.",
    extra: "प्रत्येक घास सारखाच लागतो का, की चटणी किंवा रस्सा मिळाल्यावर चव बदलते? हाच फरक या ताटाची गोष्ट सांगतो.",
    end: "तुम्ही पहिला घास कशासोबत घ्याल?",
    en: ["Before the first bite, look closely at the color and texture.", "Notice the first flavor and what lingers. Then try the same bite with an accompaniment and see what changes.", "Does each bite taste the same, or does the sauce change the balance? That detail tells the story of the plate.", "What would you try with the first bite?"],
  },
  heritage: {
    pattern: /मंदिर|देवस्थान|समाधी|गड|किल्ल|ट्रेक|धबधब|भटकंती|प्रवास|तीर्थ|फिरायला|temple|fort|trek|travel|hike|waterfall|sajjangad|mandir|gad\b/iu,
    focus: "पहिली नजर परिसरावर पडते. पण थोडं जवळून पाहिलं की वेगळे तपशील दिसतात.",
    body: "आत जाण्यापूर्वी थोडं थांबा. दाराची रचना बघा आणि आजूबाजूचे आवाज ऐका. कितीही फोटो पाहिले असले, तरी एका जागेचा अनुभव अशा छोट्या गोष्टींतूनच कळतो.",
    extra: "आजूबाजूचे आवाज ऐकायला थोडा वेळ द्या. त्या क्षणी काय जाणवतं, ते फक्त एका फोटोमधून कळत नाही.",
    end: "पुढच्या भागात कोणतं ठिकाण पाहायला आवडेल?",
    en: ["The first thing you see is the setting. The story gets clearer when you look closer.", "Pause on the way in. Look at how the entrance is put together and listen to what's around you. That's the part a wide photo rarely captures.", "Take your time on the way out too. See what you notice now that you missed on the way in.", "What place should we explore in the next episode?"],
  },
  explainer: {
    pattern: /कसं|कसे|कसा|शिका|टिप्स|मार्गदर्शक|अभ्यास|तंत्र|how to|tutorial|guide|tips|learn|explain/iu,
    focus: "सुरुवातीला एकच गोष्ट समजून घेऊया. नेमका बदल कुठे होतो?",
    body: "पहिली पायरी नीट बघा. ती जमली की पुढची पायरी समजायला सोपी जाते. दोन्हीमधला फरक लक्षात आला की पूर्ण प्रक्रिया स्पष्ट होते.",
    extra: "एकदा स्वतः करून पाहा. जिथे अडखळाल तिथे थांबा आणि त्या एका पायरीकडे पुन्हा लक्ष द्या.",
    end: "यातली कोणती पायरी पुन्हा समजावून सांगू?",
    en: ["Start with one thing. Where does the actual change happen?", "Watch the first step closely. Once it clicks, the next step makes more sense. Compare the two and the whole process becomes easier to follow.", "Try it once yourself. If you get stuck, pause and go back to that one step.", "Which step would you like me to explain again?"],
  },
  story: {
    pattern: /गोष्ट|कथा|प्रेरणा|यश|संघर्ष|मुलाखत|story|journey|interview|inspir/iu,
    focus: "गोष्ट कुठून सुरू होते, आणि कोणता निर्णय तिला पुढे नेतो?",
    body: "आधी त्या वेळची परिस्थिती समजून घेऊया. मग त्या क्षणी कोणकोणते पर्याय होते हे पाहू. निर्णय समजला की पुढे काय घडलं, याला अर्थ मिळतो.",
    extra: "ही गोष्ट ऐकताना स्वतःला त्या जागी ठेवून पाहा. तुम्हाला कोणता पर्याय सहज वाटेल, आणि कोणता कठीण?",
    end: "त्या क्षणी तुम्ही काय केलं असतं?",
    en: ["Where does the story begin, and which choice moves it forward?", "First, look at the situation. Then consider what options were open at that point. The choice puts what happened next into context.", "Picture yourself there for a moment. Which option would feel easy, and which would be hard?", "What would you have done in that moment?"],
  },
  general: {
    pattern: /(?:)/u,
    focus: "या विषयात पहिल्यांदा काय दिसतं, आणि जवळून पाहिल्यावर काय लक्षात येतं?",
    body: "सुरुवात एका छोट्या उदाहरणापासून करूया. त्या उदाहरणात काय घडतं ते पाहा. मग त्याचा या विषयाशी नेमका काय संबंध आहे, ते उलगडूया.",
    extra: "आता हाच विचार तुमच्या अनुभवाला लावून पाहा. कोणता भाग जुळतो, आणि कुठे वेगळा विचार करावा लागतो?",
    end: "यातला कोणता भाग पुढे पाहायला आवडेल?",
    en: ["What do you notice at first, and what becomes clearer on a second look?", "Start with one small example. Watch what happens, then connect that detail to the bigger subject.", "Now compare it with your own experience. What matches, and where would you think about it differently?", "Which part would you like to see next?"],
  },
};

type ScriptOptions = {
  topic: string;
  title: string;
  language: "Marathi" | "English" | "Bilingual";
  tone: string;
  hookStyle: string;
  seconds: number;
  business: string;
  place: string;
  price: string;
  notes: string;
};

export function createVoiceOverScript(options: ScriptOptions) {
  const { language, seconds } = options;
  const title = (options.title.trim() || options.topic.trim()).replace(/[|\n]+/g, " — ").replace(/[.!?।]+$/u, "");
  const [kind, angle] = Object.entries(angles).find(([, value]) => value.pattern.test(`${title} ${options.topic}`))!;
  const english = language === "English";
  const bilingual = language === "Bilingual";
  const tone = options.tone || ({ food: "मैत्रीपूर्ण", heritage: "माहितीपूर्ण", explainer: "माहितीपूर्ण", story: "मैत्रीपूर्ण" } as Record<string, string>)[kind] || "मैत्रीपूर्ण";
  const opening = tone === "उत्साही"
    ? (english ? "Here’s where it gets interesting!" : "आता खरी मजा इथून सुरू होते!")
    : tone === "मजेशीर" ? (english ? "Here’s the funny part." : "इथेच गंमत आहे.") : "";
  const hooks = {
    Curiosity: english ? `${title}. ${angle.en[0]}` : `${title}. ${angle.focus}`,
    Question: english ? `When you think of ${title}, what stands out first?` : `${title} म्हटलं की तुम्हाला पहिल्यांदा काय आठवतं?`,
    Challenge: english ? `Take a closer look at ${title}. Can you spot the one detail that tells the story?` : `${title} नीट बघा. गोष्ट सांगणारा छोटासा तपशील ओळखता येतोय का?`,
    Story: english ? `Let's tell the story of ${title}, one moment at a time.` : `${title}. याची गोष्ट एका छोट्या क्षणापासून उलगडूया.`,
  };
  const automaticHook = kind === "story" ? hooks.Story : hooks.Curiosity;
  const hook = hooks[options.hookStyle as keyof typeof hooks] || automaticHook;
  const business = options.business.trim();
  const place = options.place.trim();
  const price = options.price.trim();
  const notes = options.notes.trim();
  const subject = [business, place].filter(Boolean).join(", ");
  const factualLines = [
    subject && (english ? `The location is ${subject}.` : `ठिकाण आहे ${subject}.`),
    price && (english ? `The price is ${price}.` : `किंमत ${price}.`),
    notes && `${notes.replace(/[.!?।]+$/u, "")}.`,
  ].filter(Boolean);
  const body = english ? angle.en[1] : angle.body;
  const extra = english ? angle.en[2] : angle.extra;
  const end = english || bilingual ? angle.en[3] : angle.end;
  const shortDetail = body.match(/^[^.!?]+[.!?]/u)?.[0] || body;
  const narration = [
    hook,
    seconds > 15 ? opening : "",
    ...(seconds === 15 ? factualLines.slice(0, 1) : factualLines),
    seconds === 15 ? (factualLines.length ? "" : shortDetail) : body,
    seconds >= 45 ? extra : "",
    seconds === 60 ? (english ? "Keep that detail in mind the next time you see something similar. It gives you a place to start asking better questions." : "पुढच्या वेळी असंच काही समोर आलं, तर हा तपशील लक्षात ठेवा. कोणती गोष्ट पुन्हा पाहायची आणि कुठे अजून प्रश्न विचारायचे, ते ठरवायला मदत होईल.") : "",
    end,
  ].filter(Boolean).join(" ");
  const visuals = {
    food: ["Cut from the whole dish to the first bite and its texture.", "पूर्ण ताट दाखवून पहिल्या घासाचा जवळचा शॉट घ्या."],
    heritage: ["Go from a wide view to an entrance detail and a moment of ambient sound.", "परिसराचा रुंद शॉट, प्रवेशाजवळचा तपशील आणि आजूबाजूचा आवाज दाखवा."],
    explainer: ["Show the first step and what changes by the next one.", "पहिली पायरी आणि पुढच्या पायरीतला बदल दाखवा."],
    story: ["Show the starting situation, then focus on the moment of choice.", "सुरुवातीची परिस्थिती दाखवा आणि निर्णयाच्या क्षणावर थांबा."],
    general: ["Show one concrete example, then end on the question.", "एक ठोस उदाहरण दाखवा आणि शेवटी प्रेक्षकांना प्रश्न विचारा."],
  }[kind as keyof typeof angles];
  const concept = english ? `Open on ${title}. ${visuals[0]}` : `${title} दाखवून सुरुवात करा. ${visuals[1]}`;
  return { concept, hook, tone, narration };
}
