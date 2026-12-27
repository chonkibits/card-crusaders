// Publish the built game to GitHub Pages: `npm run deploy`.
//
// Pushes only dist/ to the remote's gh-pages branch, as a single fresh commit
// from a throwaway repo. Source, git history and the author's email stay local.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const BRANCH = "gh-pages";
const RELEASE_BRANCH = "master";

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

if (!existsSync(join(dist, "index.html"))) {
  console.error("No build in dist/. Use `npm run deploy`, which builds first.");
  process.exit(1);
}

// dev and claude-work can hold unbalanced features and uncleared assets.
const current = git(root, "branch", "--show-current");
if (current !== RELEASE_BRANCH) {
  console.error(`On "${current || "detached HEAD"}". Only ${RELEASE_BRANCH} can be deployed.`);
  process.exit(1);
}

let remote;
try {
  remote = git(root, "remote", "get-url", "origin");
} catch {
  console.error("No `origin` remote. Add the GitHub repo first: git remote add origin <url>");
  process.exit(1);
}

const version = git(root, "describe", "--always", "--dirty");
const site = mkdtempSync(join(tmpdir(), "card-crusaders-pages-"));

try {
  cpSync(dist, site, { recursive: true });
  writeFileSync(join(site, ".nojekyll"), ""); // serve files as-is, skip Jekyll

  git(site, "init", "--quiet", `--initial-branch=${BRANCH}`);
  git(site, "config", "core.autocrlf", "false");
  git(site, "config", "user.name", "Card Crusaders");
  git(site, "config", "user.email", "deploy@card-crusaders.invalid");
  git(site, "add", "--all");
  git(site, "commit", "--quiet", "--message", `Deploy ${version}`);
  git(site, "push", "--quiet", "--force", remote, BRANCH);
  console.log(`Deployed ${version} to ${BRANCH}.`);
} finally {
  rmSync(site, { recursive: true, force: true });
}
