// The translations agree with en.json and with what the pages ask for (tools/i18n-check.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { check } from "../tools/i18n-check.mjs";

test("every translation matches en.json, and en.json has every text the pages use", () => {
  const { problems } = check();
  assert.deepEqual(problems, []);
});
