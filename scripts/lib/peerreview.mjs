// Shared peer-review logic: submissions listing, rating issue parsing, validation,
// aggregation and leaderboard/prize building. Used by build-ratings.mjs and rating-feedback.mjs.
//
// How peer review works:
//  - A teacher opens a GitHub Issue titled "[மதிப்பீடு] ..." with body lines:
//        simulation: submissions/<topic>/<folder>/
//        clarity: 1-5
//        functioning: 1-5
//        design: 1-5
//        innovation: 1-5
//        offline: 1-5
//        comment: ...
//  - The rater must be a teacher who has a merged submission in this repository
//    (info.json github_username matches the issue author login).
//  - A teacher cannot rate their own simulation.
//  - Latest open rating issue per (rater, simulation) counts; closing the issue withdraws it.
//  - Each 1-5 rating is converted to the 100-point rubric and averaged across raters.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const CRITERIA = [
  { key: "clarity", label: "கல்வித் தெளிவு", max: 30 },
  { key: "functioning", label: "இயங்குதன்மை", max: 25 },
  { key: "design", label: "வடிவமைப்பு & மொழி", max: 20 },
  { key: "innovation", label: "புதுமை", max: 15 },
  { key: "offline", label: "இணையச் சார்பின்மை", max: 10 }
];

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const RATING_TITLE_PREFIX = "[மதிப்பீடு]";
export const RATING_LABEL = "rating";
export const PLACEHOLDER_USERNAMES = new Set(["", "your-github-username", "உங்கள்-github-பயனர்-பெயர்"]);
const FIELD_KEYS = ["simulation", "clarity", "functioning", "design", "innovation", "offline", "comment"];

export const DEFAULT_PLACES = [
  { rank: 1, medal: "🥇", label: "முதலிடம்", prize: "முதலிடப் பரிசு" },
  { rank: 2, medal: "🥈", label: "இரண்டாமிடம்", prize: "இரண்டாமிடப் பரிசு" },
  { rank: 3, medal: "🥉", label: "மூன்றாமிடம்", prize: "மூன்றாமிடப் பரிசு" }
];

