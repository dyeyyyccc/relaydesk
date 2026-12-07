/*
 * Docs drift check: README.md must keep up with the code.
 * Fails when the code reads an env var the README reference doesn't list, when an npm script
 * is missing from the README, or when a relative link or #anchor in README.md or llms.txt is broken.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const ROOT = path.join(__dirname, "..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const README = read("README.md");
const REPO_BLOB = "https://github.com/dyeyyyccc/relaydesk/blob/main/";
const REPO_RAW = "https://raw.githubusercontent.com/dyeyyyccc/relaydesk/main/";

function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const rel = path.join(dir, name);
    if (statSync(path.join(ROOT, rel)).isDirectory()) return sourceFiles(rel);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [rel] : [];
  });
}

/** Every NAME in `process.env.NAME` or `env.NAME` outside tests. */
function envVarsReadByCode(): Set<string> {
  const names = new Set<string>();
  for (const file of ["src", "scripts", "eval"].flatMap(sourceFiles)) {
    for (const m of read(file).matchAll(/\benv\.([A-Z][A-Z0-9_]+)/g)) names.add(m[1]);
  }
  return names;
}

/** The text of the README's "Environment variables" section. */
function envReference(): string {
  const start = README.indexOf("### Environment variables");
  assert.ok(start >= 0, "README has no Environment variables section");
  const end = README.indexOf("\n### ", start + 1);
  return README.slice(start, end);
}

/** GitHub's heading anchors: lowercase, punctuation dropped, spaces to hyphens, repeats numbered. */
function anchors(markdown: string): Set<string> {
  const seen = new Map<string, number>();
  const out = new Set<string>();
  for (const line of withoutCode(markdown).split("\n")) {
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (!heading) continue;
    const base = heading[1]
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  return out;
}

function withoutCode(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
}

function links(markdown: string): string[] {
  return [...withoutCode(markdown).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
}

/** Problems with one link written in `from`; external links other than this repo's are skipped. */
function checkLink(from: string, target: string): string | null {
  let local = target;
  if (target.startsWith(REPO_BLOB)) local = target.slice(REPO_BLOB.length);
  else if (target.startsWith(REPO_RAW)) local = target.slice(REPO_RAW.length);
  else if (/^[a-z]+:/i.test(target)) return null;
  else local = path.join(path.dirname(from), target);
  const [file, anchor] = local.split("#");
  const doc = file || from;
  if (!existsSync(path.join(ROOT, doc))) return `${from}: ${target} (no file ${doc})`;
  if (anchor && doc.endsWith(".md") && !anchors(read(doc)).has(anchor)) {
    return `${from}: ${target} (no heading for #${anchor} in ${doc})`;
  }
  return null;
}

describe("README reference", () => {
  it("lists every environment variable the code reads", () => {
    const reference = envReference();
    const missing = [...envVarsReadByCode()].filter((name) => !reference.includes(`\`${name}\``));
    assert.deepEqual(missing, [], "add these to README.md → Environment variables");
  });

  it("lists every variable in .env.example", () => {
    const reference = envReference();
    const inExample = [...read(".env.example").matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]);
    const missing = [...new Set(inExample)].filter((name) => !reference.includes(`\`${name}\``));
    assert.deepEqual(missing, [], "add these to README.md → Environment variables");
  });

  it("lists every npm script", () => {
    const scripts = Object.keys(JSON.parse(read("package.json")).scripts as Record<string, string>);
    const missing = scripts.filter((name) => !README.includes(`\`npm run ${name}\``) && !README.includes(`\`npm ${name}\``));
    assert.deepEqual(missing, [], "add these to README.md → npm scripts");
  });
});

describe("doc links", () => {
  for (const file of ["README.md", "llms.txt"]) {
    it(`${file}: every repo link and #anchor resolves`, () => {
      const broken = links(read(file))
        .map((target) => checkLink(file, target))
        .filter((problem): problem is string => problem !== null);
      assert.deepEqual(broken, []);
    });
  }
});
