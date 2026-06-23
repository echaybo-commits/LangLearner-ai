import { useState, useEffect, useRef, useCallback } from "react";

// ══════════════════════════════════════════════════════════════
// PERSISTENT STORE  (in-memory, per session)
// ══════════════════════════════════════════════════════════════
const MEM = {};
const Store = {
  get: k => { try { return MEM[k] ? JSON.parse(MEM[k]) : null; } catch { return null; } },
  set: (k,v) => { MEM[k] = JSON.stringify(v); },
  del: k => { delete MEM[k]; },
};

// ══════════════════════════════════════════════════════════════
// AI WORD DATABASE ENGINE
// Every word, phrase, category is generated on-demand by Claude
// ══════════════════════════════════════════════════════════════
const AI_CACHE = {};  // cache generated content

async function aiGenWords(topic, langName, langCode, count = 15) {
  const cacheKey = `words_${langCode}_${topic}_${count}`;
  if (AI_CACHE[cacheKey]) return AI_CACHE[cacheKey];

  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 2000,
      system: `You are a language database engine. Return ONLY valid JSON array, no markdown, no explanation.`,
      messages: [{
        role: "user",
        content: `Generate ${count} vocabulary words/phrases for the topic "${topic}" in ${langName} for Arabic speakers.
Return ONLY a JSON array like:
[{"ar":"كلمة عربية","en":"${langCode === 'en' ? 'English word' : langName + ' word'}","em":"emoji","ex":"Example sentence in ${langName}.","cat":"${topic}"}]
Rules:
- "ar" = Arabic translation
- "en" = the ${langName} word/phrase  
- "em" = single relevant emoji
- "ex" = natural example sentence in ${langName}
- "cat" = category name in Arabic
- Mix common words with interesting phrases
- Vary difficulty from beginner to intermediate
Return ONLY the JSON array.`
      }]
    })
  });
  const data = await resp.json();
  const text = data.content?.map(b => b.text || "").join("") || "[]";
  try {
    const clean = text.replace(/```json|```/g, "").trim();
    const words = JSON.parse(clean);
    AI_CACHE[cacheKey] = words;
    return words;
  } catch {
    return [];
  }
}

async function aiSearchWord(query, langName, langCode) {
  const cacheKey = `search_${langCode}_${query}`;
  if (AI_CACHE[cacheKey]) return AI_CACHE[cacheKey];

  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1500,
      system: `You are a language dictionary engine. Return ONLY valid JSON, no markdown.`,
      messages: [{
        role: "user",
        content: `The user searched for: "${query}"
Language: ${langName} (code: ${langCode})

Return a JSON object:
{
  "found": true/false,
  "word": "${langName} word/phrase",
  "ar": "Arabic meaning",
  "em": "emoji",
  "pronunciation": "pronunciation guide",
  "examples": ["example 1 in ${langName}", "example 2 in ${langName}", "example 3 in ${langName}"],
  "examples_ar": ["Arabic translation 1", "Arabic translation 2", "Arabic translation 3"],
  "synonyms": ["synonym1", "synonym2"],
  "antonyms": ["antonym1"],
  "related": [{"ar":"كلمة","en":"word","em":"emoji"}],
  "tip": "Memory tip in Arabic",
  "level": "beginner/intermediate/advanced",
  "category": "category in Arabic"
}
Return ONLY the JSON object.`
      }]
    })
  });
  const data = await resp.json();
  const text = data.content?.map(b => b.text || "").join("") || "{}";
  try {
    const clean = text.replace(/```json|```/g, "").trim();
    const result = JSON.parse(clean);
    AI_CACHE[cacheKey] = result;
    return result;
  } catch { return { found: false }; }
}

async function aiExploreCategory(category, langName, langCode) {
  const cacheKey = `cat_${langCode}_${category}`;
  if (AI_CACHE[cacheKey]) return AI_CACHE[cacheKey];

  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 3000,
      system: `You are a language curriculum engine. Return ONLY valid JSON array.`,
      messages: [{
        role: "user",
        content: `Generate 25 vocabulary items for category "${category}" in ${langName} for Arabic speakers.
Return ONLY JSON array:
[{"ar":"Arabic","en":"${langName} word","em":"emoji","ex":"Example in ${langName}.","cat":"${category}"}]
Include: common words, useful phrases, idioms, collocations. Mix difficulty levels.
Return ONLY the JSON array, no markdown.`
      }]
    })
  });
  const data = await resp.json();
  const text = data.content?.map(b => b.text || "").join("") || "[]";
  try {
    const clean = text.replace(/```json|```/g, "").trim();
    const words = JSON.parse(clean);
    AI_CACHE[cacheKey] = words;
    return words;
  } catch { return []; }
}

// ══════════════════════════════════════════════════════════════
// LANGUAGES CONFIG
// ══════════════════════════════════════════════════════════════
const LANGUAGES = [
  { code:"en", name:"الإنجليزية",  nativeName:"English",    flag:"🇺🇸", color:"#3B82F6", tts:"en-US" },
  { code:"fr", name:"الفرنسية",    nativeName:"Français",   flag:"🇫🇷", color:"#EF4444", tts:"fr-FR" },
  { code:"es", name:"الإسبانية",   nativeName:"Español",    flag:"🇪🇸", color:"#F59E0B", tts:"es-ES" },
  { code:"de", name:"الألمانية",   nativeName:"Deutsch",    flag:"🇩🇪", color:"#8B5CF6", tts:"de-DE" },
  { code:"it", name:"الإيطالية",   nativeName:"Italiano",   flag:"🇮🇹", color:"#10B981", tts:"it-IT" },
  { code:"ja", name:"اليابانية",   nativeName:"日本語",      flag:"🇯🇵", color:"#EC4899", tts:"ja-JP" },
  { code:"zh", name:"الصينية",     nativeName:"中文",       flag:"🇨🇳", color:"#F97316", tts:"zh-CN" },
  { code:"ru", name:"الروسية",     nativeName:"Русский",    flag:"🇷🇺", color:"#6366F1", tts:"ru-RU" },
  { code:"tr", name:"التركية",     nativeName:"Türkçe",     flag:"🇹🇷", color:"#14B8A6", tts:"tr-TR" },
  { code:"pt", name:"البرتغالية",  nativeName:"Português",  flag:"🇧🇷", color:"#84CC16", tts:"pt-BR" },
  { code:"ar_en", name:"العربية للناطقين بالإنجليزية", nativeName:"العربية", flag:"🇸🇦", color:"#F59E0B", tts:"ar-SA" },
  { code:"ko", name:"الكورية",     nativeName:"한국어",      flag:"🇰🇷", color:"#6366F1", tts:"ko-KR" },
];

