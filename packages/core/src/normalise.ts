// Name, phone and tole normalisation for duplicate matching across English
// and Nepali spellings. The goal is "sounds the same", not perfect
// transliteration.

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ng",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "w", श: "sh", ष: "sh", स: "s", ह: "h",
};
const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ii", उ: "u", ऊ: "uu", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au",
};
const MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
};
const VIRAMA = "्";
const NASALS = new Set(["ं", "ँ"]);

export function transliterate(input: string): string {
  const chars = [...input];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    const next = chars[i + 1];
    const cons = CONSONANTS[c];
    if (cons !== undefined) {
      out += cons;
      if (next !== undefined && MATRAS[next] !== undefined) {
        out += MATRAS[next];
        i++;
      } else if (next === VIRAMA) {
        i++;
      } else if (next !== undefined && (CONSONANTS[next] !== undefined || NASALS.has(next))) {
        out += "a";
      }
      // Word-final consonants drop the inherent vowel (schwa deletion).
      continue;
    }
    if (VOWELS[c] !== undefined) out += VOWELS[c];
    else if (NASALS.has(c)) out += "n";
    else if (MATRAS[c] !== undefined || c === VIRAMA || c === "़") continue;
    else out += c;
  }
  return out;
}

const ABBREVIATIONS: Record<string, string> = { pd: "prasad", bdr: "bahadur", kr: "k" };

// Fold spellings that sound alike: Bishnu/Vishnu/Bisnu, Chaudhary/Chaudhari.
export function foldWord(word: string): string {
  let w = word;
  w = w.replace(/sh/g, "s").replace(/[vw]/g, "b");
  w = w.replace(/aa+/g, "a").replace(/ee|ii/g, "i").replace(/oo|uu/g, "u").replace(/ou/g, "au");
  w = w.replace(/y$/, "i");
  w = w.replace(/(.)\1+/g, "$1");
  return w;
}

export function normaliseName(name: string): string[] {
  const latin = transliterate(name.normalize("NFC")).toLowerCase();
  return latin
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => ABBREVIATIONS[w] ?? w)
    .map(foldWord);
}

export function normalisePhone(phone: string | null): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("977") && digits.length > 10) digits = digits.slice(3);
  return digits.length >= 7 ? digits.slice(-10) : null;
}

export function normaliseTole(tole: string): string {
  const words = normaliseName(tole).filter((w) => w !== "tol" && w !== "tole" && w !== "tola");
  return words.join(" ");
}
