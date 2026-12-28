import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("new match setup has a scoped two-column layout and narrow fallback", () => {
  const screen = readFileSync(new URL("../../app/javascript/apa/PracticeScreen.tsx", import.meta.url), "utf8");
  const sections = readFileSync(new URL("../../app/javascript/apa/PracticeMatchSections.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../app/javascript/apa/application.css", import.meta.url), "utf8");
  assert.match(screen, /section === "play" \|\| startingMatch\s*\?\s*\(?\s*<NewPracticeMatch/);
  assert.ok(sections.includes('onCancel={section === "play" ? undefined : closeMatchSetup}'));
  assert.match(sections, /apa-new-practice-match">\s*<h2>New practice match/);
  assert.match(css, /#pool-root \.apa-new-practice-match > \.apa-practice-form[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 340px\) \{\s*#pool-root \.apa-new-practice-match[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/);
});
