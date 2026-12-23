import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");

// Names that stand for nobody: the neutral word of our records, and the examples used in the documents.
const NEUTRAL = new Set(["user", "me", "you", "username", "name", "dev", "u", "alice", "my-project"]);

// The folder name after a home folder, in any form: C:\Users\x, C:\\Users\\x, /c/Users/x, /home/x, C--Users-x-.
const HOME_FOLDER = /(?:[A-Za-z]:|\/[A-Za-z]|[\s"'`(=:]|^)[\\/]+(?:Users|home)[\\/]+([A-Za-z][A-Za-z0-9._-]*)|[A-Za-z]--Users-([A-Za-z0-9]+)/gi;
// The owner in a folder listing: "drwxr-xr-x 1 owner 197121".
const LISTING_OWNER = /[d-](?:[r-][w-][x-]){3}\+?\s+\d+\s+(\S+)\s+\d{4,}/g;

function namesIn(text: string): string[] {
  const names = [...text.matchAll(HOME_FOLDER)].map((m) => m[1] ?? m[2]);
  const owners = [...text.matchAll(LISTING_OWNER)].map((m) => m[1]);
  return [...names, ...owners].filter((name) => !NEUTRAL.has(name.toLowerCase()));
}

function records(): string[] {
  return execFileSync("git", ["ls-files", "-z", "docs", "plans", "host-library/*/observations"], { cwd: root, encoding: "utf8", maxBuffer: 1e8 })
    .split("\0")
    .filter((file) => /\.(md|txt|jsonl?|mjs|js|html|csv|ya?ml|log)$/.test(file));
}

describe("records carry no user name of a machine", () => {
  it("finds a name in every form a record can hold", () => {
    for (const text of [
      "C:\\Users\\sample\\AppData", "C:\\\\Users\\\\sample\\\\AppData", "C:/Users/sample/.codex", "file:///C:/Users/sample/x",
      "cd /c/Users/sample/.claude", "projects/C--Users-sample--codex-worktrees", "ls /home/sample/x", "drwxr-xr-x 1 sample 197121 0 Oct 6 11:23 .",
    ]) expect(namesIn(text), text).toEqual(["sample"]);
  });

  it("accepts the neutral word", () => {
    expect(namesIn("C:\\Users\\user\\AppData C--Users-user--codex /c/Users/user/x -rw-r--r-- 1 user 197121 4031")).toEqual([]);
  });

  it("finds none in the documents, plans and observations", () => {
    const files = records();
    expect(files.length).toBeGreaterThan(100);
    const hits = files.flatMap((file) => [...new Set(namesIn(readFileSync(path.join(root, file), "utf8")))].map((name) => `${file}: ${name}`));
    expect(hits).toEqual([]);
  });
});
