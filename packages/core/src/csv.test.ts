import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

const body = (s: string) => s.replace(/^\uFEFF/, "");

describe("toCsv", () => {
  it("starts with a byte-order mark and ends each row with CRLF", () => {
    const out = toCsv([["Ward", "Families"], [1, 7]]);
    expect(out.startsWith("\uFEFF")).toBe(true);
    expect(body(out)).toBe("Ward,Families\r\n1,7\r\n");
  });

  it("quotes commas, quotes and line breaks", () => {
    expect(body(toCsv([["a,b", 'say "hi"', "two\nlines"]]))).toBe('"a,b","say ""hi""","two\nlines"\r\n');
  });

  it("writes hidden counts as empty cells", () => {
    expect(body(toCsv([[3, null, 0]]))).toBe("3,,0\r\n");
  });

  it("keeps Devanagari as it is", () => {
    expect(body(toCsv([["नमुना पालिका (डेमो)", 5]]))).toBe("नमुना पालिका (डेमो),5\r\n");
  });

  it("never lets a text cell start a formula", () => {
    expect(body(toCsv([["=HYPERLINK(1)", "+1", "-2", "@x"]]))).toBe("'=HYPERLINK(1),'+1,'-2,'@x\r\n");
    expect(body(toCsv([["\tcmd", "\rcmd"]]))).toBe("'\tcmd,\"'\rcmd\"\r\n");
    // Numbers stay numbers, negative ones included.
    expect(body(toCsv([[-2]]))).toBe("-2\r\n");
  });
});
