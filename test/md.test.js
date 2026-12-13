// public/md.js: the README Markdown the site shows.
import test from "node:test";
import assert from "node:assert/strict";
import { parseMarkdown, parseInline, safeHref, safeSrc, slug } from "../public/md.js";

const kinds = (src) => parseMarkdown(src).map((b) => b.t);

test("blocks: headings, paragraphs, fenced and indented code, rules, quotes", () => {
  assert.deepEqual(kinds("# A\n\ntext\nmore\n\n```lua\nx = 1\n\ny = 2\n```\n\n    indented\n\n---\n\n> quoted"), ["h", "p", "code", "code", "hr", "quote"]);
  const [h, p, code] = parseMarkdown("## Two ##\ntext\nmore\n```lua\nx = 1\n\ny = 2\n```");
  assert.deepEqual(h, { t: "h", level: 2, text: "Two" });
  assert.equal(p.text, "text\nmore");
  assert.deepEqual(code, { t: "code", lang: "lua", text: "x = 1\n\ny = 2" });
});

test("an unclosed fence runs to the end, and # without a space is text", () => {
  assert.deepEqual(parseMarkdown("```\na\nb"), [{ t: "code", lang: "", text: "a\nb" }]);
  assert.deepEqual(parseMarkdown("#hashtag"), [{ t: "p", text: "#hashtag" }]);
});

test("lists: nested, ordered with a start, tight and loose", () => {
  const [ul, ol] = parseMarkdown("- a\n  - b\n  - c\n- d\n\n3. x\n4. y");
  assert.equal(ul.t, "list");
  assert.equal(ul.ordered, false);
  assert.equal(ul.items.length, 2);
  assert.equal(ul.items[0][1].t, "list");
  assert.equal(ul.items[0][1].items.length, 2);
  assert.equal(ol.ordered, true);
  assert.equal(ol.start, 3);
  assert.equal(ul.tight, true);
  assert.equal(parseMarkdown("- a\n\n- b")[0].tight, false);
  assert.equal(parseMarkdown("- a\n\n- b")[0].items.length, 2);
});

test("tables: alignment and escaped pipes", () => {
  const [t] = parseMarkdown("| A | B | C |\n|:--|:-:|--:|\n| 1 | a\\|b | `x` |");
  assert.equal(t.t, "table");
  assert.deepEqual(t.head, ["A", "B", "C"]);
  assert.deepEqual(t.align, ["", "center", "right"]);
  assert.deepEqual(t.rows, [["1", "a|b", "`x`"]]);
});

test("inline: code, bold, italic, strikethrough, links, images, autolinks", () => {
  const n = parseInline("a **b** *c* ~~d~~ `e*f` [g](https://x.y) ![h](https://x.y/i.png) https://vimp.app.");
  assert.deepEqual(n.map((x) => x.t), ["text", "strong", "text", "em", "text", "del", "text", "code", "text", "link", "text", "img", "text", "link", "text"]);
  assert.equal(n[7].text, "e*f");
  assert.equal(n[13].href, "https://vimp.app");
});

test("inline: snake_case and lone marks stay text, escapes work", () => {
  assert.deepEqual(parseInline("Config.Default_Ms and snake_case_name"), [{ t: "text", text: "Config.Default_Ms and snake_case_name" }]);
  assert.deepEqual(parseInline("2 * 3 * 4"), [{ t: "text", text: "2 * 3 * 4" }]);
  assert.deepEqual(parseInline("\\*not\\*"), [{ t: "text", text: "*not*" }]);
});

test("HTML in a README is text, never markup", () => {
  assert.deepEqual(parseInline("<img src=x onerror=alert(1)>"), [{ t: "text", text: "<img src=x onerror=alert(1)>" }]);
  assert.deepEqual(kinds("<script>alert(1)</script>"), ["p"]);
});

test("links go out only to http(s), mailto and #anchors; images only from https", () => {
  assert.equal(safeHref("javascript:alert(1)"), "");
  assert.equal(safeHref(" JaVaScRiPt:alert(1)"), "");
  assert.equal(safeHref("data:text/html,x"), "");
  assert.equal(safeHref("vbscript:x"), "");
  assert.equal(safeHref("relative/path"), "");
  assert.equal(safeHref("https://vimp.app/x"), "https://vimp.app/x");
  assert.equal(safeHref("mailto:a@b.c"), "mailto:a@b.c");
  assert.equal(safeHref("#settings"), "#settings");
  assert.equal(safeSrc("http://x.y/a.png"), "");
  assert.equal(safeSrc("data:image/png;base64,AA"), "");
  assert.equal(safeSrc("https://x.y/a.png"), "https://x.y/a.png");
});

test("heading ids", () => {
  assert.equal(slug("For other resources"), "for-other-resources");
  assert.equal(slug("`Config` & more!"), "config-more");
});

test("deep nesting stops instead of overflowing the stack", () => {
  assert.doesNotThrow(() => parseMarkdown(">".repeat(5000) + " x"));
  assert.doesNotThrow(() => parseInline("[".repeat(3000) + "x" + "](https://a.b)".repeat(3000)));
  assert.doesNotThrow(() => parseInline("**".repeat(3000)));
});
