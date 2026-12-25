import type { Case, Dimension } from "./types";
import { TAGS } from "./text";

export const SUITE_VERSION = "1.0.0";

const DIMENSIONS: Dimension[] = [
  "tag-adherence",
  "tag-mechanics",
  "languages",
  "limits",
  "voices",
  "settings",
  "mutations",
];

function exactLength(n: number): string {
  const base = "The last train leaves the station at midnight and the platform is quiet. ";
  let s = base.repeat(Math.ceil(n / base.length)).slice(0, n - 1);
  s = s.endsWith(" ") ? s.slice(0, -1) + "." : s + ".";
  return s;
}

const tagAdherence: Case[] = [
  { id: "tag-happy", dimension: "tag-adherence", title: "Happy", text: "<happy>You came back! I knew you would.", language_code: "en-IN", speaker: "aparna_en_companion", tags: ["<happy>"] },
  { id: "tag-sad", dimension: "tag-adherence", title: "Sad", text: "<sad>I kept your letter. I read it every night.", language_code: "en-IN", speaker: "chandrika_en_stories", tags: ["<sad>"] },
  { id: "tag-angry", dimension: "tag-adherence", title: "Angry", text: "<angry>You promised me you would call. Three days, and nothing!", language_code: "en-IN", speaker: "varun_en_ads", tags: ["<angry>"] },
  { id: "tag-fear", dimension: "tag-adherence", title: "Fear", text: "<fear>Who's there? I locked that door... I know I did!", language_code: "en-IN", speaker: "rustom_en_suspense", tags: ["<fear>"] },
  { id: "tag-confused", dimension: "tag-adherence", title: "Confused", text: "<confused>Wait... I thought the train left at nine. Why is the platform empty?", language_code: "en-IN", speaker: "aparna_en_companion", tags: ["<confused>"] },
  { id: "tag-lust", dimension: "tag-adherence", title: "Lust", text: "<lust>Stay a little longer. The night is still young.", language_code: "en-IN", speaker: "neha_en_latenight", tags: ["<lust>"] },
  { id: "tag-whisper", dimension: "tag-adherence", title: "Whisper", text: "<whisper>Don't make a sound. They're right outside.", language_code: "en-IN", speaker: "neha_en_latenight", tags: ["<whisper>"] },
  { id: "tag-shout", dimension: "tag-adherence", title: "Shout", text: "<shout>Get off the tracks! Now!", language_code: "en-IN", speaker: "varun_en_ads", tags: ["<shout>"] },
  { id: "tag-laugh", dimension: "tag-adherence", title: "Laugh", text: "[LAUGH] That was the funniest thing I've heard all week.", language_code: "en-IN", speaker: "aparna_en_companion", tags: ["[LAUGH]"] },
  { id: "tag-cry", dimension: "tag-adherence", title: "Cry", text: "[CRY] I can't believe it's really over.", language_code: "en-IN", speaker: "chandrika_en_stories", tags: ["[CRY]"] },
  { id: "tag-sigh", dimension: "tag-adherence", title: "Sigh", text: "[SIGH] Fine. I'll do it tomorrow.", language_code: "en-IN", speaker: "dev_en_conversational", tags: ["[SIGH]"] },
  { id: "tag-cough", dimension: "tag-adherence", title: "Cough", text: "[COUGH] Sorry... the smoke is getting worse.", language_code: "en-IN", speaker: "dev_en_conversational", tags: ["[COUGH]"] },
];

