// verify-rights-signals.mjs checks the folders it finds, so only its list of
// required surfaces can notice one that has no folder.
import { expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");

it("names webmcp-bridge when the ledger has no folder for it", () => {
  const root = mkdtempSync(join(tmpdir(), "sn-rights-signals-"));
  try {
    for (const file of ["verify-rights-signals.mjs", "ledger-records.mjs", "verify/ots.mjs"]) cpSync(join(repo, file), join(root, file));
    for (const slug of ["license-xml", "robots-txt", "tdm-policy", "tdmrep-json"]) mkdirSync(join(root, "rights-signals", slug), { recursive: true });
    const { status, stderr } = spawnSync(process.execPath, [join(root, "verify-rights-signals.mjs")], { encoding: "utf8" });
    expect(stderr).toContain("rights-signal surfaces missing from the ledger: webmcp-bridge (");
    expect(status).toBe(1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
