// Markdown for the READMEs publishers write: headings, paragraphs, lists (nested), code (fenced and indented),
// quotes, tables, rules, and inline code, bold, italic, strikethrough, links and images.
// It never makes HTML from text: parseMarkdown gives a tree, renderMarkdown builds DOM nodes from it with
// createElement and textContent, so HTML in a README shows as text. Links go out only to http(s) and mailto
// (and #anchors), images only from https; anything else is shown as its text.

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^ {0,3}>\s?/;
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+|$)/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const indentOf = (s) => s.match(/^\s*/)[0].replace(/\t/g, "    ").length;
const blank = (s) => !s.trim();

/** Splits a table row on the pipes that are not escaped (`\|` stays a pipe in the cell). */
function cells(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const out = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") { cur += "|"; i++; }
    else if (s[i] === "|") { out.push(cur.trim()); cur = ""; }
    else cur += s[i];
  }
  out.push(cur.trim());
  return out;
}

function startsBlock(line, next) {
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || ITEM.test(line) ||
    (line.includes("|") && next !== undefined && TABLE_SEP.test(next) && next.includes("-"));
}

/** The blocks of a text: [{ t: "h" | "p" | "code" | "quote" | "list" | "table" | "hr", ... }]. */
export function parseMarkdown(src, depth = 0) {
  const lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (blank(line)) { i++; continue; }
    let m;
    if ((m = line.match(FENCE))) {
      const mark = m[1];
      const body = [];
      i++;
      while (i < lines.length && !(lines[i].trim().startsWith(mark[0].repeat(mark.length)) && !lines[i].trim().slice(mark.length).trim())) body.push(lines[i++]);
      i++;
      blocks.push({ t: "code", lang: m[2] || "", text: body.join("\n") });
      continue;
    }
    if ((m = line.match(HEADING))) {
      blocks.push({ t: "h", level: m[1].length, text: m[2] || "" });
      i++;
      continue;
    }
    if (RULE.test(line)) { blocks.push({ t: "hr" }); i++; continue; }
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const head = cells(line);
      const align = cells(lines[i + 1]).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : ""));
      const rows = [];
      i += 2;
      while (i < lines.length && !blank(lines[i]) && lines[i].includes("|")) rows.push(cells(lines[i++]));
      blocks.push({ t: "table", head, align, rows });
      continue;
    }
    if (QUOTE.test(line)) {
      const body = [];
      while (i < lines.length && !blank(lines[i]) && (QUOTE.test(lines[i]) || !startsBlock(lines[i], lines[i + 1]))) body.push(lines[i++].replace(QUOTE, ""));
      blocks.push({ t: "quote", children: depth < 8 ? parseMarkdown(body.join("\n"), depth + 1) : [{ t: "p", text: body.join(" ") }] });
      continue;
    }
    if ((m = line.match(ITEM))) {
      const r = parseList(lines, i, depth);
      blocks.push(r.list);
      i = r.next;
      continue;
    }
    if (indentOf(line) >= 4) {
      const body = [];
      while (i < lines.length && (blank(lines[i]) || indentOf(lines[i]) >= 4)) body.push(lines[i++].replace(/^( {4}|\t)/, ""));
      while (body.length && blank(body[body.length - 1])) body.pop();
      blocks.push({ t: "code", lang: "", text: body.join("\n") });
      continue;
    }
    const body = [line.trim()];
    i++;
    while (i < lines.length && !blank(lines[i]) && !startsBlock(lines[i], lines[i + 1])) body.push(lines[i++].trim());
    blocks.push({ t: "p", text: body.join("\n") });
  }
  return blocks;
}

