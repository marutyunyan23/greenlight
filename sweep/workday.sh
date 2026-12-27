#!/bin/bash
# Run by a Claude cloud task each morning. Checks only the companies that refuse GitHub's servers (Workday and Netflix),
# and saves them on their own branch. That push starts the GitHub update, which publishes the site.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p site/data
git fetch -q --depth 1 origin data
git show FETCH_HEAD:jobs.json > site/data/jobs.json

# The cloud allows ten minutes, so stop asking after seven and save what we have.
SWEEP_SECONDS=420 ONLY_CLOUD=1 node sweep/sweep.mjs
node -e '
const fs = require("fs"), d = JSON.parse(fs.readFileSync("site/data/jobs.json"));
const wd = new Set(JSON.parse(fs.readFileSync("companies.json")).companies.filter(c => c.ats === "workday" || c.cloud).map(c => c.name));
const companies = d.companies.filter(c => wd.has(c.name) && c.ok && Date.now() - new Date(c.checked) < 36e5);
if (!companies.length) { console.error("No company could be read, so nothing was saved."); process.exit(1); }
const ok = new Set(companies.map(c => c.name));
fs.writeFileSync("workday.json", JSON.stringify({ companies, jobs: d.jobs.filter(j => ok.has(j.company)) }));
console.log(`Read ${companies.length} of ${wd.size} companies.`);'

git add -f workday.json
tree=$(git write-tree)
commit=$(git -c user.name=greenlight -c user.email=greenlight@users.noreply.github.com commit-tree "$tree" -p HEAD -m 'Latest cloud jobs')
git reset -q workday.json
git push -q --force origin "${commit}:refs/heads/claude/workday-jobs"
echo "Saved to claude/workday-jobs."
