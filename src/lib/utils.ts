export type TurkishGenitiveBareSuffix =
  | 'ın'
  | 'in'
  | 'un'
  | 'ün'
  | 'nın'
  | 'nin'
  | 'nun'
  | 'nün';

export type TurkishGenitiveApostropheSuffix =
  | "'ın"
  | "'in"
  | "'un"
  | "'ün"
  | "'nın"
  | "'nin"
  | "'nun"
  | "'nün";

const TURKISH_DIGIT_SPOKEN_ENDING: Record<string, string> = {
  '0': 'sıfır',
  '1': 'bir',
  '2': 'iki',
  '3': 'üç',
  '4': 'dört',
  '5': 'beş',
  '6': 'altı',
  '7': 'yedi',
  '8': 'sekiz',
  '9': 'dokuz',
};

const TURKISH_VOWEL_TO_GENITIVE_VOWEL: Record<string, 'ı' | 'i' | 'u' | 'ü'> = {
  a: 'ı',
  ı: 'ı',
  â: 'ı',
  e: 'i',
  i: 'i',
  î: 'i',
  o: 'u',
  u: 'u',
  û: 'u',
  ö: 'ü',
  ü: 'ü',
};

/**
 * Computes the bare Turkish genitive/possessive suffix ('ın', 'in', 'un', 'ün', 'nın', 'nin', 'nun', 'nün')
 * according to Turkish vowel harmony and whether the user's name ends with a vowel or a consonant.
 */
export function getTurkishGenitiveSuffix(rawName: string): TurkishGenitiveBareSuffix {
  const cleaned = String(rawName ?? '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-zA-ZçğıöşüâîûÇĞİÖŞÜÂÎÛ0-9]+$/u, '');

  if (!cleaned) {
    return 'in';
  }

  const lastChar = cleaned[cleaned.length - 1];
  const effectiveWord =
    lastChar in TURKISH_DIGIT_SPOKEN_ENDING
      ? TURKISH_DIGIT_SPOKEN_ENDING[lastChar]
      : cleaned;

  const lettersOnly = effectiveWord.replace(/[^a-zçğıöşüâîû]/gu, '');
  if (!lettersOnly) {
    return 'in';
  }

  const finalLetter = lettersOnly[lettersOnly.length - 1];
  const endsWithVowel = finalLetter in TURKISH_VOWEL_TO_GENITIVE_VOWEL;

  let suffixVowel: 'ı' | 'i' | 'u' | 'ü' = 'i';
  for (let i = lettersOnly.length - 1; i >= 0; i--) {
    const ch = lettersOnly[i];
    if (ch in TURKISH_VOWEL_TO_GENITIVE_VOWEL) {
      suffixVowel = TURKISH_VOWEL_TO_GENITIVE_VOWEL[ch];
      break;
    }
  }

  const prefix = endsWithVowel ? 'n' : '';
  return `${prefix}${suffixVowel}n` as TurkishGenitiveBareSuffix;
}

/**
 * Returns the Turkish possessive/genitive suffix with leading apostrophe
 * ("'ın", "'in", "'un", "'ün", "'nın", "'nin", "'nun", "'nün") for direct
 * `KullanıcıAdı + getTurkishSuffix(KullanıcıAdı)` concatenation.
 *
 * Examples:
 * - "Fatih"      -> "'in"  ("Fatih'in")
 * - "Fatih Kaya" -> "'nın" ("Fatih Kaya'nın")
 * - "Ayşe"       -> "'nin" ("Ayşe'nin")
 * - "Burak"      -> "'ın"  ("Burak'ın")
 * - "Uğur"       -> "'un"  ("Uğur'un")
 * - "Arzu"       -> "'nun" ("Arzu'nun")
 * - "Özgür"      -> "'ün"  ("Özgür'ün")
 * - "Öykü"       -> "'nün" ("Öykü'nün")
 */
export function getTurkishSuffix(
  name: string,
  withApostrophe = true,
): TurkishGenitiveApostropheSuffix | TurkishGenitiveBareSuffix {
  const bare = getTurkishGenitiveSuffix(name);
  return withApostrophe ? (`'${bare}` as TurkishGenitiveApostropheSuffix) : bare;
}

/**
 * Appends the apostrophe and appropriate Turkish genitive suffix to a user's name.
 */
export function appendTurkishGenitive(name: string, fallback = 'Misafir'): string {
  const trimmed = String(name ?? '').trim() || fallback;
  return `${trimmed}${getTurkishSuffix(trimmed)}`;
}

/**
 * Formats "<Name>'<ın/in/un/ün/nın/nin/nun/nün> Yılbaşı Ağacı".
 */
export function formatTurkishPossessiveTreeTitle(name: string): string {
  const trimmed = String(name ?? '').trim() || 'Misafir';
  return `${trimmed}${getTurkishSuffix(trimmed)} Yılbaşı Ağacı`;
}

/**
 * Formats "🎄 <Name>'<ın/in/un/ün/nın/nin/nun/nün> Ağacına Mektup Bırak".
 */
export function formatTurkishTreeActionLabel(name: string): string {
  const trimmed = String(name ?? '').trim() || 'Misafir';
  return `🎄 ${trimmed}${getTurkishSuffix(trimmed)} Ağacına Mektup Bırak`;
}

/**
 * Converts an AI Studio private development origin (https://ais-dev-...) into
 * the public Shared App URL origin (https://ais-pre-...) so shared ?join= and ?tree=
 * links remain accessible to external participants.
 */
export function resolveShareableOrigin(origin: string): string {
  return origin.replace(/^(https?:\/\/)ais-dev-/i, '$1ais-pre-');
}

export function isAiStudioDevOrigin(origin: string): boolean {
  return /^https?:\/\/ais-dev-/i.test(origin);
}