function parseList(lines, start, depth) {
  const first = lines[start].match(ITEM);
  const base = indentOf(first[1]);
  const ordered = /\d/.test(first[2]);
  const list = { t: "list", ordered, start: ordered ? parseInt(first[2], 10) : 1, tight: true, items: [] };
  let i = start;
  while (i < lines.length) {
    const m = lines[i].match(ITEM);
    if (!m || indentOf(m[1]) !== base || /\d/.test(m[2]) !== ordered) break;
    const content = m[1].length + m[2].length + Math.min(m[3].length || 1, 4);
    const body = [lines[i].slice(m[0].length)];
    i++;
    let sawBlank = false;
    while (i < lines.length) {
      const l = lines[i];
      if (blank(l)) {
        // A blank line ends the item unless the next line is indented into it.
        if (i + 1 < lines.length && !blank(lines[i + 1]) && indentOf(lines[i + 1]) > base) { sawBlank = true; body.push(""); i++; continue; }
        break;
      }
      const im = l.match(ITEM);
      if (im && indentOf(im[1]) <= base) break;
      if (indentOf(l) <= base && startsBlock(l, lines[i + 1])) break;
      body.push(indentOf(l) >= content ? l.replace(/\t/g, "    ").slice(content) : l.trim());
      i++;
    }
    if (sawBlank) list.tight = false;
    list.items.push(depth < 8 ? parseMarkdown(body.join("\n"), depth + 1) : [{ t: "p", text: body.join(" ") }]);
    // A blank line between items makes the list loose.
    if (i < lines.length && blank(lines[i]) && i + 1 < lines.length) {
      const nm = lines[i + 1].match(ITEM);
      if (nm && indentOf(nm[1]) === base && /\d/.test(nm[2]) === ordered) { list.tight = false; i++; }
    }
  }
  return { list, next: i };
}

// ---- inline -------------------------------------------------------------------------------------------------
const PUNCT = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

/** Inline nodes of a text: [{ t: "text" | "code" | "strong" | "em" | "del" | "link" | "img" | "br", ... }]. */
export function parseInline(src, depth = 0) {
  const s = String(src || "");
  const out = [];
  let text = "";
  const flush = () => { if (text) { out.push({ t: "text", text }); text = ""; } };
  const push = (node) => { flush(); out.push(node); };
  // A mark with no closer after one place has none after any later place either: never look again.
  const unclosed = new Set();
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length && PUNCT.test(s[i + 1])) { text += s[i + 1]; i += 2; continue; }
    if (c === "\\" && s[i + 1] === "\n") { push({ t: "br" }); i += 2; continue; }
    if (c === "\n") {
      if (/ {2,}$/.test(text)) { text = text.replace(/ +$/, ""); push({ t: "br" }); }
      else text += " ";
      i++;
      continue;
    }
    if (c === "`") {
      const run = s.slice(i).match(/^`+/)[0];
      const end = s.indexOf(run, i + run.length);
      if (end > 0 && s[end + run.length] !== "`") {
        let code = s.slice(i + run.length, end).replace(/\n/g, " ");
        if (code.length > 1 && code.startsWith(" ") && code.endsWith(" ")) code = code.slice(1, -1);
        push({ t: "code", text: code });
        i = end + run.length;
        continue;
      }
      text += run;
      i += run.length;
      continue;
    }
    if ((c === "!" && s[i + 1] === "[") || c === "[") {
      const img = c === "!";
      const open = img ? i + 1 : i;
      const close = matching(s, open, "[", "]");
      if (close > 0 && s[close + 1] === "(") {
        const end = matching(s, close + 1, "(", ")");
        if (end > 0) {
          const inner = s.slice(open + 1, close);
          const target = s.slice(close + 2, end).trim().replace(/^<(.*)>$/, "$1").split(/\s+"/)[0];
          if (img) push({ t: "img", src: target, alt: inner });
          else push({ t: "link", href: target, children: depth < 6 ? parseInline(inner, depth + 1) : [{ t: "text", text: inner }] });
          i = end + 1;
          continue;
        }
      }
    }
    if (c === "<") {
      const m = s.slice(i).match(/^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i);
      if (m) { push({ t: "link", href: m[1], children: [{ t: "text", text: m[1].replace(/^mailto:/i, "") }] }); i += m[0].length; continue; }
    }
    if ((c === "h" || c === "H") && /[^\w/]$|^$/.test(text.slice(-1))) {
      const m = s.slice(i).match(/^https?:\/\/[^\s<>]+/i);
      if (m) {
        const url = m[0].replace(/[.,;:!?)\]'"]+$/, "");
        push({ t: "link", href: url, children: [{ t: "text", text: url }] });
        i += url.length;
        continue;
      }
    }
    if (c === "*" || c === "_" || c === "~") {
      const run = s.slice(i).match(c === "~" ? /^~~/ : c === "*" ? /^\*{1,3}/ : /^_{1,3}/);
      if (run) {
        const mark = run[0];
        const before = i > 0 ? s[i - 1] : " ";
        const after = s[i + mark.length] || " ";
        // `_` inside a word (snake_case) is a letter; any mark must be followed by something that is not a space.
        const canOpen = !/\s/.test(after) && (c !== "_" || !/[A-Za-z0-9]/.test(before));
        if (canOpen && !unclosed.has(mark)) {
          const end = findClose(s, i + mark.length, mark, c);
          if (end < 0) unclosed.add(mark);
          if (end > 0) {
            const inner = s.slice(i + mark.length, end);
            const kids = depth < 6 ? parseInline(inner, depth + 1) : [{ t: "text", text: inner }];
            if (c === "~") push({ t: "del", children: kids });
            else if (mark.length === 3) push({ t: "strong", children: [{ t: "em", children: kids }] });
            else push({ t: mark.length === 2 ? "strong" : "em", children: kids });
            i = end + mark.length;
            continue;
          }
        }
        text += mark;
        i += mark.length;
        continue;
      }
    }
    text += c;
    i++;
  }
  flush();
  return out;
}

