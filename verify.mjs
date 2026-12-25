#!/usr/bin/env node
// One-command provenance verifier — trust nothing. Recompute the content hash,
// verify the Ed25519 signature under the PUBLISHED key, and confirm the
// OpenTimestamps proof commits to a REAL Bitcoin block whose merkle root matches
// a public block explorer. No OTS CLI, no WordPress, no trust in this repo.
//
//   node verify.mjs <note_uid> [version]
//
// Everything but the final block-header lookup is offline.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { canonicalize } from "./normalize/canonical-json.mjs";
import { extractPostContent, extractRestRenderedContent } from "./normalize/extract-content.mjs";
import { fetchSiteHtml, fetchSiteJson } from "./fetch-site.mjs";
import { normalizeV1 } from "./normalize/sn-normalize-v1.mjs";
import { normalizeV2 } from "./normalize/sn-normalize-v2.mjs";

/**
 * The normalization generation is chosen by the RECORD (payload.algo is a
 * signed bearing field), never guessed: v1 records verify under v1 forever,
 * v2 records (which also sign signal-noise dynamic-block attribute text)
 * under v2. An algo this verifier does not know is a hard error — refusing
 * is honest; silently normalizing with the wrong generation would report
 * tampering that is actually version skew (or worse, the reverse).
 */
function normalizerForAlgo(algo) {
  if (algo === undefined || algo === null || algo === "sn-normalize-v1") return normalizeV1;
  if (algo === "sn-normalize-v2") return normalizeV2;
  throw new Error(`unknown payload.algo "${algo}" — update the verifier's reference implementations`);
}
import { bitcoinAttestation, stampedDigest, toHex } from "./verify/ots.mjs";
import { assertPublisherKey } from "./ledger-records.mjs";

const b64 = (s) => Uint8Array.from(Buffer.from(String(s).trim(), "base64"));

/**
 * Offline half: recompute the content hash from `payload` and verify the Ed25519
 * signature under the given public key. `btc` is the block the proof claims
 * ({ height, merkleRoot }) or null when still pending.
 *
 * @returns {Promise<{hashOk:boolean, sigOk:boolean, otsHashOk:boolean, recomputed:string, btc:object|null}>}
 */
export async function verifyRecord({ record, pubB64, otsBytes }) {
  const canonical   = new TextEncoder().encode(canonicalize(record.payload));
  const recomputed  = toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", canonical)));
  // Genesis anchors its Merkle root, not SHA-256(payload). Its signature is
  // nevertheless over the same sorted-canonical payload bytes as every other
  // record kind.
  const isGenesis   = record.payload?.kind === "genesis";
  const hashOk      = isGenesis
    ? record.payload.root === record.content_hash
    : recomputed === record.content_hash;
  const key         = await crypto.subtle.importKey("raw", b64(pubB64), { name: "Ed25519" }, false, ["verify"]);
  const sigOk       = await crypto.subtle.verify({ name: "Ed25519" }, key, b64(record.signature), canonical);
  const otsHashOk   = toHex(stampedDigest(otsBytes)) === record.content_hash;
  // A forked proof (worker 1.20.0) may carry several Bitcoin attestations;
  // cite the block the record names when the proof has it.
  const btc         = await bitcoinAttestation(otsBytes, record.ots?.bitcoin_block ?? null);
  return { hashOk, sigOk, otsHashOk, recomputed, btc };
}

const collapseTextWhitespace = (value) => String(value).normalize("NFC").replace(/\s+/gu, " ").trim();

async function pageHash(record, content) {
  const payload = { ...record.payload, content };
  const canonical = new TextEncoder().encode(canonicalize(payload));
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", canonical)));
}

/**
 * Prove the rendered public body still produces the committed payload/hash.
 *
 * The served page is authoritative whenever it preserves the exact normalized
 * content. If an HTML optimizer has erased source-only whitespace inside an
 * inline SVG, `restRendered` may supply the rendered body from the page's .json
 * twin: it must reproduce the record exactly, while the served page must remain
 * text-equivalent after whitespace collapse. Any non-whitespace drift fails.
 */
export async function verifyPageRecord({ record, pageHtml, restRendered = null }) {
  if (record.payload?.kind === "genesis") throw new Error("--from-page applies to per-note records only");
  const normalize = normalizerForAlgo(record.payload?.algo);
  const pageContent = normalize(extractPostContent(pageHtml));
  const directHash = await pageHash(record, pageContent);
  const directContentOk = pageContent === record.payload.content;
  const directHashOk = directHash === record.content_hash;
  if (directContentOk && directHashOk) {
    return { ok: true, contentOk: true, hashOk: true, pageTextOk: true, recomputed: directHash, source: "served-page" };
  }

  if (restRendered === null) {
    return { ok: false, contentOk: false, hashOk: directHashOk, pageTextOk: false, recomputed: directHash, source: "served-page" };
  }

  const restContent = normalize(extractRestRenderedContent(restRendered));
  const recomputed = await pageHash(record, restContent);
  const restContentOk = restContent === record.payload.content;
  const hashOk = recomputed === record.content_hash;
  const pageTextOk = collapseTextWhitespace(pageContent) === collapseTextWhitespace(restContent);
  return {
    ok: restContentOk && hashOk && pageTextOk,
    contentOk: restContentOk && pageTextOk,
    hashOk,
    pageTextOk,
    restContentOk,
    recomputed,
    source: "json-twin+served-page",
  };
}

