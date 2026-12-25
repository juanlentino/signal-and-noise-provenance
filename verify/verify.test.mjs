// Verifies verify.mjs against a REAL confirmed record already in this repo:
// Note a0f8393c v1, anchored in Bitcoin block 957,333. Offline — the only
// networked step (the block-header lookup) is injected.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { bitcoinAttestation, bitcoinAttestations } from "./ots.mjs";
import { createHash } from "node:crypto";
import { canonicalize } from "../normalize/canonical-json.mjs";
import { verifyRecord, verifyPageRecord, confirmBitcoin } from "../verify.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const UID  = "a0f8393c-9804-4780-9e77-f2d4f6b7d1ff";
const dir  = join(root, "notes", UID);

const record   = JSON.parse(readFileSync(join(dir, "v1.json"), "utf8"));
const otsBytes = new Uint8Array(readFileSync(join(dir, "v1.ots")));
const pubB64   = readFileSync(join(root, "keys", `${record.pubkey_id}.pub`), "utf8");

// Ground truth (Blockstream): block 957,333 merkle root.
const BLOCK  = 957333;
const MERKLE = "73d8e60edd6ff1aa1ff27bc86138b4f1127556e71552c3d180181cef4614d156";

describe("bitcoinAttestation (OTS reader)", () => {
  it("reads the committed block height and display merkle root", async () => {
    const btc = await bitcoinAttestation(otsBytes);
    expect(btc.height).toBe(BLOCK);
    expect(btc.merkleRoot).toBe(MERKLE); // internal LE reversed to explorer display order
  });
});

describe("bitcoinAttestation on a FORKED proof (worker 1.20.0: every calendar, several blocks)", () => {
  // A real record from this ledger: alice and another calendar aggregated the
  // same digest into two blocks; the record names the earlier one.
  const forked = new Uint8Array(readFileSync(new URL("../rights-signals/tdm-policy/v8.ots", import.meta.url)));
  it("lists every Bitcoin attestation, earliest first", async () => {
    const all = await bitcoinAttestations(forked);
    expect(all.map((a) => a.height)).toEqual([967489, 967491]);
  });
  it("cites the block the record names when the proof carries it", async () => {
    expect((await bitcoinAttestation(forked, 967491)).height).toBe(967491);
    expect((await bitcoinAttestation(forked, 967489)).height).toBe(967489);
  });
  it("cites the earliest block when the record names none, or one the proof lacks", async () => {
    expect((await bitcoinAttestation(forked)).height).toBe(967489);
    expect((await bitcoinAttestation(forked, 1)).height).toBe(967489);
  });
  it("still reads a single-attestation proof as before", async () => {
    expect((await bitcoinAttestations(otsBytes)).map((a) => a.height)).toEqual([BLOCK]);
    expect((await bitcoinAttestation(otsBytes, 1)).height).toBe(BLOCK);
  });
});

describe("verifyRecord (offline hash + signature)", () => {
  it("reproduces the canonical hash and verifies the Ed25519 signature", async () => {
    const r = await verifyRecord({ record, pubB64, otsBytes });
    expect(r.hashOk).toBe(true);
    expect(r.sigOk).toBe(true);
    expect(r.otsHashOk).toBe(true);
    expect(r.recomputed).toBe(record.content_hash);
    expect(r.btc.height).toBe(BLOCK);
  });

  it("rejects a tampered payload (hash no longer matches, signature invalid)", async () => {
    const tampered = { ...record, payload: { ...record.payload, title: record.payload.title + " (edited)" } };
    const r = await verifyRecord({ record: tampered, pubB64, otsBytes });
    expect(r.hashOk).toBe(false);
    expect(r.sigOk).toBe(false);
  });

  it("rejects an OTS proof whose embedded digest is not the record hash", async () => {
    const tamperedOts = otsBytes.slice();
    tamperedOts[33] ^= 0x01;
    const r = await verifyRecord({ record, pubB64, otsBytes: tamperedOts });
    expect(r.hashOk).toBe(true);
    expect(r.sigOk).toBe(true);
    expect(r.otsHashOk).toBe(false);
  });
});

describe("confirmBitcoin (merkle root vs the real block)", () => {
  it("passes when the explorer's merkle root matches the OTS commitment", async () => {
    const btc = await bitcoinAttestation(otsBytes);
    const res = await confirmBitcoin(btc, async () => MERKLE);
    expect(res.ok).toBe(true);
    expect(res.height).toBe(BLOCK);
  });

  it("fails on a merkle-root mismatch (proof doesn't commit to that block)", async () => {
    const btc = await bitcoinAttestation(otsBytes);
    const res = await confirmBitcoin(btc, async () => "00".repeat(32));
    expect(res.ok).toBe(false);
  });

  it("reports pending when the proof carries no Bitcoin attestation", async () => {
    const res = await confirmBitcoin(null, async () => MERKLE);
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/pending|awaiting/i);
  });
});

describe("verifyPageRecord", () => {
  const payload = { algo: "sn-normalize-v1", author: "Juan Lentino", content: "One.\n\nTwo & three.", note_uid: "00000000-0000-4000-8000-000000000000", parent: null, published_at: "2026-07-09T00:00:00Z", title: "Example", version: 1 };
  const pageRecord = { payload, content_hash: createHash("sha256").update(canonicalize(payload)).digest("hex") };

  it("reproduces the signed hash from the served post body", async () => {
    const pageHtml = '<div class="entry-content wp-block-post-content"><p>One.</p><p>Two &amp; three.</p><div class="sn-prov-panel">unsigned UI</div></div>';
    expect((await verifyPageRecord({ record: pageRecord, pageHtml })).ok).toBe(true);
  });

  it("uses the exact twin content only for whitespace-only page loss", async () => {
    const pageHtml = '<div class="entry-content wp-block-post-content"><svg><text>One.</text><text>Two &amp; three.</text></svg></div>';
    const restRendered = "<p>One.</p><p>Two &amp; three.</p>";
    const result = await verifyPageRecord({ record: pageRecord, pageHtml, restRendered });
    expect(result.ok).toBe(true);
    expect(result.source).toBe("json-twin+served-page");
    expect(result.pageTextOk).toBe(true);
  });

  it("rejects the twin fallback when the served page has character drift", async () => {
    const pageHtml = '<div class="entry-content wp-block-post-content"><p>One!</p><p>Two &amp; three.</p></div>';
    const restRendered = "<p>One.</p><p>Two &amp; three.</p>";
    const result = await verifyPageRecord({ record: pageRecord, pageHtml, restRendered });
    expect(result.ok).toBe(false);
    expect(result.pageTextOk).toBe(false);
  });

  it("rejects the twin fallback when the twin does not reproduce the record's hash", async () => {
    const pageHtml = '<div class="entry-content wp-block-post-content"><p>One.</p><p>Two &amp; three.</p></div>';
    const restRendered = "<p>One.</p><p>Two &amp; three.</p>";
    const driftedRecord = { ...pageRecord, content_hash: "00".repeat(32) };
    const result = await verifyPageRecord({ record: driftedRecord, pageHtml, restRendered });
    expect(result.ok).toBe(false);
    expect(result.contentOk).toBe(true);
    expect(result.hashOk).toBe(false);
  });

  it("fails on a one-character served-page drift", async () => {
    const pageHtml = '<div class="entry-content wp-block-post-content"><p>One!</p><p>Two &amp; three.</p></div>';
    const result = await verifyPageRecord({ record: pageRecord, pageHtml });
    expect(result.ok).toBe(false);
    expect(result.contentOk).toBe(false);
    expect(result.hashOk).toBe(false);
  });
});
