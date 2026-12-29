import { describe, expect, it } from "vitest";
import { compareFamilies, nameSimilarity } from "./duplicates";
import { detailsFrom } from "./fixtures/namuna";
import { normaliseName, normalisePhone, normaliseTole, transliterate } from "./normalise";

const family = (head: string, extra: Partial<Parameters<typeof detailsFrom>[0]> = {}) =>
  detailsFrom({ head, phone: null, ward: 4, tole: "Ghat Tole", size: 6, house: "destroyed", needs: [], ...extra });

describe("name normalisation", () => {
  it("folds English spellings that sound alike", () => {
    expect(normaliseName("Bishnu")).toEqual(normaliseName("Vishnu"));
    expect(normaliseName("Bishnu")).toEqual(normaliseName("Bisnu"));
    expect(normaliseName("Chaudhary")).toEqual(normaliseName("Chaudhari"));
  });

  it("transliterates Nepali to the same folded form", () => {
    expect(transliterate("बिष्णु")).toBe("bishnu");
    expect(normaliseName("बिष्णु कुमारी चौधरी")).toEqual(normaliseName("Bishnu Kumari Chaudhary"));
    expect(normaliseName("बहादुर")).toEqual(normaliseName("Bahadur"));
  });

  it("expands common short forms", () => {
    expect(normaliseName("Vishnu Pd. Chaudhari")).toEqual(normaliseName("Bishnu Prasad Chaudhary"));
  });

  it("normalises phones and toles", () => {
    expect(normalisePhone("+977 900-0000199")).toBe("9000000199");
    expect(normalisePhone("90000 00199")).toBe("9000000199");
    expect(normalisePhone("")).toBeNull();
    expect(normaliseTole("Ghat Tol")).toBe(normaliseTole("Ghat Tole"));
  });
});

describe("possible duplicates", () => {
  it("flags two volunteers registering the same family with different spellings", () => {
    const a = family("Bishnu Kumari Chaudhary", { phone: "90000 00199" });
    const b = family("Bisnu K. Chaudhari", { phone: "90000 00199", tole: "Ghat Tol" });
    const match = compareFamilies(a, b);
    expect(match?.reasons).toEqual(expect.arrayContaining(["same_phone", "same_ward", "same_tole", "similar_name"]));
  });

  it("flags an English record against a Nepali record with no phone", () => {
    expect(compareFamilies(family("Bishnu Kumari Chaudhary"), family("बिष्णु कुमारी चौधरी"))).not.toBeNull();
  });

  it("does not flag different people in the same tole", () => {
    expect(compareFamilies(family("Moti Rana"), family("Krishna Rana", { size: 4 }))).toBeNull();
    expect(nameSimilarity("Moti Rana", "Radhika Sarki")).toBeLessThan(0.85);
  });

  it("does not flag the same name in another ward without a shared phone", () => {
    expect(compareFamilies(family("Moti Rana"), family("Moti Rana", { ward: 2 }))).toBeNull();
  });
});
