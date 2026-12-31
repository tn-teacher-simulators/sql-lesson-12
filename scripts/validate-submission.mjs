// Validates submissions before merge.
// Usage:
//   node scripts/validate-submission.mjs --all
//   node scripts/validate-submission.mjs --changed origin/main
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, relative, sep } from "node:path";

const SUBMISSIONS_DIR = "submissions";
const MAX_HTML = 5 * 1024 * 1024;     // 5 MB
const MAX_FOLDER = 15 * 1024 * 1024;  // 15 MB
const MAX_SINGLE = 8 * 1024 * 1024;   // 8 MB
const FOLDER_RE = /^[a-z0-9][a-z0-9-]{2,59}$/;

const REQUIRED_TEXT = ["title", "topic", "subtopic", "class", "teacher_name", "school", "district", "language", "summary", "github_username"];
const MAX_LEN = { title: 140, topic: 40, subtopic: 60, class: 10, teacher_name: 80, designation: 80, school: 120, district: 60, language: 20, summary: 400, credits: 300, github_username: 39 };
const REQUIRED_TRUE = ["original_work", "license_agreed"];
// GitHub username: letters/digits/hyphens, starts & ends alphanumeric, max 39; placeholder rejected.
const GITHUB_USERNAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const PLACEHOLDER_USERNAMES = new Set(["your-github-username", "உங்கள்-github-பயனர்-பெயர்"]);

