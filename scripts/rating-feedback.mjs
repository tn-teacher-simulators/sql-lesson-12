// Posts/updates a single feedback comment (by github-actions bot) on a rating issue
// after build-ratings.mjs has written ratings.json. Never fails the workflow.
import { existsSync, readFileSync } from "node:fs";

const MARKER = "<!-- tn-rating-feedback -->";

const token = process.env.GITHUB_TOKEN || "";
const repo = process.env.GITHUB_REPOSITORY || "";
const eventPath = process.env.GITHUB_EVENT_PATH || "";

function text(v) {
  return typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
}

async function api(method, path, body) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "tn-teacher-simulators",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const t = await res.text();
  let data = null;
  try { data = t ? JSON.parse(t) : null; } catch { data = t; }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${typeof data === "string" ? data : JSON.stringify(data)}`);
  return data;
}

async function main() {
  if (!token || !repo || !eventPath || !existsSync(eventPath)) {
    console.log("rating-feedback: event context இல்லை — skip");
    return;
  }
  const event = JSON.parse(readFileSync(eventPath, "utf8"));
  const issue = event.issue;
  if (!issue || !issue.number || issue.pull_request) return;
  const title = text(issue.title);
  if (!title.startsWith("[மதிப்பீடு]")) return;
  if (issue.state && issue.state !== "open") return;

  if (!existsSync("ratings.json")) {
    console.log("rating-feedback: ratings.json இல்லை — skip");
    return;
  }
  const ratings = JSON.parse(readFileSync("ratings.json", "utf8"));
  const num = issue.number;

  let comment = "";
  const invalid = (ratings.invalid || []).find((x) => x.issue_number === num);
  if (invalid) {
    comment = [
      MARKER,
      "### ⚠️ மதிப்பீடு ஏற்கப்படவில்லை",
      "",
      invalid.reason || "மதிப்பீடு சரியில்லை.",
      "",
      "**எப்படிச் சரிசெய்வது?** Gallery-யில் சிம்முலேட்டர் card-ல் உள்ள **⭐ மதிப்பிடு** பொத்தானைப் பயன்படுத்தித் தேவையான மதிப்பெண்களுடன் புதிய Issue தொடங்கவும் (அல்லது இந்த Issue-ஐ edit செய்து `simulation:` வரி மற்றும் அளவுகோல் மதிப்பெண்களைச் சரிசெய்யவும்).",
      "",
      "விதிகள் & அளவுகோல்கள்: [EVALUATION.md](../blob/main/EVALUATION.md)"
    ].join("\n");
  } else {
    let found = null;
    let slug = "";
    for (const [s, agg] of Object.entries(ratings.submissions || {})) {
      const r = (agg.ratings || []).find((x) => x.issue_number === num);
      if (r) { found = r; slug = s; break; }
    }
    if (!found) {
      console.log(`rating-feedback: issue #${num} ratings.json-ல் இல்லை — skip`);
      return;
    }
    const titleText = ratings.submissions[slug]?.title || "";
    comment = [
      MARKER,
      "### ✅ மதிப்பீடு ஏற்கப்பட்டது",
      "",
      `**${titleText}** சிம்முலேட்டருக்கு \`${found.rater}\` அவர்களின் மதிப்பீடு சேமிக்கப்பட்டது.`,
      "",
      `- மொத்த மதிப்பெண்: **${Number(found.score).toFixed(1)} / 100** (${Object.entries(found.criteria).map(([k, v]) => `${k}: ${v}/5`).join(" · ")})`,
      "- Gallery-யின் **🏆 மதிப்பீடு & பரிசு** tab-ல் தரவரிசை 1–2 நிமிடத்தில் புதுப்பிக்கப்படும்.",
      "",
      "> மதிப்பீட்டை மாற்ற இந்த Issue-ஐ **edit** செய்யவும்; திரும்பப் பெற Issue-ஐ **close** செய்யவும். சொந்த சிம்முலேட்டரை மதிப்பிட முடியாது.",
      "",
      "விதிகள்: [EVALUATION.md](../blob/main/EVALUATION.md)"
    ].join("\n");
  }

  const comments = await api("GET", `/repos/${repo}/issues/${num}/comments?per_page=100`);
  const existing = Array.isArray(comments)
    ? comments.find((c) => c && c.user && c.user.type === "Bot" && text(c.body).includes(MARKER))
    : null;
  if (existing) {
    if (text(existing.body) === text(comment)) {
      console.log("rating-feedback: ஏற்கனவே சரியான comment உள்ளது — skip");
      return;
    }
    await api("PATCH", `/repos/${repo}/issues/comments/${existing.id}`, { body: comment });
    console.log(`rating-feedback: comment updated on #${num}`);
  } else {
    await api("POST", `/repos/${repo}/issues/${num}/comments`, { body: comment });
    console.log(`rating-feedback: comment posted on #${num}`);
  }
}

main().catch((e) => {
  console.warn("rating-feedback skipped (non-fatal): " + e.message);
});