function matching(s, at, open, close) {
  let depth = 0;
  for (let j = at; j < s.length; j++) {
    if (s[j] === "\\") { j++; continue; }
    if (s[j] === "`") { const r = s.slice(j).match(/^`+/)[0]; const e = s.indexOf(r, j + r.length); if (e > 0) { j = e + r.length - 1; continue; } }
    if (s[j] === open) depth++;
    else if (s[j] === close && --depth === 0) return j;
  }
  return -1;
}

function findClose(s, from, mark, c) {
  for (let j = from; j < s.length; j++) {
    if (s[j] === "\\") { j++; continue; }
    if (s[j] === "`") { const r = s.slice(j).match(/^`+/)[0]; const e = s.indexOf(r, j + r.length); if (e > 0) { j = e + r.length - 1; continue; } }
    if (s.startsWith(mark, j) && s[j + mark.length] !== c && j > from && !/\s/.test(s[j - 1])) {
      if (c === "_" && /[A-Za-z0-9]/.test(s[j + mark.length] || "")) continue;
      return j;
    }
  }
  return -1;
}

// ---- addresses ----------------------------------------------------------------------------------------------
/** Where a link may go: http(s), mailto, or an #anchor on this page. Anything else: no link. */
export function safeHref(href) {
  const h = String(href || "").trim();
  if (/^#[\w-]*$/.test(h)) return h;
  try {
    const u = new URL(h);
    if (u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:") return u.href;
  } catch { /* relative or not a URL */ }
  return "";
}
/** Images only over https. */
export function safeSrc(src) {
  try {
    const u = new URL(String(src || "").trim());
    return u.protocol === "https:" ? u.href : "";
  } catch { return ""; }
}

export const slug = (s) => String(s).toLowerCase().replace(/[`*_~[\]()]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

// ---- DOM ----------------------------------------------------------------------------------------------------
function inlineText(nodes) {
  return nodes.map((n) => (n.text !== undefined ? n.text : n.children ? inlineText(n.children) : n.alt || "")).join("");
}

function renderInline(nodes, doc) {
  const frag = doc.createDocumentFragment();
  for (const n of nodes) {
    if (n.t === "text") frag.append(doc.createTextNode(n.text));
    else if (n.t === "br") frag.append(doc.createElement("br"));
    else if (n.t === "code") { const e = doc.createElement("code"); e.textContent = n.text; frag.append(e); }
    else if (n.t === "strong" || n.t === "em" || n.t === "del") { const e = doc.createElement(n.t); e.append(renderInline(n.children, doc)); frag.append(e); }
    else if (n.t === "link") {
      const href = safeHref(n.href);
      if (!href) { frag.append(renderInline(n.children, doc)); continue; }
      const a = doc.createElement("a");
      a.setAttribute("href", href);
      if (!href.startsWith("#")) { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener nofollow ugc"); }
      a.append(renderInline(n.children, doc));
      frag.append(a);
    } else if (n.t === "img") {
      const src = safeSrc(n.src);
      if (!src) { if (n.alt) frag.append(doc.createTextNode(n.alt)); continue; }
      const img = doc.createElement("img");
      img.setAttribute("src", src);
      img.setAttribute("alt", n.alt || "");
      img.setAttribute("loading", "lazy");
      img.setAttribute("referrerpolicy", "no-referrer");
      frag.append(img);
    }
  }
  return frag;
}

function renderBlocks(blocks, doc, opts) {
  const frag = doc.createDocumentFragment();
  for (const b of blocks) {
    if (b.t === "h") {
      // The page's own title is the h1: a README's # is shown one level down, and so on.
      const e = doc.createElement(`h${Math.min(6, b.level + (opts.shift || 0))}`);
      const kids = parseInline(b.text);
      const id = slug(inlineText(kids));
      if (id) e.id = `${opts.idPrefix || ""}${id}`;
      e.append(renderInline(kids, doc));
      frag.append(e);
    } else if (b.t === "p") {
      const e = doc.createElement("p");
      e.append(renderInline(parseInline(b.text), doc));
      frag.append(e);
    } else if (b.t === "code") {
      const pre = doc.createElement("pre");
      const code = doc.createElement("code");
      if (b.lang && /^[\w+#-]{1,20}$/.test(b.lang)) { code.className = `lang-${b.lang}`; pre.dataset.lang = b.lang; }
      code.textContent = b.text;
      pre.append(code);
      frag.append(pre);
    } else if (b.t === "hr") frag.append(doc.createElement("hr"));
    else if (b.t === "quote") {
      const e = doc.createElement("blockquote");
      e.append(renderBlocks(b.children, doc, opts));
      frag.append(e);
    } else if (b.t === "list") {
      const e = doc.createElement(b.ordered ? "ol" : "ul");
      if (b.ordered && b.start !== 1) e.setAttribute("start", String(b.start));
      for (const item of b.items) {
        const li = doc.createElement("li");
        // A tight list shows its text without paragraphs.
        if (b.tight) for (const c of item) {
          if (c.t === "p") li.append(renderInline(parseInline(c.text), doc));
          else li.append(renderBlocks([c], doc, opts));
        }
        else li.append(renderBlocks(item, doc, opts));
        e.append(li);
      }
      frag.append(e);
    } else if (b.t === "table") {
      const wrap = doc.createElement("div");
      wrap.className = "md-table";
      const table = doc.createElement("table");
      const thead = doc.createElement("thead");
      const tr = doc.createElement("tr");
      b.head.forEach((c, k) => { const th = doc.createElement("th"); if (b.align[k]) th.style.textAlign = b.align[k]; th.append(renderInline(parseInline(c), doc)); tr.append(th); });
      thead.append(tr);
      const tbody = doc.createElement("tbody");
      for (const row of b.rows) {
        const r = doc.createElement("tr");
        b.head.forEach((_, k) => { const td = doc.createElement("td"); if (b.align[k]) td.style.textAlign = b.align[k]; td.append(renderInline(parseInline(row[k] || ""), doc)); r.append(td); });
        tbody.append(r);
      }
      table.append(thead, tbody);
      wrap.append(table);
      frag.append(wrap);
    }
  }
  return frag;
}

/**
 * A README as DOM nodes. `opts.dropTitle`: leave out a first # heading that only repeats the resource's name;
 * `opts.shift`: levels to move headings down (1: # becomes h2); `opts.idPrefix` for heading ids.
 */
export function renderMarkdown(src, opts = {}, doc = globalThis.document) {
  let blocks = parseMarkdown(src);
  if (opts.dropTitle && blocks[0] && blocks[0].t === "h" && blocks[0].level === 1) {
    const t = blocks[0].text.trim().toLowerCase();
    if (opts.dropTitle.some((x) => String(x || "").trim().toLowerCase() === t)) blocks = blocks.slice(1);
  }
  return renderBlocks(blocks, doc, opts);
}
