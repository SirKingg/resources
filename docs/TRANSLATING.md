# Translating resources.vimp.app

The site's texts live in `public/locales/`, as on vimp.app:

- `en.json` is the source: every text the pages show, by key. A text a language lacks shows in English.
- `<code>.json` (`es.json`, `pt-BR.json`, `fr.json`, `de.json`) holds one language: the same keys, translated.
- `languages.json` lists the languages the selector in the top bar offers, each by its own name.

The language shown: `?lang=<code>` in the address, else the one picked in the selector before, else the browser's.

## Change or add a text

Add the key to `en.json` and use it: `t("key")` in `public/app.js`, or `data-i18n="key"` in `public/index.html`.
Keys ending in `.one` / `.other` are counts (`tn("key", n)`). Then add it to the other languages.

## Add a language

Copy `en.json` to `<code>.json` (a BCP 47 code: `it`, `pl`, `pt-BR`), translate the values (keep each
`{placeholder}` and HTML tag), and add `{ "code": "<code>", "name": "<its own name>" }` to `languages.json`.

`node tools/i18n-check.mjs` checks it all, and so does `npm test`: a missing key, an empty text or a lost
`{placeholder}` stops the deploy. Only the site's own texts are translated; the API's messages and what publishers
write (titles, summaries, READMEs) stay as they are.
