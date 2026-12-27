export type ModeId = "everyday" | "story" | "study" | "dev";

export interface ModeDef {
  id: ModeId;
  title: string;
  blurb: string;
  placeholder: string;
  exampleIds: string[];
}

export const MODES: ModeDef[] = [
  {
    id: "everyday",
    title: "Everyday",
    blurb: "Bills, WhatsApp forwards, notices, medicine strips.",
    placeholder: "Paste a WhatsApp forward, a bill, a medicine strip…",
    exampleIds: ["everyday-whatsapp", "everyday-bill-hi", "everyday-medicine", "everyday-notice"],
  },
  {
    id: "story",
    title: "Story time",
    blurb: "Bedtime stories and tales for kids.",
    placeholder: "Paste a story, or try one below…",
    exampleIds: ["story-moon", "story-hindi"],
  },
  {
    id: "study",
    title: "Students",
    blurb: "Notes, textbook paragraphs, study material.",
    placeholder: "Paste your notes or a textbook paragraph…",
    exampleIds: ["study-notes", "study-hindi"],
  },
  {
    id: "dev",
    title: "Developers & script writers",
    blurb: "Scripts, SSML, markdown — see what breaks and clean it.",
    placeholder: "Paste a script with markdown, SSML or rupee amounts…",
    exampleIds: ["dev-script"],
  },
];

export interface LanguageDef {
  code: string;
  label: string;
  native: string;
}

export const LANGUAGES: LanguageDef[] = [
  { code: "en-IN", label: "English", native: "English" },
  { code: "hi-IN", label: "Hindi", native: "हिंदी" },
  { code: "bn-IN", label: "Bengali", native: "বাংলা" },
  { code: "ta-IN", label: "Tamil", native: "தமிழ்" },
  { code: "te-IN", label: "Telugu", native: "తెలుగు" },
  { code: "gu-IN", label: "Gujarati", native: "ગુજરાતી" },
  { code: "kn-IN", label: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml-IN", label: "Malayalam", native: "മലയാളം" },
  { code: "mr-IN", label: "Marathi", native: "मराठी" },
  { code: "pa-IN", label: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "od-IN", label: "Odia", native: "ଓଡ଼ିଆ" },
];

export function modeById(id: string | null | undefined): ModeDef | null {
  return MODES.find((m) => m.id === id) ?? null;
}

/** Best default language from the browser, falling back to English. */
export function detectLanguage(): string {
  const nav = typeof navigator !== "undefined" ? (navigator.language || "en-IN").toLowerCase() : "en-in";
  const map: Record<string, string> = {
    hi: "hi-IN", bn: "bn-IN", ta: "ta-IN", te: "te-IN", gu: "gu-IN", kn: "kn-IN", ml: "ml-IN", mr: "mr-IN", pa: "pa-IN", or: "od-IN", od: "od-IN",
  };
  const prefix = nav.split("-")[0];
  return map[prefix] ?? "en-IN";
}
