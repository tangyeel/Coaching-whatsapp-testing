// Contrast check for the sampled palette.
// Run: node scripts/check-contrast.mjs
import { TOKENS, contrastRatio } from "../lib/palette.mjs";

const checks = [
  ["Body text on deep", TOKENS.light, TOKENS.deep, 4.5],
  ["Body text on surface 1", TOKENS.light, TOKENS.surface1, 4.5],
  ["Body text on surface 2", TOKENS.light, TOKENS.surface2, 4.5],
  ["Muted text on deep", TOKENS.lightMuted, TOKENS.deep, 4.5],
  ["Muted text on surface 1", TOKENS.lightMuted, TOKENS.surface1, 4.5],
  ["Accent on deep (large, controls)", TOKENS.accent, TOKENS.deep, 3],
  ["Accent on surface 1 (large, controls)", TOKENS.accent, TOKENS.surface1, 3],
  ["Deep text on accent", TOKENS.deep, TOKENS.accent, 4.5],
  ["Deep text on light plate", TOKENS.deep, TOKENS.light, 4.5],
  ["Danger on surface 1", TOKENS.danger, TOKENS.surface1, 3],
];

let failed = 0;
for (const [label, fg, bg, min] of checks) {
  const ratio = contrastRatio(fg, bg);
  const pass = ratio >= min;
  if (!pass) failed += 1;
  console.log(`${pass ? "PASS" : "FAIL"} ${label}: ${ratio.toFixed(2)}:1 (min ${min}:1)`);
}

if (failed) {
  console.error(`${failed} contrast check(s) failed`);
  process.exit(1);
}