const EXTERNAL_PATTERNS = [
  { re: /<script[^>]+\bsrc\s*=\s*["'](?:\/\/|https?:\/\/)/i, msg: "external <script src>" },
  { re: /<link[^>]+\bhref\s*=\s*["'](?:\/\/|https?:\/\/)/i, msg: "external <link href>" },
  { re: /@import\s+(?:url\()?\s*["']?(?:\/\/|https?:\/\/)/i, msg: "external CSS @import" },
  { re: /\bfetch\s*\(\s*["'`](?:\/\/|https?:\/\/)/i, msg: "fetch() to external URL" },
  { re: /\bimportScripts\s*\(\s*["'](?:\/\/|https?:\/\/)/i, msg: "importScripts() external" },
  { re: /\bfrom\s+["'](?:\/\/|https?:\/\/)/i, msg: "external module import" },
  { re: /\.open\s*\(\s*["'][A-Z]+["']\s*,\s*["'](?:\/\/|https?:\/\/)/i, msg: "XHR to external URL" }
];

function walkFiles(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, acc);
    else if (e.isFile()) acc.push(p);
  }
  return acc;
}

function listSubmissionDirs() {
  const found = [];
  const walk = (dir) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const hasHtml = entries.some((e) => e.isFile() && e.name === "index.html");
    const hasInfo = entries.some((e) => e.isFile() && e.name === "info.json");
    if (hasHtml || hasInfo) { found.push(dir); return; }
    for (const e of entries) {
      if (e.isDirectory() && !e.name.startsWith(".")) walk(join(dir, e.name));
    }
  };
  if (existsSync(SUBMISSIONS_DIR)) walk(SUBMISSIONS_DIR);
  return found;
}

function changedSubmissionDirs(base) {
  let out = "";
  try { out = execSync(`git diff --name-only ${base}...HEAD`, { encoding: "utf8" }); }
  catch (e) { console.error(`git diff failed (${base}); falling back to --all`); return listSubmissionDirs(); }
  const dirs = new Set();
  for (const line of out.split(/\r?\n/)) {
    const m = line.trim().match(/^submissions\/[^/]+\/([^/]+)\//);
    if (m) dirs.add(`submissions/${line.trim().split("/")[1]}/${m[1]}`);
  }
  return [...dirs].filter((d) => existsSync(d)).sort();
}

function validate(dir) {
  const errors = [];
  const name = dir.split(/[\\/]/).pop();
  if (!FOLDER_RE.test(name)) errors.push(`Folder பெயர் "${name}" சரியில்லை — lowercase a-z, 0-9, hyphen மட்டும் (3–60 எழுத்துகள்).`);

  const htmlPath = join(dir, "index.html");
  const infoPath = join(dir, "info.json");
  if (!existsSync(htmlPath)) errors.push("index.html இல்லை.");
  if (!existsSync(infoPath)) errors.push("info.json இல்லை.");
  if (!existsSync(htmlPath) || !existsSync(infoPath)) return errors;

  // info.json
  let info = null;
  try { info = JSON.parse(readFileSync(infoPath, "utf8")); }
  catch (e) { errors.push(`info.json சரியான JSON இல்லை: ${e.message}`); }
  if (info) {
    for (const k of REQUIRED_TEXT) {
      const v = info[k];
      if (typeof v !== "string" || !v.trim()) errors.push(`info.json: "${k}" field காலியாக/தவறாக உள்ளது.`);
      else if (MAX_LEN[k] && v.trim().length > MAX_LEN[k]) errors.push(`info.json: "${k}" மிக நீளமாக உள்ளது (அதிகபட்சம் ${MAX_LEN[k]}).`);
    }
    for (const k of Object.keys(MAX_LEN)) {
      if (typeof info[k] === "string" && info[k].trim().length > MAX_LEN[k]) errors.push(`info.json: "${k}" மிக நீளமாக உள்ளது (அதிகபட்சம் ${MAX_LEN[k]}).`);
    }
    if (typeof info.class !== "string" && typeof info.class !== "number") errors.push('info.json: "class" string அல்லது number ஆக இருக்க வேண்டும்.');
    if (typeof info.offline_ready !== "boolean") errors.push('info.json: "offline_ready" true/false ஆக இருக்க வேண்டும்.');
    for (const k of REQUIRED_TRUE) {
      if (info[k] !== true) errors.push(`info.json: "${k}": true என்று உறுதிப்படுத்த வேண்டும்.`);
    }
    const gh = typeof info.github_username === "string" ? info.github_username.trim() : "";
    if (gh && (PLACEHOLDER_USERNAMES.has(gh.toLowerCase()) || !GITHUB_USERNAME_RE.test(gh))) {
      errors.push('info.json: "github_username" சரியான GitHub பயனர் பெயராக இருக்க வேண்டும் (எ.கா. pmk2k7; placeholder வேண்டாம்). ஆசிரியர் மதிப்பீடு அமைப்புக்கு இது அவசியம்.');
    }
    if (info.related_topics !== undefined && !Array.isArray(info.related_topics)) errors.push('info.json: "related_topics" array ஆக இருக்க வேண்டும்.');
  }

  // sizes
  const files = walkFiles(dir);
  let total = 0;
  for (const f of files) {
    const size = statSync(f).size;
    total += size;
    if (size > MAX_SINGLE) errors.push(`${relative(dir, f)} கோப்பு மிகப் பெரியது (${(size / 1048576).toFixed(1)} MB > 8 MB).`);
    if (/\.html?$/i.test(f) && size > MAX_HTML) errors.push(`${relative(dir, f)} 5 MB-க்குள் இருக்க வேண்டும்.`);
  }
  if (total > MAX_FOLDER) errors.push(`Folder மொத்த அளவு ${(total / 1048576).toFixed(1)} MB — 15 MB-க்குள் இருக்க வேண்டும்.`);

  // offline check on all html/css/js
  for (const f of files) {
    if (!/\.(html?|css|js|mjs)$/i.test(f)) continue;
    const src = readFileSync(f, "utf8");
    for (const p of EXTERNAL_PATTERNS) {
      if (p.re.test(src)) errors.push(`${relative(dir, f)}: ${p.msg} உள்ளது — offline-ல் இயங்க வேண்டும் (வெளிப்புற CDN/API கூடாது).`);
    }
  }
  return errors;
}

const args = process.argv.slice(2);
let dirs;
if (args[0] === "--changed" && args[1]) dirs = changedSubmissionDirs(args[1]);
else dirs = listSubmissionDirs();

if (!dirs.length) {
  console.log("சரிபார்க்க submission folders எதுவும் இல்லை.");
  process.exit(0);
}

let failed = 0;
for (const dir of dirs) {
  const errors = validate(dir);
  if (errors.length) {
    failed++;
    console.error(`\n❌ ${dir}`);
    for (const e of errors) console.error(`   - ${e}`);
  } else {
    console.log(`✅ ${dir}`);
  }
}
if (failed) {
  console.error(`\n${failed} folder(s) சரிபார்ப்பில் தோல்வி. மேலே உள்ள பிழைகளைச் சரிசெய்யவும்.`);
  process.exit(1);
}
console.log(`\nஅனைத்தும் சரி (${dirs.length} folder).`);
