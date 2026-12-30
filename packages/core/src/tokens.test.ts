import { describe, expect, it } from "vitest";
import { seededRandom } from "./ids";
import { checkCharacter, generateToken, parseToken, readTokenQr, tokenQrText, TOKEN_ALPHABET } from "./tokens";

describe("token codes", () => {
  it("are ABC-DEF with only unambiguous characters", () => {
    const code = generateToken(seededRandom(1));
    expect(code).toMatch(/^[2-9A-HJKMNP-Z]{3}-[2-9A-HJKMNP-Z]{3}$/);
    expect(TOKEN_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it("accept lower case, spaces and missing dashes", () => {
    const code = generateToken(seededRandom(2));
    expect(parseToken(code.toLowerCase().replace("-", " "))).toEqual({ ok: true, code });
  });

  it("catch every single mistyped character offline", () => {
    const code = generateToken(seededRandom(3)).replace("-", "");
    for (let i = 0; i < code.length; i++) {
      for (const c of TOKEN_ALPHABET) {
        if (c === code[i]) continue;
        const typo = code.slice(0, i) + c + code.slice(i + 1);
        expect(parseToken(typo).ok).toBe(false);
      }
    }
  });

  it("catch two neighbouring characters typed the wrong way round", () => {
    const code = generateToken(seededRandom(5)).replace("-", "");
    for (let i = 0; i < code.length - 1; i++) {
      if (code[i] === code[i + 1]) continue;
      const swapped = code.slice(0, i) + code[i + 1] + code[i] + code.slice(i + 2);
      expect(parseToken(swapped).ok).toBe(false);
    }
  });

  it("reject wrong length and look-alike characters", () => {
    expect(parseToken("ABC-DE")).toEqual({ ok: false, reason: "length" });
    expect(parseToken("ABO-DEF")).toEqual({ ok: false, reason: "character" });
  });

  it("are never reused", () => {
    const random = seededRandom(4);
    const taken = new Set<string>();
    for (let i = 0; i < 500; i++) taken.add(generateToken(random, taken));
    expect(taken.size).toBe(500);
  });

  it("compute a stable check character", () => {
    expect(checkCharacter("HKM37")).toBe(checkCharacter("HKM37"));
  });
});

describe("token QR codes", () => {
  it("round-trip a code and stay within the QR alphanumeric set", () => {
    const code = generateToken(seededRandom(7));
    const text = tokenQrText(code);
    expect(text).toMatch(/^[0-9A-Z $%*+\-./:]+$/);
    expect(text).not.toMatch(/http|\//i);
    expect(readTokenQr(text)).toEqual({ ok: true, code });
    expect(readTokenQr(` ${text.toLowerCase()} `)).toEqual({ ok: true, code });
  });

  it("tell a damaged token apart from a QR that is not ours", () => {
    const code = generateToken(seededRandom(8)).replace("-", "");
    const other = code[0] === "A" ? "B" : "A";
    expect(readTokenQr(`JK1:${other}${code.slice(1)}`)).toEqual({ ok: false, reason: "check" });
    expect(readTokenQr("https://example.com/pay")).toBeNull();
    expect(readTokenQr(code)).toBeNull();
  });
});
