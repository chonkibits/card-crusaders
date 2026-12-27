// Put the released source on GitHub: `npm run push-source` (add `-- --dry-run` to look first).
//
// Copies master's files onto the remote's main branch as one new commit under a
// throwaway identity. The local history (old unlicensed art, commit emails)
// never leaves this machine.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BRANCH = "main";
const RELEASE_BRANCH = "master";
const dryRun = process.argv.includes("--dry-run");

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

const version = git(root, "rev-parse", "--short", RELEASE_BRANCH);
const remote = git(root, "remote", "get-url", "origin");
const work = mkdtempSync(join(tmpdir(), "card-crusaders-source-"));
const copy = join(work, "repo");

try {
  // continue the public branch if it's there, so each release adds one commit
  if (git(root, "ls-remote", "--heads", remote, BRANCH)) {
    git(work, "clone", "--quiet", "--depth=1", `--branch=${BRANCH}`, remote, copy);
    for (const f of readdirSync(copy)) if (f !== ".git") rmSync(join(copy, f), { recursive: true });
  } else {
    mkdirSync(copy);
    git(copy, "init", "--quiet", `--initial-branch=${BRANCH}`);
  }
  git(copy, "config", "core.autocrlf", "false");
  git(copy, "config", "user.name", "Card Crusaders");
  git(copy, "config", "user.email", "deploy@card-crusaders.invalid");

  git(root, "archive", "--format=tar", `--output=${join(work, "source.tar")}`, RELEASE_BRANCH);
  execFileSync("tar", ["-xf", "../source.tar"], { cwd: copy, stdio: "inherit" });

  // the desktop app's id carries its maker's name; use the GitHub account in public
  const conf = join(copy, "src-tauri", "tauri.conf.json");
  const text = readFileSync(conf, "utf8");
  writeFileSync(conf, text.replace(/"identifier": "[^"]+"/, '"identifier": "com.chonkibits.cardcrusaders"'));

  git(copy, "add", "--all");
  const personal = spawnSync("git", ["grep", "--cached", "-lIiE", "@gmail\\.com|C:[\\\\/]+Users"], { cwd: copy, encoding: "utf8" });
  if (personal.status !== 1) throw new Error(`Personal details, not pushing: ${personal.stdout || personal.stderr}`);

  if (!git(copy, "status", "--porcelain")) {
    console.log(`${BRANCH} already matches ${version}.`);
  } else {
    git(copy, "commit", "--quiet", "--message", `Release ${version}`);
    if (dryRun) console.log(git(copy, "show", "--stat", "--format=%h %an <%ae> %s", "HEAD"));
    else {
      git(copy, "push", "--quiet", remote, BRANCH);
      console.log(`Pushed the source of ${version} to ${BRANCH}.`);
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
