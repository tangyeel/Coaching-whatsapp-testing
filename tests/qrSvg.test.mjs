import test from "node:test";
import assert from "node:assert/strict";
import { encodeQrMatrix, qrToSvgData } from "../lib/qrSvg.mjs";

function checkFinderCorner(matrix, top, left) {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const expected =
        r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)
          ? 1
          : 0;
      assert.equal(
        matrix[top + r][left + c],
        expected,
        `finder mismatch at (${top + r},${left + c})`
      );
    }
  }
}

test("encodeQrMatrix encodes short admission URL with valid finder patterns", () => {
  const matrix = encodeQrMatrix("https://helionlabs.in/admit/alpha");
  const n = matrix.length;
  assert.ok(n >= 25 && (n - 17) % 4 === 0, `unexpected matrix size ${n}`);
  checkFinderCorner(matrix, 0, 0);
  checkFinderCorner(matrix, 0, n - 7);
  checkFinderCorner(matrix, n - 7, 0);
  // Dark module invariant
  assert.equal(matrix[n - 8][8], 1);
});

test("encodeQrMatrix handles longer multi-segment URLs cleanly (V5-V7+)", () => {
  const url =
    "https://www.very-long-coaching-domain.example.in/admit/sankalp-science-academy-jaipur-branch-2026";
  const matrix = encodeQrMatrix(url);
  assert.ok(matrix.length >= 37);
  checkFinderCorner(matrix, 0, 0);
  checkFinderCorner(matrix, 0, matrix.length - 7);
  checkFinderCorner(matrix, matrix.length - 7, 0);
});

test("qrToSvgData returns quiet-zone viewBox and valid SVG path", () => {
  const svg = qrToSvgData("https://helionlabs.in/admit/demo", 4);
  assert.equal(svg.totalSize, svg.size + 8);
  assert.equal(svg.viewBox, `0 0 ${svg.totalSize} ${svg.totalSize}`);
  assert.ok(svg.pathD.startsWith("M"));
  assert.ok(svg.pathD.endsWith("z"));
});

test("encodeQrMatrix rejects empty input", () => {
  assert.throws(() => encodeQrMatrix(""), /empty/i);
});