// ══════════════════════════════════════════════════════════════
// CURRICULUM UNITS  (AI generates words for each lesson)
// ══════════════════════════════════════════════════════════════
const UNITS_TEMPLATE = [
  { id:1,  title:"التحيات والتعارف",        icon:"👋", color:"#58CC02",
    lessons:[
      { id:"1-1", title:"التحيات الأساسية",    xp:10, topic:"basic greetings and farewells" },
      { id:"1-2", title:"التعارف والأسماء",     xp:15, topic:"introducing yourself, names, age, origin" },
      { id:"1-3", title:"المحادثة اليومية",     xp:20, topic:"daily conversation phrases and small talk" },
      { id:"1-4", title:"التعبير عن المشاعر",  xp:20, topic:"expressing emotions and feelings" },
    ]},
  { id:2,  title:"الأرقام والألوان والوقت",  icon:"🔢", color:"#1CB0F6",
    lessons:[
      { id:"2-1", title:"الأرقام 1-100",       xp:10, topic:"numbers 1 to 100 and counting" },
      { id:"2-2", title:"الألوان والأشكال",     xp:10, topic:"colors, shapes, and sizes" },
      { id:"2-3", title:"الوقت والتاريخ",       xp:15, topic:"time, days, months, seasons, dates" },
      { id:"2-4", title:"الكميات والمقاييس",   xp:15, topic:"quantities, measurements, weights" },
    ]},
  { id:3,  title:"الطعام والشراب",            icon:"🍽️", color:"#FF4B4B",
    lessons:[
      { id:"3-1", title:"الفواكه والخضار",      xp:10, topic:"fruits and vegetables vocabulary" },
      { id:"3-2", title:"الوجبات والطهي",       xp:15, topic:"meals, cooking methods, kitchen items" },
      { id:"3-3", title:"في المطعم",             xp:20, topic:"restaurant phrases, ordering food, menu items" },
      { id:"3-4", title:"الأطعمة العالمية",     xp:20, topic:"world cuisines, street food, dietary preferences" },
    ]},
  { id:4,  title:"السفر والأماكن",             icon:"✈️", color:"#FF9600",
    lessons:[
      { id:"4-1", title:"في المطار",             xp:20, topic:"airport vocabulary, check-in, boarding, customs" },
      { id:"4-2", title:"الفندق والإقامة",       xp:20, topic:"hotel, accommodation, check-in, facilities" },
      { id:"4-3", title:"الاتجاهات والمواصلات", xp:15, topic:"directions, transportation, public transit" },
      { id:"4-4", title:"أماكن المدينة",         xp:15, topic:"city places, landmarks, tourist attractions" },
    ]},
  { id:5,  title:"الأسرة والعلاقات",          icon:"👨‍👩‍👧", color:"#CE82FF",
    lessons:[
      { id:"5-1", title:"أفراد العائلة",         xp:15, topic:"family members, relatives, family relations" },
      { id:"5-2", title:"العلاقات الاجتماعية",  xp:15, topic:"social relationships, friendship, love" },
      { id:"5-3", title:"الجسم البشري",          xp:15, topic:"human body parts, organs, physical description" },
      { id:"5-4", title:"عند الطبيب",            xp:20, topic:"doctor, symptoms, illness, medicine, health" },
    ]},
  { id:6,  title:"العمل والمهن",              icon:"💼", color:"#2B70C9",
    lessons:[
      { id:"6-1", title:"المهن والوظائف",        xp:20, topic:"professions, jobs, careers" },
      { id:"6-2", title:"في المكتب",             xp:20, topic:"office vocabulary, work tasks, meetings, emails" },
      { id:"6-3", title:"البيع والشراء",          xp:20, topic:"shopping, money, prices, bargaining" },
      { id:"6-4", title:"التكنولوجيا والإنترنت", xp:25, topic:"technology, internet, social media, devices" },
    ]},
  { id:7,  title:"الطبيعة والبيئة",           icon:"🌿", color:"#22C55E",
    lessons:[
      { id:"7-1", title:"الطقس والمناخ",         xp:15, topic:"weather, climate, natural phenomena" },
      { id:"7-2", title:"الحيوانات والنباتات",   xp:15, topic:"animals, plants, nature vocabulary" },
      { id:"7-3", title:"البيئة والاستدامة",     xp:20, topic:"environment, sustainability, pollution, recycling" },
      { id:"7-4", title:"الكوارث الطبيعية",     xp:20, topic:"natural disasters, emergency, survival" },
    ]},
  { id:8,  title:"التعليم والمعرفة",          icon:"🏫", color:"#A855F7",
    lessons:[
      { id:"8-1", title:"في الفصل الدراسي",     xp:15, topic:"classroom vocabulary, school supplies, student life" },
      { id:"8-2", title:"المواد الدراسية",       xp:15, topic:"school subjects, academic disciplines" },
      { id:"8-3", title:"في الجامعة",            xp:20, topic:"university, degrees, research, academic life" },
      { id:"8-4", title:"اللغة والتواصل",       xp:20, topic:"language learning, communication skills, grammar terms" },
    ]},
  { id:9,  title:"الرياضة والترفيه",          icon:"⚽", color:"#F43F5E",
    lessons:[
      { id:"9-1", title:"الرياضات الشائعة",     xp:15, topic:"popular sports, games, competitions" },
      { id:"9-2", title:"الموسيقى والفنون",     xp:15, topic:"music, arts, entertainment, culture" },
      { id:"9-3", title:"الهوايات والاهتمامات", xp:15, topic:"hobbies, leisure activities, interests" },
      { id:"9-4", title:"الأفلام والمسلسلات",   xp:20, topic:"movies, TV shows, cinema vocabulary" },
    ]},
  { id:10, title:"القواعد والأفعال",          icon:"📖", color:"#0EA5E9",
    lessons:[
      { id:"10-1", title:"أفعال الحركة",         xp:20, topic:"action verbs, movement, physical activities" },
      { id:"10-2", title:"أفعال يومية",          xp:20, topic:"daily routine verbs, household activities" },
      { id:"10-3", title:"الصفات والأوصاف",     xp:15, topic:"adjectives, descriptive words, personality traits" },
      { id:"10-4", title:"حروف الجر والروابط",  xp:15, topic:"prepositions, conjunctions, connecting words" },
    ]},
  { id:11, title:"الأعمال والاقتصاد",         icon:"📈", color:"#6366F1",
    lessons:[
      { id:"11-1", title:"عالم المال والأعمال", xp:25, topic:"business, finance, economics, investment" },
      { id:"11-2", title:"التسويق والمبيعات",   xp:25, topic:"marketing, sales, advertising, branding" },
      { id:"11-3", title:"القانون والحقوق",     xp:25, topic:"law, legal terms, rights, contracts" },
      { id:"11-4", title:"ريادة الأعمال",       xp:30, topic:"entrepreneurship, startups, innovation" },
    ]},
  { id:12, title:"الثقافة والتاريخ",          icon:"🏛️", color:"#B45309",
    lessons:[
      { id:"12-1", title:"الحضارات والتاريخ",  xp:25, topic:"civilizations, history, ancient world" },
      { id:"12-2", title:"الأديان والمعتقدات", xp:20, topic:"religions, beliefs, traditions, rituals" },
      { id:"12-3", title:"الفنون والأدب",       xp:20, topic:"arts, literature, poetry, famous works" },
      { id:"12-4", title:"الأعياد والمناسبات", xp:20, topic:"holidays, celebrations, festivals, traditions" },
    ]},
  { id:13, title:"العلوم والتقنية",           icon:"🔬", color:"#0891B2",
    lessons:[
      { id:"13-1", title:"علوم الطبيعة",        xp:25, topic:"physics, chemistry, biology, science" },
      { id:"13-2", title:"الفضاء والكون",        xp:25, topic:"space, universe, astronomy, planets" },
      { id:"13-3", title:"الطب والصحة العامة",  xp:25, topic:"medicine, public health, anatomy, diseases" },
      { id:"13-4", title:"الذكاء الاصطناعي",   xp:30, topic:"artificial intelligence, machine learning, robotics, future tech" },
    ]},
  { id:14, title:"المشاعر والنفس",            icon:"🧠", color:"#DC2626",
    lessons:[
      { id:"14-1", title:"علم النفس",            xp:25, topic:"psychology, mental health, emotions, therapy" },
      { id:"14-2", title:"العلاقات الإنسانية",  xp:20, topic:"human relationships, empathy, conflict resolution" },
      { id:"14-3", title:"الفلسفة والتفكير",    xp:25, topic:"philosophy, critical thinking, logic, wisdom" },
      { id:"14-4", title:"التطوير الذاتي",       xp:25, topic:"self-development, motivation, habits, success" },
    ]},
  { id:15, title:"المستوى المتقدم",           icon:"🏆", color:"#7C3AED",
    lessons:[
      { id:"15-1", title:"التعابير الاصطلاحية", xp:30, topic:"idioms, expressions, proverbs, sayings" },
      { id:"15-2", title:"الكتابة الرسمية",     xp:30, topic:"formal writing, business letters, essays, reports" },
      { id:"15-3", title:"خطاب الأعمال",        xp:30, topic:"business communication, presentations, negotiations" },
      { id:"15-4", title:"اللغة الأدبية",       xp:35, topic:"literary language, poetry, metaphors, rhetoric" },
    ]},
];

