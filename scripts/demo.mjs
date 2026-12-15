#!/usr/bin/env node
// WidthHunt demo: scan the synthetic header that is broken on purpose, then the fixed one.
// Exit 0: the detector found exactly the designed failures and the fixed page passed.
// Exit 1: the detector was wrong on either page (unexpected result).
// Exit 3: Chromium is not available, nothing could be checked.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BrowserUnavailableError, loadConfigFile, runScan } from "../dist/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "widthhunt-out", "demo");
const say = (s = "") => process.stdout.write(`${s}\n`);
const bad = [];

const EXPECT_BROKEN = {
  blocked: ["en:375-381", "es:375-381", "es:703-710"],
  visual: ["en:600-612", "es:600-612"],
};

function ids(report, severity) {
  return report.intervals.filter((i) => i.severity === severity).map((i) => `${i.locale}:${i.fromWidth}-${i.toWidth}`);
}
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  say(`  ${ok ? "ok  " : "FAIL"} ${label}: ${actual.join(", ") || "none"}${ok ? "" : `  (expected ${expected.join(", ") || "none"})`}`);
  if (!ok) bad.push(label);
}

async function scanFile(name) {
  const file = path.join(root, "examples", name);
  const { raw } = await loadConfigFile(file);
  return runScan(raw, path.dirname(file), { mode: "exact", min: 360, max: 720 }, { outDir: path.join(out, name.replace(/\.json$/, "")), log: () => {} });
}

try {
  say("1/2  Broken header, every pixel from 360 to 720 px, English and Spanish");
  const broken = await scanFile("header.json");
  check("blocked intervals", ids(broken, "blocked"), EXPECT_BROKEN.blocked);
  check("visual-only intervals", ids(broken, "visual"), EXPECT_BROKEN.visual);
  const decorativeBlocked = broken.intervals.some((i) => i.fromWidth <= 560 && i.toWidth >= 540);
  check("decorative overlay 540-560 counted as a block", decorativeBlocked ? ["yes"] : [], []);
  const at = (loc, w) => broken.measurements.find((m) => m.locale === loc && m.viewportWidth === w);
  for (const iv of broken.intervals.filter((i) => i.severity === "blocked")) {
    const before = iv.neighbours.before;
    const after = iv.neighbours.after;
    const neighboursOk = before.status === "ok" && after.status === "ok";
    say(`       ${iv.locale} ${iv.fromWidth}-${iv.toWidth}px: neighbours ${before.width}px ${before.status}, ${after.width}px ${after.status}`);
    if (!neighboursOk) bad.push(`neighbours of ${iv.id}`);
  }
  const es = at("es", 706);
  const en = at("en", 706);
  say(`       at 706 px: Spanish "Guardar cambios" is ${es?.status}, English "Save" is ${en?.status}`);
  if (es?.status !== "blocked" || en?.status !== "ok") bad.push("Spanish/English difference at 706 px");
  const es1 = broken.intervals.find((i) => i.locale === "es" && i.fromWidth === 703);
  if (es1?.firstFailure.screenshot) say(`       screenshot: ${path.relative(root, es1.firstFailure.screenshot)}`);
  if (es1?.firstFailure.reproTest) say(`       repro test: ${path.relative(root, es1.firstFailure.reproTest)}`);

  say("");
  say("2/2  Fixed header, same widths and languages");
  const fixed = await scanFile("header-fixed.json");
  check("blocked intervals", ids(fixed, "blocked"), []);
  check("visual-only intervals", ids(fixed, "visual"), []);
  say(`       verdict: ${fixed.verdict}`);
  if (fixed.verdict !== "pass") bad.push("fixed verdict");

  say("");
  if (bad.length) {
    say(`Demo FAILED: the detector did not match the designed page (${bad.join("; ")}).`);
    process.exit(1);
  }
  say("Demo passed: the broken page fails where it was designed to fail, and the fix passes.");
} catch (err) {
  if (err instanceof BrowserUnavailableError) {
    process.stderr.write(`Demo not run: ${err.message}\n`);
    process.exit(3);
  }
  process.stderr.write(`Demo error: ${err?.stack ?? err}\n`);
  process.exit(1);
}