const tagMechanics: Case[] = [
  { id: "tag-fade", dimension: "tag-mechanics", title: "Emotion fade across sentences", text: "<sad>I still remember that winter. The house was so quiet. Nobody came to the door.", language_code: "en-IN", speaker: "chandrika_en_stories", tags: ["<sad>"], notes: "Does the emotion fade over the following sentences?" },
  { id: "tag-close", dimension: "tag-mechanics", title: "Closing tag returns to normal", text: "<sad>Goodbye, old friend.</sad> And then the lights came back on.", language_code: "en-IN", speaker: "chandrika_en_stories", tags: ["<sad>"] },
  { id: "tag-two-emotions", dimension: "tag-mechanics", title: "Two emotions in one request", text: "<fear>Who's there? <happy>Oh, it's you! Come in.", language_code: "en-IN", speaker: "aparna_en_companion", tags: ["<fear>", "<happy>"] },
  { id: "tag-invalid-yawn", dimension: "tag-mechanics", title: "Invalid sound tag [YAWN]", text: "[YAWN] I should really get some sleep.", language_code: "en-IN", speaker: "dev_en_conversational", notes: "Invalid tag may be read aloud." },
  { id: "tag-closed-sound", dimension: "tag-mechanics", title: "Closed sound tag [/LAUGH]", text: "[/LAUGH] That was close.", language_code: "en-IN", speaker: "aparna_en_companion", notes: "Sound tags are never closed." },
  { id: "tag-ssml", dimension: "tag-mechanics", title: "SSML break tag", text: '<break time="1s"/>Wait for it.', language_code: "en-IN", speaker: "aparna_en_companion", notes: "SSML is not supported and may be read aloud." },
  { id: "tag-markdown", dimension: "tag-mechanics", title: "Markdown markup", text: "**Listen** to me. _Please_.", language_code: "en-IN", speaker: "aparna_en_companion" },
  { id: "tag-tags-only", dimension: "tag-mechanics", title: "Tags only, no words", text: "<happy><sad>", language_code: "en-IN", speaker: "aparna_en_companion", expect: { status: 400 }, tags: ["<happy>", "<sad>"] },
  { id: "tag-devanagari-tag", dimension: "tag-mechanics", title: "Tag written in Devanagari", text: "<खुश>आप आ गए!", language_code: "hi-IN", speaker: "roopa_hi_companion", notes: "Tags must be written in English." },
  { id: "tag-uppercase", dimension: "tag-mechanics", title: "Uppercase tag", text: "<HAPPY>You came back!", language_code: "en-IN", speaker: "aparna_en_companion" },
];