// ══════════════════════════════════════════════════════════════
// EXERCISE GENERATOR
// ══════════════════════════════════════════════════════════════
function buildExercises(words, count = 10) {
  if (!words || words.length < 2) return [];
  const pool = [...words].sort(() => Math.random() - 0.5).slice(0, Math.min(count + 4, words.length));
  const exs = [];
  const types = ["mcq_ar_en","mcq_en_ar","fill_blank","emoji_guess","true_false","sort_letters"];
  pool.forEach((word, i) => {
    const wrong = words.filter(x => x.en !== word.en).sort(() => Math.random() - 0.5).slice(0, 3);
    if (wrong.length < 3) return;
    const type = types[i % types.length];
    if (type === "mcq_ar_en") exs.push({ type, word, q:`ما معنى "${word.ar}"؟`, answer: word.en, choices: [...wrong, word].sort(() => Math.random() - 0.5).map(x => x.en) });
    else if (type === "mcq_en_ar") exs.push({ type, word, q:`What does "${word.en}" mean?`, answer: word.ar, choices: [...wrong, word].sort(() => Math.random() - 0.5).map(x => x.ar) });
    else if (type === "fill_blank") { const blank = word.ex?.replace(new RegExp(word.en, "i"), "_____") || `_____ (${word.ar})`; exs.push({ type, word, q:`أكمل: ${blank}`, answer: word.en, hint: word.ar, choices: [...wrong, word].sort(() => Math.random() - 0.5).map(x => x.en) }); }
    else if (type === "emoji_guess") exs.push({ type, word, q:`${word.em}  ما الكلمة؟`, answer: word.en, choices: [...wrong, word].sort(() => Math.random() - 0.5).map(x => x.en) });
    else if (type === "true_false") { const isTrue = Math.random() > 0.5; const shown = isTrue ? word.en : (wrong[0] || word).en; exs.push({ type, word, q:`"${word.ar}" = "${shown}"؟`, answer: isTrue ? "صح" : "خطأ", choices: ["صح","خطأ"] }); }
    else if (type === "sort_letters") { const letters = word.en.toUpperCase().split("").sort(() => Math.random() - 0.5).join("-"); exs.push({ type, word, q:`رتب الحروف: ${letters}`, answer: word.en, hint: word.ar, choices: [...wrong, word].sort(() => Math.random() - 0.5).map(x => x.en) }); }
  });
  return exs.sort(() => Math.random() - 0.5).slice(0, count);
}

// ══════════════════════════════════════════════════════════════
// TTS / ASR
// ══════════════════════════════════════════════════════════════
function speak(text, tts = "en-US") {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = tts; u.rate = 0.85; u.pitch = 1;
  window.speechSynthesis.speak(u);
}

function useASR(tts = "en-US", onResult) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  const start = useCallback(() => {
    const S = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!S) { alert("المتصفح لا يدعم التعرف على الصوت. جرب Chrome."); return; }
    ref.current = new S(); ref.current.lang = tts;
    ref.current.onresult = e => { onResult(e.results[0][0].transcript); setOn(false); };
    ref.current.onerror = () => setOn(false);
    ref.current.onend = () => setOn(false);
    ref.current.start(); setOn(true);
  }, [tts, onResult]);
  const stop = useCallback(() => { ref.current?.stop(); setOn(false); }, []);
  return { on, start, stop };
}

// ══════════════════════════════════════════════════════════════
// DESIGN TOKENS
// ══════════════════════════════════════════════════════════════
const bg0 = "#070B14", bg1 = "#0F172A", bg2 = "#1E293B", bg3 = "#334155";
const T = {
  page: { minHeight:"100vh", background:bg0, fontFamily:"'Segoe UI',Tahoma,sans-serif", color:"white", direction:"rtl" },
  card: { background:bg2, borderRadius:16, border:`1px solid ${bg3}` },
  inp:  { width:"100%", background:bg1, border:`2px solid ${bg3}`, borderRadius:12, padding:"12px 16px", color:"white", fontSize:14, outline:"none", boxSizing:"border-box", direction:"rtl" },
  btn:  (c="#58CC02") => ({ background:`linear-gradient(135deg,${c},${c}bb)`, border:"none", borderRadius:12, padding:"13px 20px", color:"white", fontWeight:700, cursor:"pointer", fontSize:15, width:"100%" }),
};

// ══════════════════════════════════════════════════════════════
// COMPONENTS
// ══════════════════════════════════════════════════════════════
function PBar({ pct, color = "#58CC02", h = 12 }) {
  return (
    <div style={{ background:bg3, borderRadius:99, height:h, overflow:"hidden" }}>
      <div style={{ background:color, height:"100%", width:`${Math.min(100, pct)}%`, borderRadius:99, transition:"width 0.5s" }} />
    </div>
  );
}

function Spinner({ color = "#58CC02" }) {
  return (
    <div style={{ display:"flex", justifyContent:"center", alignItems:"center", gap:8, padding:20 }}>
      {[0,1,2].map(i => <div key={i} style={{ width:10, height:10, borderRadius:"50%", background:color, animation:`bb 1s ${i*0.2}s infinite` }} />)}
    </div>
  );
}

function Tag({ children, color = "#58CC02" }) {
  return <span style={{ background:color+"22", color, border:`1px solid ${color}44`, borderRadius:8, padding:"2px 10px", fontSize:11, fontWeight:700 }}>{children}</span>;
}

