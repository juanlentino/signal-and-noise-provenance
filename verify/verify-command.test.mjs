// node verify.mjs, started the way a reader starts it. The records are real
// ones from this ledger. The site and the block explorer are stubbed in the
// child process, so nothing here touches the network.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bitcoinAttestation } from "./ots.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** What the block explorer answers for the block a record's proof names. */
async function explorer(path) {
  const { height, merkleRoot } = await bitcoinAttestation(new Uint8Array(readFileSync(join(root, `${path}.ots`))));
  const api = "https://blockstream.info/api";
  return { [`${api}/block-height/${height}`]: "hash", [`${api}/block/hash`]: { merkle_root: merkleRoot } };
}

/** Run the command. `answers` maps an address to a page or a JSON document; any other request ends the run. */
function verify(answers, ...args) {
  const stub = `
    const answers = ${JSON.stringify(answers)};
    globalThis.fetch = async (url) => {
      const body = answers[url];
      if (body === undefined) { console.error("unexpected request: " + url); process.exit(3); }
      const isPage = typeof body === "string";
      return new Response(isPage ? body : JSON.stringify(body), { headers: { "content-type": isPage ? "text/html" : "application/json" } });
    };`;
  const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(stub)}`, join(root, "verify.mjs"), ...args], { encoding: "utf8" });
  return { status, output: stdout + stderr };
}

describe("node verify.mjs --from-page", () => {
  const UID = "a0f8393c-9804-4780-9e77-f2d4f6b7d1ff";
  const { content } = JSON.parse(readFileSync(join(root, "notes", UID, "v1.json"), "utf8")).payload;
  const esc = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const twin = { content_html: content.split("\n\n").map((p) => `<p>${esc(p)}</p>`).join("") };
  // The served page carries the text in one paragraph: every blank line is gone.
  const run = async (text, json) => verify({
    ...await explorer(`notes/${UID}/v1`),
    "https://example.com/notes/a-note/?from=mail": `<div class="entry-content wp-block-post-content"><p>${esc(text.replace(/\s+/g, " "))}</p></div>`,
    "https://example.com/notes/a-note.json": json,
  }, "--from-page", "https://example.com/notes/a-note/?from=mail", UID);

  it("reads the page's .json twin when the page lost only whitespace", async () => {
    expect(await run(content, twin)).toMatchObject({ status: 0, output: expect.stringMatching(/^Note a0f8393c-\S+ v1 [\s\S]*public json-twin\+served-page reproduces the signed content/) });
  });

  it("reports drift when a word of the page differs", async () => {
    expect(await run(content.replace("music", "noise"), twin)).toMatchObject({ status: 1, output: expect.stringContaining("DRIFT") });
  });

  it("reports drift when the twin does not reproduce the record", async () => {
    expect(await run(`${content} More.`, { content_html: `${twin.content_html}<p>More.</p>` })).toMatchObject({ status: 1, output: expect.stringContaining("DRIFT (content=false, hash=false, pageText=true)") });
  });

  it("stops when the twin carries no content_html", async () => {
    expect(await run(content, { message: "none" })).toMatchObject({ status: 2, output: expect.stringContaining("carries no content_html") });
  });
});

describe("node verify.mjs <uid>", () => {
  it("verifies a signed page, whose record lies under pages/", async () => {
    const uid = "01cea10c-9ad3-4f8b-9d74-d0e7e90dbd1d";
    expect(verify(await explorer(`pages/${uid}/v1`), uid)).toMatchObject({ status: 0, output: expect.stringMatching(/^Page 01cea10c-\S+ v1 [\s\S]*\nVERIFIED/) });
  });
});
