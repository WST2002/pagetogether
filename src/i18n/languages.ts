export const LANG_CODES = [
  "en", "hi", "bho", "bn", "ta", "as", "brx", "doi", "gu", "kn", "ks", "kok",
  "mai", "ml", "mni", "mr", "ne", "or", "pa", "sa", "sat", "sd", "te", "ur",
] as const;

export type LangCode = (typeof LANG_CODES)[number];

export interface Language {
  code: LangCode;
  english: string;
  native: string;
  dir: "ltr" | "rtl";
  bcp47: string;
}

const FIRST: Language[] = [
  { code: "en", english: "English", native: "English", dir: "ltr", bcp47: "en-IN" },
  { code: "hi", english: "Hindi", native: "हिन्दी", dir: "ltr", bcp47: "hi-IN" },
  { code: "bho", english: "Bhojpuri", native: "भोजपुरी", dir: "ltr", bcp47: "bho-IN" },
  { code: "bn", english: "Bengali", native: "বাংলা", dir: "ltr", bcp47: "bn-IN" },
  { code: "ta", english: "Tamil", native: "தமிழ்", dir: "ltr", bcp47: "ta-IN" },
];

const REST: Language[] = [
  { code: "as", english: "Assamese", native: "অসমীয়া", dir: "ltr", bcp47: "as-IN" },
  { code: "brx", english: "Bodo", native: "बड़ो", dir: "ltr", bcp47: "brx-IN" },
  { code: "doi", english: "Dogri", native: "डोगरी", dir: "ltr", bcp47: "doi-IN" },
  { code: "gu", english: "Gujarati", native: "ગુજરાતી", dir: "ltr", bcp47: "gu-IN" },
  { code: "kn", english: "Kannada", native: "ಕನ್ನಡ", dir: "ltr", bcp47: "kn-IN" },
  { code: "ks", english: "Kashmiri", native: "کٲشُر", dir: "rtl", bcp47: "ks-IN" },
  { code: "kok", english: "Konkani", native: "कोंकणी", dir: "ltr", bcp47: "kok-IN" },
  { code: "mai", english: "Maithili", native: "मैथिली", dir: "ltr", bcp47: "mai-IN" },
  { code: "ml", english: "Malayalam", native: "മലയാളം", dir: "ltr", bcp47: "ml-IN" },
  { code: "mni", english: "Manipuri", native: "ꯃꯤꯇꯩꯂꯣꯟ", dir: "ltr", bcp47: "mni-IN" },
  { code: "mr", english: "Marathi", native: "मराठी", dir: "ltr", bcp47: "mr-IN" },
  { code: "ne", english: "Nepali", native: "नेपाली", dir: "ltr", bcp47: "ne-IN" },
  { code: "or", english: "Odia", native: "ଓଡ଼ିଆ", dir: "ltr", bcp47: "or-IN" },
  { code: "pa", english: "Punjabi", native: "ਪੰਜਾਬੀ", dir: "ltr", bcp47: "pa-IN" },
  { code: "sa", english: "Sanskrit", native: "संस्कृतम्", dir: "ltr", bcp47: "sa-IN" },
  { code: "sat", english: "Santali", native: "ᱥᱟᱱᱛᱟᱲᱤ", dir: "ltr", bcp47: "sat-IN" },
  { code: "sd", english: "Sindhi", native: "سنڌي", dir: "rtl", bcp47: "sd-IN" },
  { code: "te", english: "Telugu", native: "తెలుగు", dir: "ltr", bcp47: "te-IN" },
  { code: "ur", english: "Urdu", native: "اردو", dir: "rtl", bcp47: "ur-IN" },
];

export const LANGUAGES: Language[] = [...FIRST, ...REST];

export function isLangCode(value: string): value is LangCode {
  return (LANG_CODES as readonly string[]).includes(value);
}

export function languageByCode(code: string): Language {
  return LANGUAGES.find((language) => language.code === code) ?? LANGUAGES[0];
}