export function text(v) {
  return typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

export function listSubmissions(root = process.cwd()) {
  const base = join(root, "submissions");
  const out = [];
  if (!existsSync(base)) return out;
  for (const topic of readdirSync(base, { withFileTypes: true })) {
    if (!topic.isDirectory() || topic.name.startsWith(".")) continue;
    const topicDir = join(base, topic.name);
    for (const sub of readdirSync(topicDir, { withFileTypes: true })) {
      if (!sub.isDirectory() || sub.name.startsWith(".")) continue;
      const dir = join(topicDir, sub.name);
      const infoPath = join(dir, "info.json");
      const htmlPath = join(dir, "index.html");
      if (!existsSync(infoPath) || !existsSync(htmlPath)) continue;
      let info;
      try { info = JSON.parse(readFileSync(infoPath, "utf8")); } catch { continue; }
      out.push({
        slug: `submissions/${topic.name}/${sub.name}/`,
        dir,
        title: text(info.title),
        topic: text(info.topic),
        subtopic: text(info.subtopic),
        class: text(info.class),
        teacher_name: text(info.teacher_name),
        school: text(info.school),
        district: text(info.district),
        language: text(info.language),
        summary: text(info.summary),
        offline_ready: info.offline_ready === true,
        github_username: text(info.github_username).toLowerCase()
      });
    }
  }
  out.sort((a, b) => a.title.localeCompare(b.title, "ta"));
  return out;
}

export function isRatingIssue(issue) {
  const title = text(issue?.title);
  const labels = Array.isArray(issue?.labels)
    ? issue.labels.map((l) => (typeof l === "string" ? l : l?.name))
    : [];
  return title.startsWith(RATING_TITLE_PREFIX) || labels.includes(RATING_LABEL);
}

export function parseRatingBody(body) {
  const raw = {};
  for (const line of String(body || "").split(/\r?\n/)) {
    const m = line.match(/^\s*([a-z_]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (FIELD_KEYS.includes(key)) raw[key] = m[2].trim();
  }
  return raw;
}

export function weightedScore(scores) {
  let total = 0;
  for (const c of CRITERIA) total += (Number(scores[c.key]) / RATING_MAX) * c.max;
  return round1(total);
}

export function teacherSet(submissions) {
  return new Set(
    (submissions || [])
      .map((s) => text(s.github_username).toLowerCase())
      .filter((u) => !PLACEHOLDER_USERNAMES.has(u))
  );
}

// Returns { ratingIssue: boolean, ok, reason?, slug?, login?, scores?, comment?, score?, sub? }
export function validateRating(issue, submissions) {
  if (!isRatingIssue(issue)) return { ratingIssue: false, ok: false, reason: "not a rating issue" };
  const bySlug = new Map(submissions.map((s) => [s.slug, s]));
  const login = text(issue?.user?.login).toLowerCase();
  const raw = parseRatingBody(issue?.body);

  // simulation slug
  let slug = text(raw.simulation);
  if (slug && !slug.endsWith("/")) slug += "/";
  if (!slug || !bySlug.has(slug)) {
    return {
      ratingIssue: true, ok: false, login, slug,
      reason: "`simulation:` வரியில் உள்ள சிம்முலேட்டர் பாதை தவறாக உள்ளது (அல்லது அந்த சிம்முலேட்டர் gallery-யில் இல்லை). Gallery card-ல் உள்ள ⭐ மதிப்பிடு பொத்தானைப் பயன்படுத்திப் புதிய Issue தொடங்குவது எளிதான வழி. `simulation:` வரியை மாற்ற வேண்டாம்."
    };
  }

  // scores (1-5 for every criterion)
  const scores = {};
  const bad = [];
  for (const c of CRITERIA) {
    const rawVal = raw[c.key];
    const v = rawVal === undefined || rawVal === "" ? NaN : Number(rawVal);
    if (!Number.isFinite(v) || v < RATING_MIN || v > RATING_MAX) bad.push(c.key);
    else scores[c.key] = v;
  }
  if (bad.length) {
    return {
      ratingIssue: true, ok: false, login, slug,
      reason: `இந்த அளவுகோல்களுக்கு 1–5 எண் மதிப்பு சரியாக இல்லை: ${bad.join(", ")}. ஒவ்வொன்றும் 1 முதல் 5 வரை (தசமம் வேண்டுமானால் 4.5 போல) இருக்க வேண்டும்.`
    };
  }

  if (!login) {
    return { ratingIssue: true, ok: false, login, slug, scores, reason: "GitHub பயனர் கணக்கு அடையாளம் கிடைக்கவில்லை." };
  }

  // rater must be a teacher with a merged submission in THIS repository (this lesson)
  const teachers = teacherSet(submissions);
  if (!teachers.has(login)) {
    return {
      ratingIssue: true, ok: false, login, slug, scores,
      reason: `\`${login}\` என்ற GitHub கணக்கு இந்தப் பாடத்தில் (இந்த repository-யில்) சிம்முலேட்டர் சமர்ப்பித்த ஆசிரியராக இல்லை. ஆசிரியர் மதிப்பீடு கொடுக்க, முதலில் ஒரு சிம்முலேட்டரைச் சமர்ப்பித்து merge செய்ய வேண்டும் — உங்கள் folder-ன் \`info.json\`-ல் உள்ள \`github_username\` உங்கள் GitHub பயனர் பெயருடன் (அதே எழுத்து வடிவில், case பொருட்படுத்தப்படாது) இருக்க வேண்டும்.`
    };
  }

  // no self-rating
  const sub = bySlug.get(slug);
  if (sub.github_username === login) {
    return {
      ratingIssue: true, ok: false, login, slug, scores, sub,
      reason: "சொந்த சிம்முலேட்டரைத் தானே மதிப்பிட முடியாது — **மற்ற ஆசிரியர்களின்** மதிப்பீடு மட்டுமே எடுத்துக்கொள்ளப்படும்."
    };
  }

  return {
    ratingIssue: true, ok: true, login, slug, scores,
    comment: text(raw.comment).slice(0, 1000),
    score: weightedScore(scores), sub
  };
}

// Aggregate open rating issues (array of GitHub issue objects) for the given submissions.
// Closed issues are treated as withdrawn ratings and silently skipped.
// Latest issue per (teacher login, simulation) counts; older duplicates are reported as superseded.
export function aggregateRatings(issues, submissions) {
  const bySlug = new Map(submissions.map((s) => [s.slug, s]));
  const invalid = [];
  const candidates = [];

  for (const issue of issues || []) {
    if (!issue || issue.pull_request) continue;
    if (!isRatingIssue(issue)) continue;
    if (issue.state && issue.state !== "open") continue; // closed = withdrawn
    const res = validateRating(issue, submissions);
    if (!res.ok) {
      invalid.push({
        issue_number: issue.number ?? null,
        issue_url: issue.html_url || "",
        login: res.login || text(issue.user?.login),
        reason: res.reason || "invalid"
      });
      continue;
    }
    candidates.push({
      ...res,
      issue_number: issue.number ?? null,
      issue_url: issue.html_url || "",
      updated_at: issue.updated_at || issue.created_at || "",
      created_at: issue.created_at || ""
    });
  }

  // Deduplicate: latest issue per (slug, login)
  const latest = new Map();
  for (const c of candidates) {
    const key = `${c.slug}::${c.login}`;
    const prev = latest.get(key);
    if (!prev) { latest.set(key, c); continue; }
    const a = Date.parse(c.updated_at) || 0;
    const b = Date.parse(prev.updated_at) || 0;
    if (a >= b) {
      invalid.push({
        issue_number: prev.issue_number, issue_url: prev.issue_url, login: prev.login,
        reason: "ஒரே ஆசிரியரின் பழைய மதிப்பீடு — சமீபத்திய Issue மட்டுமே எடுத்துக்கொள்ளப்படுகிறது."
      });
      latest.set(key, c);
    } else {
      invalid.push({
        issue_number: c.issue_number, issue_url: c.issue_url, login: c.login,
        reason: "ஒரே ஆசிரியரின் பழைய மதிப்பீடு — சமீபத்திய Issue மட்டுமே எடுத்துக்கொள்ளப்படுகிறது."
      });
    }
  }

  const grouped = new Map();
  for (const c of latest.values()) {
    if (!grouped.has(c.slug)) grouped.set(c.slug, []);
    grouped.get(c.slug).push(c);
  }

  const out = {};
  for (const [slug, list] of grouped.entries()) {
    const sub = bySlug.get(slug);
    if (!sub) continue;
    list.sort((a, b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0));
    const criteria = {};
    for (const c of CRITERIA) {
      const avg = list.reduce((sum, r) => sum + r.scores[c.key], 0) / list.length;
      criteria[c.key] = round1(avg);
    }
    const score = round1(list.reduce((sum, r) => sum + r.score, 0) / list.length);
    out[slug] = {
      title: sub.title,
      count: list.length,
      score,
      criteria,
      ratings: list.map((r) => ({
        rater: r.login,
        score: r.score,
        criteria: r.scores,
        comment: r.comment || "",
        issue_number: r.issue_number,
        issue_url: r.issue_url,
        updated_at: r.updated_at
      }))
    };
  }

  invalid.sort((a, b) => (a.issue_number || 0) - (b.issue_number || 0));
  return { submissions: out, invalid };
}

function prizePlaces(places) {
  const list = Array.isArray(places) && places.length ? places : DEFAULT_PLACES;
  return list
    .filter((p) => p && Number.isFinite(Number(p.rank)))
    .map((p, i) => ({
      rank: Number(p.rank),
      medal: text(p.medal) || ["🥇", "🥈", "🥉"][i] || "🏅",
      label: text(p.label) || `இடம் ${p.rank}`,
      prize: text(p.prize)
    }))
    .sort((a, b) => a.rank - b.rank);
}

function teacherKey(row) {
  const login = text(row.github_username).toLowerCase();
  if (login && !PLACEHOLDER_USERNAMES.has(login)) return "gh:" + login;
  const name = text(row.teacher_name).toLowerCase();
  const school = text(row.school).toLowerCase();
  return name ? `name:${name}::${school}` : "";
}

// Builds the ranked leaderboard. Only submissions with at least one valid peer rating appear.
// Prize ranks (top places) go to distinct teachers: a teacher's best-ranked eligible simulation
// gets the prize; their other simulations remain ranked but do not consume another prize.
export function buildLeaderboard(submissions, aggregate, options = {}) {
  const minRatings = Number.isInteger(options.minRatings) && options.minRatings > 0 ? options.minRatings : 1;
  const places = prizePlaces(options.places);
  const rows = [];
  for (const s of submissions) {
    const agg = aggregate.submissions[s.slug];
    if (!agg || !agg.count) continue;
    rows.push({
      slug: s.slug,
      title: s.title,
      topic: s.topic,
      subtopic: s.subtopic,
      teacher_name: s.teacher_name,
      school: s.school,
      district: s.district,
      github_username: s.github_username,
      score: agg.score,
      final_score: agg.score,
      ratings_count: agg.count,
      criteria: agg.criteria,
      prize_eligible: agg.count >= minRatings,
      prize: null
    });
  }
  rows.sort((a, b) =>
    b.score - a.score ||
    b.ratings_count - a.ratings_count ||
    (b.criteria.clarity || 0) - (a.criteria.clarity || 0) ||
    (b.criteria.functioning || 0) - (a.criteria.functioning || 0) ||
    (b.criteria.innovation || 0) - (a.criteria.innovation || 0) ||
    a.title.localeCompare(b.title, "ta")
  );
  rows.forEach((r, i) => { r.rank = i + 1; });

  // Assign prizes to distinct teachers (their best eligible simulation only).
  const prizeWinners = new Set();
  let placeIdx = 0;
  for (const r of rows) {
    if (!r.prize_eligible || placeIdx >= places.length) continue;
    const key = teacherKey(r);
    if (!key || prizeWinners.has(key)) continue;
    const place = places[placeIdx++];
    prizeWinners.add(key);
    r.prize = { rank: place.rank, medal: place.medal, label: place.label, prize: place.prize };
  }
  return rows;
}

export function buildRatingsFile(aggregate, now = new Date()) {
  return {
    generated_at: now.toISOString(),
    scale: Object.fromEntries(CRITERIA.map((c) => [c.key, { label: c.label, max: c.max, rating: "1-5" }])),
    submissions: aggregate.submissions,
    invalid: aggregate.invalid
  };
}