/** The rendered body from the page's own .json twin: the page address without its last slash, plus ".json". */
async function fetchTwinRendered(pageUrl) {
  const url = new URL(pageUrl);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}.json`;
  url.search = url.hash = "";
  const twin = await fetchSiteJson(url);
  if (typeof twin?.content_html !== "string") throw new Error(`${url} carries no content_html`);
  return twin.content_html;
}

/**
 * Confirm the OTS-committed merkle root matches the real block at that height.
 * `fetchBlockMerkleRoot(height) => Promise<hex>` is injectable for tests.
 */
export async function confirmBitcoin(btc, fetchBlockMerkleRoot) {
  if (!btc) return { ok: false, reason: "no Bitcoin attestation yet (still awaiting confirmation)" };
  const actual = await fetchBlockMerkleRoot(btc.height);
  return { ok: actual === btc.merkleRoot, height: btc.height, expected: btc.merkleRoot, actual };
}

async function esploraMerkleRoot(height, base = "https://blockstream.info/api") {
  const hash = (await (await fetch(`${base}/block-height/${height}`)).text()).trim();
  const blk  = await (await fetch(`${base}/block/${hash}`)).json();
  return blk.merkle_root;
}

async function main() {
  const args = process.argv.slice(2);
  let pageUrl = null;
  if (args[0] === "--from-page") {
    pageUrl = args.shift() && args.shift();
  }
  const [uid, version = "1"] = args;
  if (!uid || (process.argv.includes("--from-page") && !pageUrl)) {
    console.error("usage: node verify.mjs [--from-page <url>] <note_uid|genesis> [version]");
    process.exit(2);
  }
  const here     = dirname(fileURLToPath(import.meta.url));
  const isGenesis = uid === "genesis";
  // A note's record lies under notes/, a signed page's under pages/. The one
  // record filed in both (misfiled-records.json) has the same bytes in each.
  const kind     = ["notes", "pages"].find((name) => existsSync(join(here, name, uid, `v${version}.json`))) ?? "notes";
  const dir      = isGenesis ? join(here, "genesis") : join(here, kind, uid);
  const recordPath = isGenesis ? join(dir, "2026-07-09-root.json") : join(dir, `v${version}.json`);
  const otsPath = isGenesis ? join(dir, "2026-07-09-root.ots") : join(dir, `v${version}.ots`);
  const record   = JSON.parse(readFileSync(recordPath, "utf8"));
  const otsBytes = new Uint8Array(readFileSync(otsPath));
  assertPublisherKey(here, record.pubkey_id, `record ${uid} v${version}`);
  const pubB64   = readFileSync(join(here, "keys", `${record.pubkey_id}.pub`), "utf8");

  const { hashOk, sigOk, otsHashOk, recomputed, btc } = await verifyRecord({ record, pubB64, otsBytes });
  const bc = await confirmBitcoin(btc, esploraMerkleRoot);

  console.log(isGenesis ? `Genesis ${record.payload.date} — ${record.payload.count} notes` : `${kind === "pages" ? "Page" : "Note"} ${uid} v${version} — ${JSON.stringify(record.payload.title)}`);
  if (!isGenesis) console.log(`  published_at:  ${record.payload.published_at}`);
  console.log(`  key:           ${record.pubkey_id}`);
  console.log(`  1) ${isGenesis ? "merkle root " : "content hash"}  ${hashOk ? (isGenesis ? "✓ payload root equals anchored content_hash" : "✓ matches (canonical reproduced independently)") : "✗ MISMATCH → " + recomputed}`);
  console.log(`  2) signature     ${sigOk ? "✓ valid Ed25519 under the published key" : "✗ INVALID"}`);
  console.log(`  3) OTS digest    ${otsHashOk ? "✓ detached proof starts from content_hash" : "✗ proof is for a different digest"}`);
  console.log(`  4) bitcoin       ${bc.ok ? `✓ merkle root matches block ${bc.height} on-chain` : "✗ " + (bc.reason || `merkle mismatch at block ${bc.height}`)}`);
  let page = { ok: true };
  if (pageUrl) {
    const pageHtml = await fetchSiteHtml(pageUrl);
    page = await verifyPageRecord({ record, pageHtml });
    if (!page.ok) page = await verifyPageRecord({ record, pageHtml, restRendered: await fetchTwinRendered(pageUrl) });
    console.log(`  5) served page   ${page.ok ? `✓ public ${page.source} reproduces the signed content and hash` : `✗ DRIFT (content=${page.contentOk}, hash=${page.hashOk}, pageText=${page.pageTextOk})`}`);
  }
  const ok = hashOk && sigOk && otsHashOk && bc.ok && page.ok;
  console.log(`\n${ok ? "VERIFIED — authentic, unmodified, and anchored in Bitcoin." : "NOT fully verified."}`);
  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error("verify error:", e.message); process.exit(2); });
}
