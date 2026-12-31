// Builds submissions-manifest.json and leaderboard.json from submissions and evaluations.
// Run from the repository root:  node scripts/build-manifest.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const SUBMISSIONS_DIR = "submissions";
const EVALUATIONS_DIR = "evaluations";
const MANIFEST_FILE = "submissions-manifest.json";
const LEADERBOARD_FILE = "leaderboard.json";
const CRITERIA_MAX = { clarity: 30, functioning: 25, design: 20, innovation: 15, offline: 10 };

function text(v) {
  return typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
}

function listSubmissionDirs() {
  const found = [];
  if (!existsSync(SUBMISSIONS_DIR)) return found;
  const walk = (dir) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const hasHtml = entries.some((e) => e.isFile() && e.name === "index.html");
    const hasInfo = entries.some((e) => e.isFile() && e.name === "info.json");
    if (hasHtml && hasInfo) { found.push(dir); return; }
    for (const e of entries) {
      if (e.isDirectory() && !e.name.startsWith(".")) walk(join(dir, e.name));
    }
  };
  walk(SUBMISSIONS_DIR);
  return found;
}

function buildManifest() {
  const items = [];
  for (const dir of listSubmissionDirs()) {
    let info;
    try { info = JSON.parse(readFileSync(join(dir, "info.json"), "utf8")); }
    catch (e) { console.warn(`skip ${dir}: invalid info.json (${e.message})`); continue; }
    if (!text(info.title) || !text(info.teacher_name)) {
      console.warn(`skip ${dir}: title / teacher_name missing`);
      continue;
    }
    const slug = relative(".", dir).split(sep).join("/") + "/";
    items.push({
      slug,
      title: text(info.title).slice(0, 140),
      topic: text(info.topic).slice(0, 40),
      subtopic: text(info.subtopic).slice(0, 60),
      class: text(info.class).slice(0, 10),
      teacher_name: text(info.teacher_name).slice(0, 80),
      school: text(info.school).slice(0, 120),
      district: text(info.district).slice(0, 60),
      language: text(info.language).slice(0, 20),
      offline_ready: info.offline_ready === true,
      summary: text(info.summary).slice(0, 400)
    });
  }
  items.sort((a, b) => a.title.localeCompare(b.title, "ta"));
  writeFileSync(MANIFEST_FILE, JSON.stringify(items, null, 2) + "\n", "utf8");
  console.log(`manifest: ${items.length} submission(s) -> ${MANIFEST_FILE}`);
  return items;
}

function buildLeaderboard(manifest) {
  const results = [];
  if (existsSync(EVALUATIONS_DIR)) {
    for (const f of readdirSync(EVALUATIONS_DIR)) {
      if (!f.endsWith(".json") || f.endsWith(".sample.json")) continue;
      let ev;
      try { ev = JSON.parse(readFileSync(join(EVALUATIONS_DIR, f), "utf8")); }
      catch (e) { console.warn(`skip evaluation ${f}: ${e.message}`); continue; }
      if (!ev || ev.status !== "final" || !Array.isArray(ev.judges) || !ev.judges.length) continue;
      const totals = [];
      for (const j of ev.judges) {
        if (!j || !j.scores) continue;
        let valid = true;
        let total = 0;
        for (const [key, max] of Object.entries(CRITERIA_MAX)) {
          const v = Number(j.scores[key] ?? 0);
          if (!Number.isFinite(v) || v < 0 || v > max) { valid = false; break; }
          total += v;
        }
        if (valid) totals.push(total);
      }
      if (!totals.length) continue;
      const final_score = Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10;
      const slug = text(ev.submission).replace(/^\/+/, "").replace(/\/+$/, "") + "/";
      const meta = manifest.find((m) => m.slug === slug);
      results.push({
        slug,
        title: meta ? meta.title : text(ev.title) || slug,
        teacher_name: meta ? meta.teacher_name : text(ev.teacher_name),
        school: meta ? meta.school : text(ev.school),
        district: meta ? meta.district : text(ev.district),
        judges: totals.length,
        final_score
      });
    }
  }
  results.sort((a, b) => b.final_score - a.final_score || a.title.localeCompare(b.title, "ta"));
  results.forEach((r, i) => { r.rank = i + 1; });
  writeFileSync(LEADERBOARD_FILE, JSON.stringify(results, null, 2) + "\n", "utf8");
  console.log(`leaderboard: ${results.length} evaluated submission(s) -> ${LEADERBOARD_FILE}`);
}

const manifest = buildManifest();
buildLeaderboard(manifest);
