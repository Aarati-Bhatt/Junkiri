import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Mark, MARK_RESTING_LIGHT } from "./Mark";

const render = (props: Parameters<typeof Mark>[0]) => renderToStaticMarkup(createElement(Mark, props));

describe("Mark", () => {
  it("is decorative unless it is given a title", () => {
    const html = render({});
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="img"');
  });

  it("is an image named by its title when it stands alone", () => {
    const html = render({ title: "Junkiri" });
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Junkiri"');
    expect(html).not.toContain("aria-hidden");
  });

  it("keeps the lantern between unlit and fully lit", () => {
    expect(render({ lit: 1.7 })).toContain("--lit:1");
    expect(render({ lit: -0.3 })).toContain("--lit:0");
    expect(render({})).toContain(`--lit:${MARK_RESTING_LIGHT}`);
  });

  it("gives each mark its own filter and clip ids, so two on a page never share them", () => {
    const ids = (html: string) => [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    const page = renderToStaticMarkup(createElement("div", null, createElement(Mark), createElement(Mark)));
    const all = ids(page);
    expect(all.length).toBe(6);
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) expect(id).toMatch(/^[a-zA-Z0-9]+$/);
  });
});