// ══════════════════════════════════════════════════════════════
// MAIN APP
// ══════════════════════════════════════════════════════════════
export default function App() {
  // ── Auth ──
  const [user, setUser]   = useState(() => Store.get("user"));
  const [authMode, setAM] = useState("login");
  const [af, setAf]       = useState({ name:"", email:"", pw:"" });
  const [authErr, setAE]  = useState("");

  // ── Nav ──
  const [screen, setScreen] = useState("home");
  const [tab, setTab]       = useState("learn");
  const [lang, setLang]     = useState(() => Store.get("lang") || null);

  // ── Lesson ──
  const [unit, setUnit]   = useState(null);
  const [lesson, setLesson] = useState(null);
  const [words, setWords] = useState([]);
  const [wordsLoading, setWL] = useState(false);
  const [wi, setWi]       = useState(0);
  const [phase, setPhase] = useState("study");
  const [exs, setExs]     = useState([]);
  const [ei, setEi]       = useState(0);
  const [lives, setLives] = useState(5);
  const [score, setScore] = useState(0);
  const [ans, setAns]     = useState(null);
  const [fb, setFb]       = useState(null);
  const [isExam, setIsExam] = useState(false);

  // ── Dictionary ──
  const [dictQ, setDictQ]     = useState("");
  const [dictRes, setDictRes] = useState(null);
  const [dictLoad, setDictL]  = useState(false);
  const [dictMode, setDictMode] = useState("search"); // search | explore | result
  const [exploreWords, setEW] = useState([]);
  const [exploreCat, setEC]   = useState("");
  const [exploreLoad, setEL]  = useState(false);

  // ── Chat ──
  const [msgs, setMsgs]   = useState([{ role:"a", text:"مرحباً! 🦜 أنا مدرسك الذكي. اسألني عن أي كلمة، اطلب تمريناً، أو تحدث معي لممارسة اللغة!" }]);
  const [ci, setCi]       = useState("");
  const [cLoad, setCLoad] = useState(false);
  const cRef              = useRef(null);

  // ── Progress ──
  const prog    = () => user ? Store.get(`p_${user.email}`) || {} : {};
  const saveProg = p  => { if (user) Store.set(`p_${user.email}`, p); };
  const [pd, setPd] = useState(prog);
  useEffect(() => setPd(prog()), [user]);

  const xp       = pd.xp     || 0;
  const streak   = pd.streak || 0;
  const doneL    = pd.doneL  || [];
  const doneU    = pd.doneU  || [];
  const learnedW = pd.learnedW || 0;

  function addXP(v, wCount = 0) {
    const p = prog();
    p.xp       = (p.xp || 0) + v;
    p.streak   = (p.streak || 0) || 1;
    p.learnedW = (p.learnedW || 0) + wCount;
    saveProg(p); setPd({ ...p });
  }
  function finishLesson(id) {
    const p = prog(); p.doneL = [...new Set([...(p.doneL || []), id])]; saveProg(p); setPd({ ...p });
  }
  function finishUnit(id) {
    const p = prog(); p.doneU = [...new Set([...(p.doneU || []), id])]; saveProg(p); setPd({ ...p });
  }

  const curLang = LANGUAGES.find(x => x.code === lang);
  const totalL  = UNITS_TEMPLATE.length * 4;

  function unitUnlocked(ui)    { return ui === 0 || doneU.includes(UNITS_TEMPLATE[ui - 1].id); }
  function lessonUnlocked(ui, li) { return unitUnlocked(ui) && (li === 0 || doneL.includes(UNITS_TEMPLATE[ui].lessons[li - 1].id)); }
  function unitAllDone(u)      { return u.lessons.every(l => doneL.includes(l.id)); }

  // ── Auth ──
  function doAuth() {
    setAE("");
    const users = Store.get("users") || {};
    if (authMode === "register") {
      if (!af.name || !af.email || !af.pw) { setAE("يرجى ملء جميع الحقول"); return; }
      if (users[af.email]) { setAE("البريد مسجل مسبقاً"); return; }
      users[af.email] = { name:af.name, email:af.email, pw:af.pw, avatar:"😊" };
      Store.set("users", users);
    } else {
      if (!users[af.email] || users[af.email].pw !== af.pw) { setAE("بيانات غير صحيحة"); return; }
    }
    const u = users[af.email]; Store.set("user", u); setUser(u);
    setScreen(lang ? "units" : "select_lang");
  }
  function googleLogin() {
    const users = Store.get("users") || {};
    const e = "google@user.com";
    if (!users[e]) users[e] = { name:"مستخدم Google", email:e, pw:"", avatar:"🌐", provider:"google" };
    Store.set("users", users); Store.set("user", users[e]); setUser(users[e]);
    setScreen(lang ? "units" : "select_lang");
  }
  function logout() { Store.del("user"); setUser(null); setScreen("home"); }

  // ── Lesson flow ──
  async function goLesson(u, l) {
    setUnit(u); setLesson(l); setWi(0); setPhase("study");
    setLives(5); setScore(0); setAns(null); setFb(null); setIsExam(false);
    setWords([]); setWL(true); setScreen("lesson");
    const w = await aiGenWords(l.topic, curLang.name, lang, 15);
    setWords(w); setWL(false);
  }

  async function goExam(u) {
    setUnit(u); setLesson(null); setIsExam(true); setPhase("loading"); setScreen("lesson");
    setLives(5); setScore(0); setAns(null); setFb(null);
    // Load words from all lessons for exam
    let allW = [];
    for (const l of u.lessons) {
      const w = await aiGenWords(l.topic, curLang.name, lang, 8);
      allW = [...allW, ...w];
    }
    const e = buildExercises(allW, 20);
    setExs(e); setEi(0); setPhase("quiz");
  }

  function startQuiz() {
    if (words.length < 4) return;
    const e = buildExercises(words, 10);
    setExs(e); setEi(0); setAns(null); setFb(null); setPhase("quiz");
  }

  function handleAns(choice) {
    if (ans !== null) return;
    const q = exs[ei];
    const ok = choice.trim().toLowerCase() === q.answer.trim().toLowerCase();
    setAns(choice);
    if (ok) { setScore(s => s + 1); setFb({ ok:true, msg:"ممتاز! 🎉", ex:q.word?.ex }); }
    else    { setLives(l => l - 1); setFb({ ok:false, msg:`الصواب: "${q.answer}"`, ex:q.word?.ex }); }
  }

  function nextEx() {
    const done = ei + 1 >= exs.length || lives <= 0;
    if (done) {
      const earned = score * 10 + (lives > 0 ? 30 : 0) + (isExam ? 100 : 0);
      addXP(earned, words.length);
      if (!isExam && lesson) finishLesson(lesson.id);
      if (isExam && unit) finishUnit(unit.id);
      setScreen("result");
    } else { setEi(i => i + 1); setAns(null); setFb(null); }
  }

  // ── Chat ──
  const asr = useASR(curLang?.tts || "en-US", t => setCi(t));
  useEffect(() => { if (cRef.current) cRef.current.scrollTop = cRef.current.scrollHeight; }, [msgs]);

  async function sendMsg(override) {
    const txt = (override || ci).trim(); if (!txt || cLoad) return;
    setCi(""); setMsgs(p => [...p, { role:"u", text:txt }]); setCLoad(true);
    try {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({
          model:"claude-sonnet-4-6", max_tokens:1000,
          system:`أنت مدرس لغات خبير ذكي واسمك "لغو". المستخدم يتعلم ${curLang?.name || "الإنجليزية"}. 
قواعد:
- أجب بالعربية دائماً ما لم يطلب غير ذلك
- إذا سأل عن كلمة: أعطه الترجمة + مثال + تلفظ + كلمات مشابهة
- إذا كتب بالإنجليزية: صحح أخطاءه برفق وشجعه
- إذا طلب تمريناً: اعطه واحداً
- كن مرحاً ومشجعاً
- الردود قصيرة ومفيدة (3-5 أسطر)`,
          messages: [...msgs.slice(-10).map(m => ({ role:m.role==="a"?"assistant":"user", content:m.text })), { role:"user", content:txt }]
        })
      });
      const d = await r.json();
      const reply = d.content?.map(b => b.text || "").join("") || "عذراً حدث خطأ.";
      setMsgs(p => [...p, { role:"a", text:reply }]);
      speak(reply.slice(0, 150), curLang?.tts || "en-US");
    } catch { setMsgs(p => [...p, { role:"a", text:"خطأ في الاتصال." }]); }
    setCLoad(false);
  }

  // ── Dictionary ──
  async function doSearch() {
    if (!dictQ.trim()) return;
    setDictL(true); setDictMode("result"); setDictRes(null);
    const r = await aiSearchWord(dictQ, curLang?.name || "الإنجليزية", lang || "en");
    setDictRes(r); setDictL(false);
  }

  async function doExplore(cat) {
    setEC(cat); setEL(true); setEW([]); setDictMode("explore");
    const w = await aiExploreCategory(cat, curLang?.name || "الإنجليزية", lang || "en");
    setEW(w); setEL(false);
  }

  // ══════════════════════════════════════════════════════════════
  // SCREENS
  // ══════════════════════════════════════════════════════════════

  // ── HOME ──
  if (screen === "home") return (
    <div style={{ ...T.page, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:28 }}>
      <style>{css}</style>
      <div style={{ fontSize:80, marginBottom:8, filter:"drop-shadow(0 0 24px #58CC0266)" }}>🦜</div>
      <h1 style={{ fontSize:44, fontWeight:900, margin:"0 0 4px", background:"linear-gradient(135deg,#58CC02,#89E219)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>LinguaAI</h1>
      <p style={{ color:"#64748B", marginBottom:12, fontSize:15 }}>أذكى تطبيق لتعلم اللغات بالذكاء الاصطناعي 🤖</p>
      <div style={{ display:"flex", gap:20, marginBottom:36 }}>
        {[{ n:"∞", l:"كلمة بـ AI" }, { n:"15", l:"وحدة" }, { n:"12", l:"لغة" }].map(s => (
          <div key={s.l} style={{ textAlign:"center" }}>
            <div style={{ fontSize:26, fontWeight:900, color:"#58CC02" }}>{s.n}</div>
            <div style={{ fontSize:11, color:"#64748B" }}>{s.l}</div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:12, width:"100%", maxWidth:360 }}>
        <button onClick={() => setScreen("auth")} style={{ ...T.btn("#58CC02"), padding:18, fontSize:18, borderRadius:16 }}>🚀 ابدأ التعلم مجاناً</button>
        {user && <button onClick={() => setScreen(lang ? "units" : "select_lang")} style={{ background:"transparent", border:`2px solid ${bg3}`, borderRadius:14, padding:14, color:"#CBD5E1", cursor:"pointer", fontSize:15 }}>📖 متابعة التعلم</button>}
      </div>
      <div style={{ marginTop:40, ...T.card, padding:"16px 24px", maxWidth:360, width:"100%", display:"flex", gap:14, alignItems:"flex-start" }}>
        <span style={{ fontSize:28 }}>🤖</span>
        <div style={{ fontSize:13, color:"#94A3B8", lineHeight:1.6 }}>
          <strong style={{ color:"white" }}>قاعدة بيانات لانهائية بالذكاء الاصطناعي —</strong> كل كلمة في العالم متاحة! اكتب أي موضوع وسيولّد AI الكلمات فوراً.
        </div>
      </div>
    </div>
  );

  // ── AUTH ──
  if (screen === "auth") return (
    <div style={{ ...T.page, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:24 }}>
      <style>{css}</style>
      <div style={{ fontSize:52, marginBottom:8 }}>🦜</div>
      <h2 style={{ margin:"0 0 24px", fontSize:26, fontWeight:900 }}>LinguaAI</h2>
      <div style={{ width:"100%", maxWidth:380, ...T.card, padding:28 }}>
        <div style={{ display:"flex", marginBottom:20, background:bg1, borderRadius:12, padding:4 }}>
          {["login","register"].map(m => (
            <button key={m} onClick={() => setAM(m)} style={{ flex:1, padding:10, borderRadius:10, border:"none", background:authMode===m?"#58CC02":"transparent", color:authMode===m?"white":"#64748B", fontWeight:700, cursor:"pointer", fontSize:14 }}>
              {m === "login" ? "دخول" : "حساب جديد"}
            </button>
          ))}
        </div>
        {authMode === "register" && <input value={af.name} onChange={e => setAf(f => ({...f, name:e.target.value}))} placeholder="الاسم الكامل" style={{ ...T.inp, marginBottom:10 }} />}
        <input value={af.email} onChange={e => setAf(f => ({...f, email:e.target.value}))} placeholder="البريد الإلكتروني" type="email" style={{ ...T.inp, marginBottom:10 }} />
        <input value={af.pw} onChange={e => setAf(f => ({...f, pw:e.target.value}))} onKeyDown={e => e.key==="Enter" && doAuth()} placeholder="كلمة المرور" type="password" style={{ ...T.inp, marginBottom:10 }} />
        {authErr && <div style={{ color:"#EF4444", fontSize:13, marginBottom:10, textAlign:"center" }}>{authErr}</div>}
        <button onClick={doAuth} style={{ ...T.btn("#58CC02"), marginBottom:10, fontSize:16, padding:15 }}>
          {authMode === "login" ? "دخول ←" : "إنشاء حساب"}
        </button>
        <div style={{ textAlign:"center", color:"#64748B", fontSize:13, marginBottom:10 }}>― أو ―</div>
        <button onClick={googleLogin} style={{ width:"100%", background:"#fff", border:"2px solid #E5E7EB", borderRadius:12, padding:13, color:"#333", fontWeight:700, fontSize:15, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:10 }}>
          <span style={{ fontSize:20 }}>🌐</span> الدخول بحساب Google
        </button>
        <button onClick={() => setScreen("home")} style={{ width:"100%", background:"none", border:"none", color:"#64748B", marginTop:12, cursor:"pointer", fontSize:13 }}>← العودة</button>
      </div>
    </div>
  );

  // ── SELECT LANG ──
  if (screen === "select_lang") return (
    <div style={{ ...T.page, padding:24 }}>
      <style>{css}</style>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:20 }}>
        <button onClick={() => setScreen("home")} style={{ background:"none", border:"none", color:"#64748B", fontSize:22, cursor:"pointer" }}>←</button>
        <h2 style={{ margin:0, fontSize:22, fontWeight:800 }}>اختر لغة للتعلم</h2>
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:9 }}>
        {LANGUAGES.map(l => (
          <button key={l.code} onClick={() => { setLang(l.code); Store.set("lang", l.code); setTab("learn"); setScreen("units"); }}
            style={{ ...T.card, padding:"14px 16px", display:"flex", alignItems:"center", gap:14, cursor:"pointer", border:`2px solid ${bg3}`, background:bg2, textAlign:"right" }}
            onMouseEnter={e => e.currentTarget.style.borderColor = l.color}
            onMouseLeave={e => e.currentTarget.style.borderColor = bg3}>
            <span style={{ fontSize:30 }}>{l.flag}</span>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:15, fontWeight:700 }}>{l.name}</div>
              <div style={{ fontSize:11, color:"#64748B" }}>{l.nativeName} · {UNITS_TEMPLATE.length} وحدات · ∞ كلمة</div>
            </div>
            <span style={{ color:l.color, fontSize:16 }}>←</span>
          </button>
        ))}
      </div>
    </div>
  );

  // ── MAIN TABS ──
  if (["units","dictionary","chat","profile"].includes(screen)) {
    const contentMap = {
      // ── LEARN TAB ──
      learn: (
        <div style={{ padding:"0 14px 90px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, padding:"14px 0" }}>
            <span style={{ fontSize:26 }}>{curLang?.flag}</span>
            <div>
              <div style={{ fontWeight:800, fontSize:16 }}>{curLang?.name}</div>
              <div style={{ fontSize:11, color:"#64748B" }}>⚡{xp} XP &nbsp;🔥{streak} يوم &nbsp;📚{learnedW} كلمة</div>
            </div>
            <button onClick={() => setScreen("select_lang")} style={{ marginRight:"auto", background:"none", border:"none", color:"#64748B", fontSize:12, cursor:"pointer" }}>تغيير</button>
          </div>
          <div style={{ ...T.card, padding:"12px 16px", marginBottom:18, background:"linear-gradient(135deg,#1E3A5F,#0F2744)", border:"1px solid #1E3A8F" }}>
            <div style={{ fontSize:11, color:"#93C5FD", marginBottom:5 }}>التقدم الكلي</div>
            <PBar pct={(doneL.length / totalL) * 100} color="#3B82F6" />
            <div style={{ fontSize:11, color:"#64748B", marginTop:4 }}>{doneL.length}/{totalL} درس · {doneU.length}/{UNITS_TEMPLATE.length} وحدات مكتملة</div>
          </div>
          {UNITS_TEMPLATE.map((u, ui) => {
            const unlocked = unitUnlocked(ui);
            const allDone  = unitAllDone(u);
            const examDone = doneU.includes(u.id);
            return (
              <div key={u.id} style={{ marginBottom:22, opacity:unlocked ? 1 : 0.4 }}>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:9 }}>
                  <div style={{ width:36, height:36, borderRadius:10, background:u.color+"22", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>{u.icon}</div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700, fontSize:14 }}>الوحدة {ui + 1}: {u.title}</div>
                    <div style={{ fontSize:11, color:"#64748B" }}>4 دروس + امتحان · ∞ كلمة بـ AI</div>
                  </div>
                  {examDone && <Tag color="#FFD700">🏆 مكتملة</Tag>}
                  {!unlocked && <span>🔒</span>}
                </div>
                {u.lessons.map((l, li) => {
                  const lok = lessonUnlocked(ui, li), done = doneL.includes(l.id);
                  return (
                    <button key={l.id} onClick={() => lok && user && goLesson(u, l)}
                      style={{ ...T.card, width:"100%", padding:"11px 14px", display:"flex", alignItems:"center", gap:10, cursor:lok&&user?"pointer":"not-allowed", marginBottom:7, border:`2px solid ${done?u.color:lok?bg3:"transparent"}`, background:done?u.color+"18":bg2, textAlign:"right" }}>
                      <span style={{ fontSize:18 }}>{!lok?"🔒":done?"✅":"📖"}</span>
                      <div style={{ flex:1 }}>
                        <div style={{ fontWeight:600, fontSize:14 }}>{l.title}</div>
                        <div style={{ fontSize:11, color:"#64748B" }}>15 كلمة بـ AI · {l.type === "sentences" ? "جمل" : "مفردات"}</div>
                      </div>
                      <Tag color={u.color}>⚡{l.xp}</Tag>
                    </button>
                  );
                })}
                <button onClick={() => allDone && !examDone && user && goExam(u)}
                  style={{ ...T.card, width:"100%", padding:"11px 14px", display:"flex", alignItems:"center", gap:10, cursor:allDone&&!examDone&&user?"pointer":"not-allowed", marginBottom:4, border:`2px solid ${examDone?"#FFD700":allDone?"#FF9600":bg3}`, background:examDone?"#78350F22":allDone?"#FF960018":bg2, textAlign:"right" }}>
                  <span style={{ fontSize:18 }}>{examDone?"🏆":allDone?"📝":"🔒"}</span>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700, fontSize:14, color:examDone?"#FFD700":allDone?"#FF9600":"#64748B" }}>امتحان الوحدة {ui + 1}</div>
                    <div style={{ fontSize:11, color:"#64748B" }}>{examDone?"مكتمل ✓":allDone?"20 سؤال شامل بـ AI":"أكمل كل الدروس أولاً"}</div>
                  </div>
                  <Tag color="#FF9600">⚡100</Tag>
                </button>
              </div>
            );
          })}
        </div>
      ),

      // ── DICTIONARY TAB ──
      dictionary: (
        <div style={{ padding:"14px 14px 90px" }}>
          <h2 style={{ marginTop:0, marginBottom:4, fontSize:18 }}>🔍 القاموس اللانهائي</h2>
          <p style={{ color:"#64748B", fontSize:12, marginBottom:14 }}>أي كلمة في العالم — يجيبك AI فوراً</p>

          {/* Search bar */}
          <div style={{ display:"flex", gap:8, marginBottom:14 }}>
            <input value={dictQ} onChange={e => setDictQ(e.target.value)} onKeyDown={e => e.key==="Enter"&&doSearch()} placeholder="ابحث بالعربية أو الإنجليزية..." style={{ ...T.inp, flex:1 }} />
            <button onClick={doSearch} style={{ ...T.btn("#3B82F6"), width:"auto", padding:"12px 18px", borderRadius:12 }}>🔍</button>
          </div>

          {/* Mode tabs */}
          <div style={{ display:"flex", gap:8, marginBottom:16 }}>
            {["search","explore"].map(m => (
              <button key={m} onClick={() => setDictMode(m)} style={{ flex:1, padding:"8px", borderRadius:10, border:`2px solid ${dictMode===m?"#3B82F6":bg3}`, background:dictMode===m?"#3B82F622":bg2, color:dictMode===m?"#3B82F6":"#64748B", cursor:"pointer", fontSize:13, fontWeight:600 }}>
                {m==="search"?"🔍 بحث عن كلمة":"🗂️ استكشاف مواضيع"}
              </button>
            ))}
          </div>

          {dictMode === "search" && !dictRes && !dictLoad && (
            <div style={{ textAlign:"center", padding:40, color:"#64748B" }}>
              <div style={{ fontSize:48, marginBottom:12 }}>🔍</div>
              <div>ابحث عن أي كلمة وسيشرحها AI بالتفصيل</div>
              <div style={{ fontSize:12, marginTop:8, color:"#475569" }}>الترجمة · النطق · الأمثلة · كلمات مشابهة</div>
            </div>
          )}

          {dictLoad && <Spinner color="#3B82F6" />}

          {dictMode === "result" && dictRes && !dictLoad && (
            <div>
              {!dictRes.found ? (
                <div style={{ textAlign:"center", color:"#EF4444", padding:20 }}>❌ لم يُعثر على نتائج</div>
              ) : (
                <div>
                  {/* Main card */}
                  <div style={{ ...T.card, padding:20, marginBottom:12, border:`2px solid #3B82F644`, background:"linear-gradient(135deg,#1E293B,#0F172A)" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:12 }}>
                      <div style={{ fontSize:48 }}>{dictRes.em || "📖"}</div>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:26, fontWeight:900, color:"#3B82F6" }}>{dictRes.word}</div>
                        <div style={{ fontSize:18, color:"white" }}>{dictRes.ar}</div>
                        {dictRes.pronunciation && <div style={{ fontSize:12, color:"#94A3B8", fontStyle:"italic" }}>/{dictRes.pronunciation}/</div>}
                      </div>
                      <button onClick={() => speak(dictRes.word, curLang?.tts)} style={{ background:"#1CB0F622", border:"none", borderRadius:10, padding:"8px 12px", color:"#1CB0F6", cursor:"pointer", fontSize:18 }}>🔊</button>
                    </div>
                    <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                      {dictRes.level && <Tag color="#8B5CF6">📊 {dictRes.level}</Tag>}
                      {dictRes.category && <Tag color="#10B981">🏷️ {dictRes.category}</Tag>}
                    </div>
                  </div>

                  {/* Examples */}
                  {dictRes.examples?.length > 0 && (
                    <div style={{ ...T.card, padding:16, marginBottom:12 }}>
                      <div style={{ fontWeight:700, marginBottom:10, color:"#94A3B8", fontSize:13 }}>💬 أمثلة</div>
                      {dictRes.examples.map((ex, i) => (
                        <div key={i} style={{ marginBottom:10, borderRight:`2px solid #3B82F6`, paddingRight:12 }}>
                          <div style={{ fontSize:14, color:"white", marginBottom:2 }}>{ex}</div>
                          {dictRes.examples_ar?.[i] && <div style={{ fontSize:12, color:"#64748B" }}>{dictRes.examples_ar[i]}</div>}
                          <button onClick={() => speak(ex, curLang?.tts)} style={{ background:"none", border:"none", color:"#1CB0F6", cursor:"pointer", fontSize:11, marginTop:2 }}>🔊 استمع</button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Synonyms + Antonyms */}
                  {(dictRes.synonyms?.length > 0 || dictRes.antonyms?.length > 0) && (
                    <div style={{ display:"flex", gap:10, marginBottom:12 }}>
                      {dictRes.synonyms?.length > 0 && (
                        <div style={{ flex:1, ...T.card, padding:14 }}>
                          <div style={{ fontSize:12, color:"#10B981", marginBottom:8 }}>✅ مرادفات</div>
                          <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                            {dictRes.synonyms.map((s, i) => <Tag key={i} color="#10B981">{s}</Tag>)}
                          </div>
                        </div>
                      )}
                      {dictRes.antonyms?.length > 0 && (
                        <div style={{ flex:1, ...T.card, padding:14 }}>
                          <div style={{ fontSize:12, color:"#EF4444", marginBottom:8 }}>❌ أضداد</div>
                          <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                            {dictRes.antonyms.map((s, i) => <Tag key={i} color="#EF4444">{s}</Tag>)}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Memory tip */}
                  {dictRes.tip && (
                    <div style={{ ...T.card, padding:14, marginBottom:12, border:"1px solid #F59E0B44", background:"#F59E0B11" }}>
                      <div style={{ fontSize:12, color:"#F59E0B", marginBottom:4 }}>💡 نصيحة للحفظ</div>
                      <div style={{ fontSize:13, color:"white" }}>{dictRes.tip}</div>
                    </div>
                  )}

                  {/* Related words */}
                  {dictRes.related?.length > 0 && (
                    <div style={{ ...T.card, padding:14 }}>
                      <div style={{ fontSize:12, color:"#94A3B8", marginBottom:10 }}>🔗 كلمات ذات صلة</div>
                      <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                        {dictRes.related.map((r, i) => (
                          <div key={i} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 10px", background:bg1, borderRadius:10 }}>
                            <span style={{ fontSize:20 }}>{r.em}</span>
                            <span style={{ color:"#58CC02", fontWeight:600 }}>{r.en}</span>
                            <span style={{ color:"#94A3B8", marginRight:"auto" }}>{r.ar}</span>
                            <button onClick={() => speak(r.en, curLang?.tts)} style={{ background:"none", border:"none", color:"#1CB0F6", cursor:"pointer", fontSize:14 }}>🔊</button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {dictMode === "explore" && (
            <div>
              {!exploreCat ? (
                <div>
                  <div style={{ fontSize:13, color:"#64748B", marginBottom:12 }}>اختر موضوعاً لاستكشاف كلماته:</div>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                    {[["🍎","طعام ومطبخ"],["✈️","سفر وسياحة"],["💼","عمل وأعمال"],["🏥","صحة وطب"],["🎓","تعليم وعلم"],["💻","تقنية وإنترنت"],["🌿","طبيعة وبيئة"],["❤️","مشاعر وعلاقات"],["🎵","موسيقى وفنون"],["⚽","رياضة وترفيه"],["🏛️","تاريخ وثقافة"],["🔬","علوم وبحث"],["🏠","منزل وأسرة"],["🛒","تسوق ومال"],["📰","أخبار وسياسة"],["🌍","دول وجغرافيا"]].map(([em, cat]) => (
                      <button key={cat} onClick={() => doExplore(cat)} style={{ ...T.card, padding:"12px 10px", display:"flex", alignItems:"center", gap:8, cursor:"pointer", border:`1px solid ${bg3}`, textAlign:"right" }}>
                        <span style={{ fontSize:22 }}>{em}</span>
                        <span style={{ fontSize:13, fontWeight:600 }}>{cat}</span>
                      </button>
                    ))}
                  </div>
                  <button onClick={() => { const c = prompt("أدخل موضوعاً:"); if(c) doExplore(c); }} style={{ ...T.btn("#8B5CF6"), marginTop:12, borderRadius:12 }}>✨ موضوع مخصص...</button>
                </div>
              ) : (
                <div>
                  <button onClick={() => { setEC(""); setEW([]); }} style={{ background:bg2, border:`1px solid ${bg3}`, borderRadius:10, padding:"6px 14px", color:"#94A3B8", cursor:"pointer", marginBottom:12, fontSize:13 }}>← العودة</button>
                  <h3 style={{ margin:"0 0 12px" }}>{exploreCat}</h3>
                  {exploreLoad ? <Spinner color="#8B5CF6" /> : (
                    <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
                      {exploreWords.map((word, i) => (
                        <div key={i} style={{ ...T.card, padding:"10px 14px", display:"flex", alignItems:"center", gap:10 }}>
                          <button onClick={() => speak(word.en, curLang?.tts)} style={{ background:"none", border:"none", cursor:"pointer", fontSize:22 }}>{word.em}</button>
                          <div style={{ flex:1 }}>
                            <div style={{ display:"flex", justifyContent:"space-between" }}>
                              <span style={{ color:"#58CC02", fontWeight:700 }}>{word.en}</span>
                              <span style={{ color:"white" }}>{word.ar}</span>
                            </div>
                            <div style={{ fontSize:11, color:"#64748B", marginTop:2 }}>{word.ex}</div>
                          </div>
                          <button onClick={() => speak(word.en, curLang?.tts)} style={{ background:"#1CB0F622", border:"none", borderRadius:8, padding:"4px 8px", color:"#1CB0F6", cursor:"pointer", fontSize:11 }}>🔊</button>
                        </div>
                      ))}
                      {exploreWords.length === 0 && !exploreLoad && <div style={{ color:"#64748B", textAlign:"center", padding:20 }}>لا توجد نتائج</div>}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ),

      // ── CHAT TAB ──
      chat: (
        <div style={{ display:"flex", flexDirection:"column", height:"calc(100vh - 64px)" }}>
          <div style={{ padding:"10px 14px 6px", borderBottom:`1px solid ${bg2}` }}>
            <div style={{ fontWeight:800, fontSize:16 }}>🤖 مدرس AI + 🎙️ محادثة صوتية</div>
            <div style={{ fontSize:11, color:"#64748B" }}>اكتب أو اضغط 🎙️ للتحدث — AI يرد ويتكلم!</div>
          </div>
          <div ref={cRef} style={{ flex:1, overflowY:"auto", padding:"10px 12px", display:"flex", flexDirection:"column", gap:8 }}>
            {msgs.map((m, i) => (
              <div key={i} style={{ display:"flex", justifyContent:m.role==="u"?"flex-end":"flex-start", gap:6 }}>
                {m.role === "a" && <span style={{ fontSize:20, alignSelf:"flex-end" }}>🦜</span>}
                <div style={{ maxWidth:"80%", padding:"10px 14px", borderRadius:14, fontSize:13, lineHeight:1.7, background:m.role==="u"?"linear-gradient(135deg,#58CC02,#3D9901)":bg2, direction:"rtl", textAlign:"right", whiteSpace:"pre-wrap" }}>
                  {m.text}
                  {m.role === "a" && <button onClick={() => speak(m.text.slice(0,200), curLang?.tts)} style={{ display:"block", marginTop:4, background:"none", border:"none", color:"#1CB0F6", cursor:"pointer", fontSize:11 }}>🔊 استمع</button>}
                </div>
              </div>
            ))}
            {cLoad && <div style={{ display:"flex", gap:5, padding:"10px 12px", ...T.card, width:"fit-content" }}>{[0,1,2].map(i => <div key={i} style={{ width:7, height:7, borderRadius:"50%", background:"#58CC02", animation:`bb 1s ${i*0.2}s infinite` }} />)}</div>}
          </div>
          <div style={{ padding:"8px 12px 20px", display:"flex", gap:8, borderTop:`1px solid ${bg2}` }}>
            <button onClick={asr.on ? asr.stop : asr.start} style={{ background:asr.on?"#EF4444":bg2, border:`2px solid ${asr.on?"#EF4444":bg3}`, borderRadius:12, padding:"10px 12px", color:"white", cursor:"pointer", fontSize:18, minWidth:48 }}>{asr.on?"⏹️":"🎙️"}</button>
            <input value={ci} onChange={e => setCi(e.target.value)} onKeyDown={e => e.key==="Enter"&&sendMsg()} placeholder="اكتب أو استخدم المايك..." style={{ flex:1, background:bg2, border:`2px solid ${bg3}`, borderRadius:12, padding:"10px 13px", color:"white", fontSize:14, outline:"none", direction:"rtl" }} />
            <button onClick={() => sendMsg()} disabled={cLoad} style={{ background:cLoad?bg3:"linear-gradient(135deg,#58CC02,#3D9901)", border:"none", borderRadius:12, padding:"10px 14px", color:"white", fontSize:18, cursor:"pointer" }}>↑</button>
          </div>
        </div>
      ),

      // ── PROFILE TAB ──
      profile: (
        <div style={{ padding:"18px 14px 90px" }}>
          <div style={{ textAlign:"center", padding:"14px 0 20px" }}>
            <div style={{ fontSize:52 }}>{user?.avatar || "👤"}</div>
            <div style={{ fontSize:20, fontWeight:800, marginTop:6 }}>{user?.name || "ضيف"}</div>
            <div style={{ color:"#64748B", fontSize:13 }}>{user?.email}</div>
            {user?.provider === "google" && <div style={{ color:"#4CAF50", fontSize:12, marginTop:3 }}>🌐 Google Account</div>}
          </div>
          {[
            { i:"⚡", l:"النقاط الكلية",      v:xp+" XP",           c:"#FFD700" },
            { i:"🔥", l:"سلسلة الأيام",       v:streak+" يوم",      c:"#FF4B4B" },
            { i:"✅", l:"دروس مكتملة",        v:doneL.length,       c:"#58CC02" },
            { i:"🏆", l:"وحدات منتهية",       v:doneU.length+"/"+UNITS_TEMPLATE.length, c:"#FF9600" },
            { i:"📚", l:"كلمات تم تعلمها",   v:learnedW,           c:"#1CB0F6" },
          ].map(s => (
            <div key={s.l} style={{ ...T.card, padding:"13px 16px", marginBottom:8, display:"flex", alignItems:"center", gap:12 }}>
              <span style={{ fontSize:24 }}>{s.i}</span>
              <div style={{ flex:1 }}><div style={{ color:"#64748B", fontSize:12 }}>{s.l}</div><div style={{ fontWeight:800, fontSize:20, color:s.c }}>{s.v}</div></div>
            </div>
          ))}
          {user && <button onClick={logout} style={{ ...T.btn("#EF4444"), marginTop:10, background:"#450A0A", border:`2px solid #EF4444`, color:"#EF4444", borderRadius:14, padding:14 }}>🚪 تسجيل خروج</button>}
        </div>
      ),
    };

    return (
      <div style={T.page}>
        <style>{css}</style>
        {contentMap[tab] || contentMap["learn"]}
        <div style={{ position:"fixed", bottom:0, left:0, right:0, background:bg0, borderTop:`1px solid ${bg2}`, display:"flex", padding:"8px 0 16px", zIndex:50 }}>
          {[{ id:"learn",i:"🏠",l:"التعلم"},{ id:"dictionary",i:"🔍",l:"القاموس"},{ id:"chat",i:"🤖",l:"AI مدرس"},{ id:"profile",i:"👤",l:"ملفي"}].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ flex:1, background:"none", border:"none", color:tab===t.id?"#58CC02":"#475569", cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", gap:2 }}>
              <span style={{ fontSize:20 }}>{t.i}</span>
              <span style={{ fontSize:10, fontWeight:tab===t.id?700:400 }}>{t.l}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ── LESSON SCREEN ──
  if (screen === "lesson") {
    const color = unit?.color || "#58CC02";

    if (phase === "loading") return (
      <div style={{ ...T.page, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:16 }}>
        <style>{css}</style>
        <div style={{ fontSize:56 }}>🤖</div>
        <div style={{ fontSize:18, fontWeight:700 }}>AI يُعدّ الامتحان...</div>
        <div style={{ color:"#64748B", fontSize:13 }}>جاري توليد {unit?.lessons.length * 8} سؤال شامل</div>
        <Spinner color={color} />
      </div>
    );

    if (phase === "study") {
      if (wordsLoading || words.length === 0) return (
        <div style={{ ...T.page, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:16 }}>
          <style>{css}</style>
          <div style={{ fontSize:56 }}>📚</div>
          <div style={{ fontSize:18, fontWeight:700 }}>AI يولّد الكلمات...</div>
          <div style={{ color:"#64748B", fontSize:13 }}>{lesson?.topic}</div>
          <Spinner color={color} />
        </div>
      );

      const word = words[wi];
      return (
        <div style={{ ...T.page, display:"flex", flexDirection:"column" }}>
          <style>{css}</style>
          <div style={{ padding:"14px 14px 0" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:12 }}>
              <button onClick={() => setScreen("units")} style={{ background:"none", border:"none", color:"#64748B", fontSize:22, cursor:"pointer" }}>✕</button>
              <div style={{ flex:1 }}><PBar pct={(wi / words.length) * 100} color={color} /></div>
              <span style={{ fontSize:12, color:"#64748B" }}>{wi+1}/{words.length}</span>
            </div>
            <div style={{ textAlign:"center", marginBottom:6 }}>
              <Tag color={color}>{unit?.title} — {lesson?.title}</Tag>
            </div>
          </div>
          <div style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"0 18px 24px" }}>
            <div style={{ ...T.card, padding:"36px 28px", textAlign:"center", width:"100%", maxWidth:400, border:`2px solid ${color}33` }}>
              <div style={{ fontSize:64, marginBottom:10 }}>{word.em}</div>
              <div style={{ fontSize:38, fontWeight:900, color, marginBottom:6 }}>{word.en}</div>
              <div style={{ fontSize:22, color:"#CBD5E1", marginBottom:4 }}>{word.ar}</div>
              {word.cat && <div style={{ marginBottom:12 }}><Tag color="#8B5CF6">🏷️ {word.cat}</Tag></div>}
              <button onClick={() => speak(word.en, curLang?.tts)} style={{ background:"#1CB0F622", border:"none", borderRadius:10, padding:"7px 16px", color:"#1CB0F6", cursor:"pointer", fontSize:13, marginBottom:12 }}>🔊 استمع للنطق</button>
              <div style={{ background:bg1, borderRadius:10, padding:"10px 14px", fontSize:13, color:"#94A3B8", lineHeight:1.6 }}>💬 {word.ex}</div>
            </div>
            <div style={{ display:"flex", gap:10, marginTop:20, width:"100%", maxWidth:400 }}>
              {wi > 0 && <button onClick={() => setWi(i => i-1)} style={{ flex:1, background:bg2, border:`2px solid ${bg3}`, borderRadius:12, padding:13, color:"#94A3B8", cursor:"pointer" }}>← السابق</button>}
              <button onClick={() => wi+1 < words.length ? setWi(i=>i+1) : startQuiz()} style={{ flex:2, ...T.btn(color), borderRadius:12 }}>
                {wi+1 < words.length ? "التالي →" : "🎯 ابدأ التمارين"}
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (phase === "quiz" && exs.length > 0) {
      const q = exs[ei];
      const typeLabel = { mcq_ar_en:"ترجم للإنجليزية", mcq_en_ar:"ترجم للعربية", fill_blank:"أكمل الجملة", emoji_guess:"ما الكلمة؟", true_false:"صح أم خطأ؟", sort_letters:"رتّب الحروف" }[q.type] || "سؤال";
      return (
        <div style={{ ...T.page, display:"flex", flexDirection:"column" }}>
          <style>{css}</style>
          <div style={{ padding:"14px 14px 0" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:8 }}>
              <button onClick={() => setScreen("units")} style={{ background:"none", border:"none", color:"#64748B", fontSize:22, cursor:"pointer" }}>✕</button>
              <div style={{ flex:1 }}><PBar pct={(ei / exs.length) * 100} color={color} /></div>
              <div style={{ display:"flex", gap:1 }}>{Array.from({length:5}).map((_,i)=><span key={i} style={{fontSize:16}}>{i<lives?"❤️":"🖤"}</span>)}</div>
            </div>
            {isExam && <div style={{ background:"#FF960018", border:"1px solid #FF9600", borderRadius:10, padding:"5px 12px", marginBottom:8, fontSize:12, color:"#FF9600", textAlign:"center" }}>🏆 امتحان الوحدة {unit?.id} — سؤال {ei+1}/{exs.length}</div>}
          </div>
          <div style={{ flex:1, padding:"10px 14px", display:"flex", flexDirection:"column", overflowY:"auto" }}>
            <div style={{ display:"flex", gap:8, marginBottom:8 }}>
              <Tag color={color}>{typeLabel}</Tag>
              {q.word?.cat && <Tag color="#8B5CF6">{q.word.cat}</Tag>}
            </div>
            <div style={{ ...T.card, padding:"20px 16px", textAlign:"center", marginBottom:16, border:`2px solid ${bg3}` }}>
              {q.type !== "fill_blank" && <div style={{ fontSize:40, marginBottom:6 }}>{q.word?.em}</div>}
              <div style={{ fontSize:q.type==="fill_blank"?14:22, fontWeight:q.type==="fill_blank"?400:900, color, lineHeight:1.5 }}>{q.q}</div>
              {q.hint && <div style={{ fontSize:12, color:"#64748B", marginTop:4 }}>تلميح: {q.hint}</div>}
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:9, marginBottom:12 }}>
              {q.choices.map((c, ci) => {
                let bg=bg2, border=bg3, col="white";
                if (ans !== null) { if(c===q.answer){bg="#14532D";border="#58CC02";col="#58CC02";}else if(c===ans){bg="#450A0A";border="#EF4444";col="#EF4444";} }
                return <button key={ci} onClick={() => handleAns(c)} style={{ background:bg, border:`2px solid ${border}`, borderRadius:12, padding:"13px 10px", color:col, fontSize:14, fontWeight:600, cursor:ans?"default":"pointer", minHeight:50, transition:"all 0.15s" }}>{c}</button>;
              })}
            </div>
            {fb && (
              <div style={{ ...T.card, padding:"12px 16px", textAlign:"center", marginBottom:12, border:`2px solid ${fb.ok?"#58CC02":"#EF4444"}`, background:fb.ok?"#14532D":"#450A0A" }}>
                <div style={{ fontSize:20, marginBottom:3 }}>{fb.ok?"✅":"❌"}</div>
                <div style={{ color:fb.ok?"#58CC02":"#EF4444", fontWeight:700 }}>{fb.msg}</div>
                {fb.ex && <div style={{ color:"#94A3B8", fontSize:12, marginTop:3 }}>💬 {fb.ex}</div>}
              </div>
            )}
            {ans !== null && <button onClick={nextEx} style={{ ...T.btn(color), borderRadius:12, padding:15, marginTop:"auto" }}>{ei+1>=exs.length||lives<=0?"🏁 إنهاء":"التالي →"}</button>}
          </div>
        </div>
      );
    }
  }

  // ── RESULT ──
  if (screen === "result") {
    const earned = score * 10 + (lives > 0 ? 30 : 0) + (isExam ? 100 : 0);
    const perfect = exs.length > 0 && score === exs.length;
    const color = unit?.color || "#58CC02";
    return (
      <div style={{ ...T.page, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:24 }}>
        <style>{css}</style>
        <div style={{ fontSize:72, marginBottom:10 }}>{perfect?"🏆":lives>0?"🎉":"😔"}</div>
        <h2 style={{ fontSize:28, fontWeight:900, margin:0, color:perfect?"#FFD700":lives>0?"#58CC02":"#EF4444" }}>{perfect?"مثالي!":lives>0?"أحسنت!":"حاول مجدداً!"}</h2>
        {isExam && lives > 0 && <div style={{ color:"#FF9600", fontWeight:700, marginTop:6 }}>🏆 وحدة {unit?.id} مكتملة! فُتحت الوحدة التالية!</div>}
        <div style={{ display:"flex", gap:28, margin:"24px 0 32px" }}>
          {[{ i:"⭐",l:"الإجابات",v:`${score}/${exs.length}`},{ i:"⚡",l:"XP",v:`+${earned}`},{ i:"❤️",l:"حياة",v:lives}].map(s=>(
            <div key={s.l} style={{ textAlign:"center" }}><div style={{fontSize:26}}>{s.i}</div><div style={{fontSize:22,fontWeight:800,color:"#58CC02"}}>{s.v}</div><div style={{fontSize:11,color:"#64748B"}}>{s.l}</div></div>
          ))}
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:10, width:"100%", maxWidth:340 }}>
          <button onClick={() => { setScreen("units"); setTab("learn"); }} style={{ ...T.btn("#58CC02"), padding:16, fontSize:15, borderRadius:14 }}>🏠 العودة للوحدات</button>
          {!isExam && lesson && <button onClick={() => goLesson(unit, lesson)} style={{ background:"transparent", border:`2px solid ${bg3}`, borderRadius:12, padding:13, color:"#CBD5E1", cursor:"pointer", fontSize:14, width:"100%" }}>🔄 إعادة الدرس</button>}
        </div>
      </div>
    );
  }

  return null;
}

const css = `
  @keyframes bb{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
  ::-webkit-scrollbar{width:3px}
  ::-webkit-scrollbar-thumb{background:#334155;border-radius:2px}
  button:hover{opacity:0.9}
`;
