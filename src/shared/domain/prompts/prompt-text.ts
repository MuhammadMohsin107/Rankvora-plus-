/**
 * Prompt wording rules, shared by the backend and (later) the screens. Pure: no I/O.
 *
 * Text is stored exactly as submitted. Matching uses derived keys, so Urdu, Arabic and accented text
 * are never changed or split. Bump NORMALIZER_VERSION when a key rule changes, then rebuild stored keys.
 */

export const MIN_PROMPT_LENGTH = 8;
export const MAX_PROMPT_LENGTH = 300;
/** Word-overlap score at or above which a prompt is flagged as a near-duplicate. */
export const NEAR_DUPLICATE_THRESHOLD = 0.8;
export const NORMALIZER_VERSION = 1;

const ENGLISH_STOP_WORDS = new Set(["a", "an", "the", "are", "is", "what", "which", "would", "you", "me", "i", "do", "does", "should", "please", "of", "to"]);

/** Zero-width non-joiner and joiner: part of correct Persian and Urdu spelling. */
const JOINERS = /[\u200C\u200D]/g;
/** Arabic vowel marks (harakat), superscript alef and tatweel. Composed letters such as U+0622 (alef with madda) stay. */
const ARABIC_MARKS = /[\u064B-\u065F\u0670\u0640]/g;

/** Arabic forms that Urdu keyboards type differently. To be confirmed with a native reader. */
const SAME_LETTER: Record<string, string> = {
  "\u064A": "\u06CC", // Arabic yeh -> Farsi/Urdu yeh
  "\u0649": "\u06CC", // alef maksura -> Farsi/Urdu yeh
  "\u0643": "\u06A9", // Arabic kaf -> keheh
  "\u0647": "\u06C1", // Arabic heh -> Urdu heh goal (do-chashmi heh, U+06BE, stays different)
};
const VARIANT_LETTERS = /[\u064A\u0649\u0643\u0647]/g;
/** Arabic-Indic (U+0660..) and extended, Urdu and Persian (U+06F0..) digits. */
const EASTERN_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * Blocks a duplicate: NFC (never NFKD), lower case, punctuation (including the Arabic and Urdu marks) and symbols become
 * spaces. Letters, combining marks, digits and joiners stay.
 */
export function strictKey(text: string): string {
  return collapse(
    text
      .normalize("NFC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s\u200C\u200D]/gu, " "),
  );
}

/** Only warns: the strict key, then compatibility forms, no Arabic vowel marks, unified letters and digits. */
export function looseKey(text: string): string {
  return collapse(
    strictKey(text)
      .normalize("NFKC")
      .replace(ARABIC_MARKS, "")
      .replace(VARIANT_LETTERS, (letter) => SAME_LETTER[letter])
      .replace(EASTERN_DIGITS, (digit) => {
        const code = digit.charCodeAt(0);
        return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
      })
      .replace(JOINERS, ""),
  );
}

export function searchKey(text: string, topic: string | null): string {
  return looseKey(topic ? `${text} ${topic}` : text);
}

export function matchKeys(text: string, topic: string | null) {
  return {
    matchKeyStrict: strictKey(text),
    matchKeyLoose: looseKey(text),
    searchKey: searchKey(text, topic),
    normalizerVersion: NORMALIZER_VERSION,
  };
}

/** Meaningful words of the loose key. The stop-word list is English only. */
export function wordSet(text: string, language = "en"): Set<string> {
  const english = language.toLowerCase().startsWith("en");
  return new Set(
    looseKey(text)
      .split(" ")
      .filter((word) => word && !(english && ENGLISH_STOP_WORDS.has(word))),
  );
}

/** Jaccard overlap of two word sets, 0–1. */
export function overlap(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / (left.size + right.size - shared);
}

export function similarity(a: string, b: string, language = "en"): number {
  return overlap(wordSet(a, language), wordSet(b, language));
}

/** Arabic words often carry a prefix written onto them: "and", "the", "with", "for" and their combinations. */
const ARABIC_PREFIXES = ["", "\u0648", "\u0627\u0644", "\u0628", "\u0644", "\u0648\u0627\u0644", "\u0628\u0627\u0644", "\u0644\u0644"];
const ARABIC_SCRIPT = /\p{Script=Arabic}/u;

/**
 * True when the wording names any of the names as whole words ("Tetra" does not match "tetralogy").
 * Arabic-script names also match with an attached prefix.
 */
export function mentionsAnyName(text: string, names: readonly string[]): boolean {
  const haystack = ` ${looseKey(text)} `;
  return names.some((name) => {
    const needle = looseKey(name);
    if (needle === "") return false;
    const forms = ARABIC_SCRIPT.test(needle) ? ARABIC_PREFIXES.map((prefix) => `${prefix}${needle}`) : [needle];
    return forms.some((form) => haystack.includes(` ${form} `));
  });
}

export function validatePromptText(text: string): string | null {
  if (text.trim().length === 0) return "Enter the prompt text.";
  if (text.trim().length < MIN_PROMPT_LENGTH) return `Use at least ${MIN_PROMPT_LENGTH} characters.`;
  if (text.length > MAX_PROMPT_LENGTH) return `Keep it under ${MAX_PROMPT_LENGTH} characters.`;
  return null;
}
