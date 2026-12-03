// Build-time: pull this repo's commit history from the GitHub API into src/content/buildlog.json.
// Static, no runtime cost. If the API fails (rate limit, offline, repo not created yet) the committed
// copy is kept, because Vercel clones are shallow and `git log` there would be incomplete.
import { readFile, writeFile } from "node:fs/promises";

const REPO = "jayden-crypto/portfolio";
const OUT = "src/content/buildlog.json";

async function main() {
  // The unauthenticated API allows 60 requests an hour: don't spend one on every local rebuild.
  try {
    const prev = JSON.parse(await readFile(OUT, "utf8"));
    if (prev.fetchedAt && Date.now() - Date.parse(prev.fetchedAt) < 15 * 60 * 1000 && !process.env.CI && !process.env.VERCEL) {
      console.log(`buildlog: fetched ${Math.round((Date.now() - Date.parse(prev.fetchedAt)) / 60000)} min ago, reusing`);
      return;
    }
  } catch {}
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "altitude-portfolio-build" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const commits = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`https://api.github.com/repos/${REPO}/commits?per_page=100&page=${page}`, { headers });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const batch = await res.json();
    for (const c of batch) {
      const message = c.commit.message.split("\n")[0];
      // The log shows the site's own changes; commits about the tooling it was built with stay in the repo only.
      if (/claude/i.test(message)) continue;
      commits.push({ sha: c.sha.slice(0, 7), date: c.commit.author.date, message });
    }
    if (batch.length < 100) break;
  }
  commits.reverse(); // oldest first
  await writeFile(OUT, JSON.stringify({ repo: `https://github.com/${REPO}`, fetchedAt: new Date().toISOString(), commits }, null, 2) + "\n");
  console.log(`buildlog: ${commits.length} commits`);
}

main().catch(async (err) => {
  try {
    await readFile(OUT);
    console.warn(`buildlog: ${err.message}; keeping committed ${OUT}`);
  } catch {
    await writeFile(OUT, JSON.stringify({ repo: `https://github.com/${REPO}`, fetchedAt: null, commits: [] }, null, 2) + "\n");
    console.warn(`buildlog: ${err.message}; wrote empty ${OUT}`);
  }
});
