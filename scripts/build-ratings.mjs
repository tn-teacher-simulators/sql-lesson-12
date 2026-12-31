// Fetches open GitHub issues starting with "[மதிப்பீடு]" (teacher peer ratings),
// validates and aggregates them, then writes ratings.json + leaderboard.json.
//
// Usage:
//   node scripts/build-ratings.mjs
//   node scripts/build-ratings.mjs --issues-file path/to/issues.json   (offline/local tests)
//   node scripts/build-ratings.mjs --repo owner/name
//
// Env (GitHub Actions): GITHUB_TOKEN (optional for public repos), GITHUB_REPOSITORY
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import {
  aggregateRatings,
  buildLeaderboard,
  buildRatingsFile,
  listSubmissions
} from "./lib/peerreview.mjs";

const RATINGS_FILE = "ratings.json";
const LEADERBOARD_FILE = "leaderboard.json";
const PRIZES_FILE = "prizes.json";

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : "";
}

function readPrizes() {
  const fallback = { minRatings: 1, places: undefined, raw: {} };
  if (!existsSync(PRIZES_FILE)) return fallback;
  try {
    const raw = JSON.parse(readFileSync(PRIZES_FILE, "utf8"));
    const minRatings = Number.isInteger(raw.min_ratings) && raw.min_ratings > 0 ? raw.min_ratings : 1;
    return { minRatings, places: Array.isArray(raw.places) ? raw.places : undefined, raw };
  } catch (e) {
    console.warn(`⚠ prizes.json படிக்க முடியவில்லை — இயல்புநிலை மதிப்புகள் பயன்படுத்தப்படும் (${e.message})`);
    return fallback;
  }
}

function inferRepo() {
  if (argValue("--repo")) return argValue("--repo");
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  try {
    const url = execSync("git remote get-url origin", { encoding: "utf8" }).trim();
    const m = url.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/i);
    if (m) return `${m[1]}/${m[2]}`;
  } catch { /* ignore */ }
  return "";
}

async function fetchOpenIssues(repo, token) {
  if (!repo) throw new Error("repository தெரியவில்லை (GITHUB_REPOSITORY அல்லது --repo)");
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "tn-teacher-simulators"
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const url = `https://api.github.com/repos/${repo}/issues?state=open&per_page=100&page=${page}`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`GitHub API ${res.status} ${res.statusText}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("GitHub API returned unexpected response");
    all.push(...data);
    if (data.length < 100) break;
  }
  return all.filter((i) => !i.pull_request);
}

function readIssuesFile(path) {
  const parsed = JSON.parse(readFileSync(path, "utf8"));
  const list = Array.isArray(parsed) ? parsed : (parsed.issues || []);
  if (!Array.isArray(list)) throw new Error("issues-file array ஆக இருக்க வேண்டும்");
  return list.filter((i) => i && !i.pull_request);
}

function loadPreviousAggregate() {
  if (!existsSync(RATINGS_FILE)) return null;
  try {
    const prev = JSON.parse(readFileSync(RATINGS_FILE, "utf8"));
    if (prev && prev.submissions && typeof prev.submissions === "object") {
      return { submissions: prev.submissions, invalid: Array.isArray(prev.invalid) ? prev.invalid : [] };
    }
  } catch { /* ignore */ }
  return null;
}

const submissions = listSubmissions(process.cwd());
const prizes = readPrizes();
const issuesFile = argValue("--issues-file");

let issues = null;
let source = "";
if (issuesFile) {
  issues = readIssuesFile(issuesFile);
  source = `file:${issuesFile}`;
} else {
  const repo = inferRepo();
  try {
    issues = await fetchOpenIssues(repo, process.env.GITHUB_TOKEN || "");
    source = `github:${repo}`;
  } catch (e) {
    console.warn(`⚠ GitHub issues ஏற்ற முடியவில்லை (${e.message}).`);
    const prev = loadPreviousAggregate();
    if (prev) {
      console.warn(`↩ முந்தைய ${RATINGS_FILE}-ஐப் பயன்படுத்துகிறேன்.`);
      const leaderboard = buildLeaderboard(submissions, prev, {
        minRatings: prizes.minRatings,
        places: prizes.places
      });
      writeFileSync(LEADERBOARD_FILE, JSON.stringify(leaderboard, null, 2) + "\n", "utf8");
      console.log(`leaderboard (cached): ${leaderboard.length} ranked -> ${LEADERBOARD_FILE}`);
    } else {
      const empty = { submissions: {}, invalid: [] };
      writeFileSync(RATINGS_FILE, JSON.stringify(buildRatingsFile(empty), null, 2) + "\n", "utf8");
      writeFileSync(LEADERBOARD_FILE, "[]\n", "utf8");
      console.log(`ratings: 0 (no issues source) -> ${RATINGS_FILE}`);
    }
    process.exit(0);
  }
}

const aggregate = aggregateRatings(issues, submissions);
const ratingsFile = buildRatingsFile(aggregate);
const leaderboard = buildLeaderboard(submissions, aggregate, {
  minRatings: prizes.minRatings,
  places: prizes.places
});

writeFileSync(RATINGS_FILE, JSON.stringify(ratingsFile, null, 2) + "\n", "utf8");
writeFileSync(LEADERBOARD_FILE, JSON.stringify(leaderboard, null, 2) + "\n", "utf8");

const validRatings = Object.values(aggregate.submissions).reduce((n, s) => n + s.count, 0);
const winners = leaderboard.filter((r) => r.prize);
console.log(
  `issues source: ${source} | open rating issues scanned: ${issues.length} | valid ratings: ${validRatings} | rated simulations: ${Object.keys(aggregate.submissions).length} | invalid: ${aggregate.invalid.length}`
);
console.log(`ratings -> ${RATINGS_FILE} | leaderboard: ${leaderboard.length} ranked, ${winners.length} prize winner(s) -> ${LEADERBOARD_FILE}`);
