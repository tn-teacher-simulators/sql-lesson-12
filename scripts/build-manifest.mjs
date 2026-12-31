// Builds submissions-manifest.json from submissions/*/*/info.json.
// Run from the repository root:  node scripts/build-manifest.mjs
// (Leaderboard + ratings are built separately by scripts/build-ratings.mjs from peer-review issues.)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const SUBMISSIONS_DIR = "submissions";
const MANIFEST_FILE = "submissions-manifest.json";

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
    github_username: text(info.github_username).slice(0, 39),
    summary: text(info.summary).slice(0, 400)
  });
}
items.sort((a, b) => a.title.localeCompare(b.title, "ta"));
writeFileSync(MANIFEST_FILE, JSON.stringify(items, null, 2) + "\n", "utf8");
console.log(`manifest: ${items.length} submission(s) -> ${MANIFEST_FILE}`);