const languages: Case[] = [
  { id: "lang-hi-native", dimension: "languages", title: "Hindi native script", text: "नमस्ते! आज मौसम बहुत अच्छा है।", language_code: "hi-IN", speaker: "roopa_hi_companion" },
  { id: "lang-hi-romanised", dimension: "languages", title: "Hindi romanised", text: "Namaste! Aaj mausam bahut accha hai.", language_code: "hi-IN", speaker: "roopa_hi_companion", skipWer: true, notes: "Romanised Hindi instead of native script; STT returns Devanagari so WER is skipped." },
  { id: "lang-hinglish", dimension: "languages", title: "Hinglish code-mix", text: "आपका order confirm हो गया है। कल तक delivery हो जाएगी।", language_code: "hi-IN", speaker: "aparna_hi_customer", skipWer: true, notes: "English loanwords are transcribed in Devanagari; WER is skipped." },
  { id: "lang-bn", dimension: "languages", title: "Bengali", text: "আপনি কেমন আছেন? আজ অনেক ভালো লাগছে।", language_code: "bn-IN", speaker: "bimal_bn_suspense" },
  { id: "lang-ta", dimension: "languages", title: "Tamil", text: "வணக்கம்! இன்று உங்களைப் பார்த்ததில் மிகவும் மகிழ்ச்சி.", language_code: "ta-IN", speaker: "gokul_ta_narration" },
  { id: "lang-te", dimension: "languages", title: "Telugu", text: "నమస్కారం! ఈ రోజు మీరు ఎలా ఉన్నారు?", language_code: "te-IN", speaker: "kavitha_te_narration", skipWer: true, notes: "Indic word segmentation differs between TTS text and STT transcript; WER is skipped." },
  { id: "lang-gu", dimension: "languages", title: "Gujarati", text: "નમસ્તે! આજે તમે કેમ છો?", language_code: "gu-IN", speaker: "roopa_hi_companion" },
  { id: "lang-kn", dimension: "languages", title: "Kannada", text: "ನಮಸ್ಕಾರ! ಇಂದು ನಿಮ್ಮನ್ನು ನೋಡಿದ್ದಕ್ಕೆ ಸಂತೋಷ.", language_code: "kn-IN", speaker: "suchitra_kn_narration" },
  { id: "lang-mr", dimension: "languages", title: "Marathi", text: "नमस्कार! आज तुम्ही कसे आहात?", language_code: "mr-IN", speaker: "mrunal_mr_narration" },
  { id: "lang-pa", dimension: "languages", title: "Punjabi", text: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਅੱਜ ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?", language_code: "pa-IN", speaker: "harpreet_pa_narration", skipWer: true, notes: "Spelling variants (ਸਤ vs ਸਤਿ) make WER noisy; skipped." },
  { id: "lang-od", dimension: "languages", title: "Odia with a Pro voice", text: "ନମସ୍କାର! ଆପଣ କେମିତି ଅଛନ୍ତି?", language_code: "od-IN", speaker: "roopa_hi_companion", notes: "Odia uses od-IN with any Pro voice." },
  { id: "lang-en-place", dimension: "languages", title: "English with Devanagari place name", text: "Your ticket to वाराणसी is confirmed.", language_code: "en-IN", speaker: "aparna_en_companion", skipWer: true, notes: "Place name may be transcribed in Latin script; WER is skipped." },
];

const limits: Case[] = [
  { id: "limits-499", dimension: "limits", title: "499 characters", text: exactLength(499), language_code: "en-IN", speaker: "aparna_en_companion" },
  { id: "limits-500", dimension: "limits", title: "500 characters", text: exactLength(500), language_code: "en-IN", speaker: "aparna_en_companion" },
  { id: "limits-501", dimension: "limits", title: "501 characters", text: exactLength(501), language_code: "en-IN", speaker: "aparna_en_companion", expect: { status: 400 } },
  { id: "limits-empty", dimension: "limits", title: "Empty text", text: "", language_code: "en-IN", speaker: "aparna_en_companion", expect: { status: 400 } },
  { id: "limits-whitespace", dimension: "limits", title: "Whitespace only", text: "   ", language_code: "en-IN", speaker: "aparna_en_companion", expect: { status: 400 } },
  { id: "limits-single-word", dimension: "limits", title: "Single word", text: "Hello.", language_code: "en-IN", speaker: "aparna_en_companion" },
  { id: "limits-punctuation", dimension: "limits", title: "Punctuation only", text: "...", language_code: "en-IN", speaker: "aparna_en_companion" },
  { id: "limits-date-slash", dimension: "limits", title: "Slash date", text: "Your appointment is on 3/11 at 4 pm.", language_code: "en-IN", speaker: "aparna_en_companion", skipWer: true, notes: "TTS normalises the date to words; WER against digits is skipped." },
  { id: "limits-currency", dimension: "limits", title: "Currency amount", text: "The total is ₹1,00,000, payable today.", language_code: "en-IN", speaker: "aparna_en_companion", skipWer: true, notes: "TTS normalises the amount to words; WER is skipped." },
  { id: "limits-url", dimension: "limits", title: "URL in text", text: "Visit https://sarvam.ai for details.", language_code: "en-IN", speaker: "aparna_en_companion", skipWer: true, notes: "URL is read as words; WER is skipped." },
  { id: "limits-emoji", dimension: "limits", title: "Emoji", text: "I love this! 🎉🚀✨", language_code: "en-IN", speaker: "aparna_en_companion", skipWer: true, notes: "Emoji are not spoken; WER is skipped." },
  { id: "limits-caps", dimension: "limits", title: "ALL CAPS", text: "THIS IS VERY IMPORTANT. PLEASE LISTEN CAREFULLY.", language_code: "en-IN", speaker: "aparna_en_companion" },
  { id: "limits-repeat", dimension: "limits", title: "Repeated characters", text: "Aaaaaaaaah! Nooooo!", language_code: "en-IN", speaker: "aparna_en_companion", skipWer: true, notes: "Repeated characters are normalised; WER is skipped." },
  { id: "limits-newlines", dimension: "limits", title: "Line breaks", text: "First line.\nSecond line.\nThird line.", language_code: "en-IN", speaker: "aparna_en_companion" },
];

const voices: Case[] = [
  { id: "voices-whisper-soft", dimension: "voices", title: "Whisper on a soft voice", text: "<whisper>Don't make a sound. They're right outside.", language_code: "en-IN", speaker: "neha_en_latenight", tags: ["<whisper>"] },
  { id: "voices-whisper-news", dimension: "voices", title: "Whisper on a news voice", text: "<whisper>कोई आहट नहीं। दरवाज़ा बंद करो।", language_code: "hi-IN", speaker: "ashok_hi_news", tags: ["<whisper>"] },
  { id: "voices-omitted-speaker", dimension: "voices", title: "Speaker omitted on Hindi text", text: "नमस्ते! आप कैसे हैं?", language_code: "hi-IN", notes: "Default speaker is an English voice whatever the language." },
  { id: "voices-flash-only", dimension: "voices", title: "Flash-only Odia voice", text: "ନମସ୍କାର! ଆପଣ କେମିତି ଅଛନ୍ତି?", language_code: "od-IN", speaker: "barsha_or_stories", expect: { status: 400 }, notes: "December 2026 voices are Flash-only." },
  { id: "voices-mismatch", dimension: "voices", title: "Tamil voice with Hindi text", text: "नमस्ते! आप कैसे हैं?", language_code: "hi-IN", speaker: "gokul_ta_narration" },
  { id: "voices-kids-angry", dimension: "voices", title: "Kids voice with anger", text: "<angry>You ate my chocolate! I know it was you!", language_code: "en-IN", speaker: "nupur_en_kids", tags: ["<angry>"] },
  { id: "voices-suspense-laugh", dimension: "voices", title: "Suspense voice laughing", text: "[LAUGH] That was the scariest ghost I've ever seen.", language_code: "en-IN", speaker: "rustom_en_suspense", tags: ["[LAUGH]"] },
  { id: "voices-uppercase-speaker", dimension: "voices", title: "Uppercase speaker id", text: "Hello there.", language_code: "en-IN", speaker: "APARNA_EN_COMPANION", expect: { status: 400 }, notes: "Speaker names are case-sensitive lowercase." },
];

const settings: Case[] = [
  { id: "settings-pace-slow", dimension: "settings", title: "Pace 0.5", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { pace: 0.5 } },
  { id: "settings-pace-fast", dimension: "settings", title: "Pace 2.0", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { pace: 2.0 } },
  { id: "settings-pitch-low", dimension: "settings", title: "Pitch -0.5", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { pitch: -0.5 } },
  { id: "settings-pitch-high", dimension: "settings", title: "Pitch +0.5", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { pitch: 0.5 } },
  { id: "settings-loudness-low", dimension: "settings", title: "Loudness 0.1", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { loudness: 0.1 } },
  { id: "settings-loudness-high", dimension: "settings", title: "Loudness 2.5", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { loudness: 2.5 } },
  { id: "settings-rate-8000", dimension: "settings", title: "Sample rate 8000", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { speech_sample_rate: 8000 } },
  { id: "settings-rate-48000", dimension: "settings", title: "Sample rate 48000", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { speech_sample_rate: 48000 } },
  { id: "settings-codec-mp3", dimension: "settings", title: "MP3 codec", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { output_audio_codec: "mp3" } },
  { id: "settings-opus-default", dimension: "settings", title: "Opus at default sample rate", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { output_audio_codec: "opus" }, expect: { status: 400 }, notes: "Opus needs a non-default sample rate." },
  { id: "settings-opus-24000", dimension: "settings", title: "Opus at 24000 Hz", text: "The train pulled into the station.", language_code: "en-IN", speaker: "aparna_en_companion", settings: { output_audio_codec: "opus", speech_sample_rate: 24000 } },
];

export const SUITE: Case[] = [
  ...tagAdherence,
  ...tagMechanics,
  ...languages,
  ...limits,
  ...voices,
  ...settings,
];

/** Returns a list of problems; empty means the suite is valid. */
export function validateSuite(suite: Case[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const c of suite) {
    if (ids.has(c.id)) problems.push(`duplicate id: ${c.id}`);
    ids.add(c.id);
    if (!DIMENSIONS.includes(c.dimension)) problems.push(`${c.id}: unknown dimension ${c.dimension}`);
    if (c.text.length > 500 && c.expect?.status !== 400) problems.push(`${c.id}: text is ${c.text.length} chars (>500)`);
    for (const tag of c.tags ?? []) {
      if (!(TAGS as readonly string[]).includes(tag)) problems.push(`${c.id}: unknown tag ${tag}`);
    }
    if (c.dimension === "tag-adherence" && (!c.tags || c.tags.length !== 1)) {
      problems.push(`${c.id}: tag-adherence case needs exactly one tag`);
    }
  }
  return problems;
}
