# signal-and-noise-provenance

[![DOI](https://zenodo.org/badge/1295367953.svg)](https://doi.org/10.5281/zenodo.22821768)

Public, append-only provenance ledger for Signal & Noise Tools Notes. The
`sn-provenance` Cloudflare Worker commits the records it signs, such as one for
each published or edited Note, with their proofs and `pending.json` (commits
titled `provenance:`, under the owner's name). The author's countersignature
batches and the record of the author's key are first added outside the Worker,
which then commits their proofs and their confirmed status. The verification
workflow commits the rebuilt `index.json` (`index: rebuild`). A few commits from
July and August 2026 carry these titles but were made outside both. Everything
else, such as code, documents and dependency updates, is committed outside the
Worker.

Verify any Note or signed Page yourself with **one command**,
`node verify.mjs <note_uid>`, which recomputes the content hash, checks the
Ed25519 signature under the published key, and confirms the OpenTimestamps proof
against the **real Bitcoin block** on a public explorer (no OTS client needed).
It checks version 1 unless you add a version number after the id. An edited Note
has several versions, and `index.json` names the newest. `VERIFY.md` describes
the checks and what you still trust when you run them.

Verify the text the public site serves in the body of the Note, not merely the
committed payload. The page carries the newest version, so name that one:

```bash
node verify.mjs --from-page https://juanlentino.com/notes/<slug>/ <note_uid> <version>
```

The root `index.json` is the machine-checkable coverage manifest. The GitHub
Action verifies the offline suites and reconstructs genesis on every push and
pull request, except commits marked `[skip ci]`. On a push to `main`, the daily
schedule and a manual dispatch it also rebuilds the index from the site,
reconciles the live WordPress note list, checks the key mirror and checks every
indexed Note's served page for drift. Branch and pull request runs make no
request to the site.

## Citing the ledger

The ledger as a whole has a DOI: [10.5281/zenodo.22821768](https://doi.org/10.5281/zenodo.22821768)
is the concept DOI and always resolves to the newest monthly snapshot; each
snapshot (`ledger-YYYY-MM`, released on the first of the month by
`.github/workflows/ledger-snapshot.yml`) carries its own versioned DOI beneath
it. Cite the concept DOI for the ledger, a versioned one for the exact bytes
you verified.

Each note and pillar essay also has its own DOI, minted by the site when the
note's anchor confirms; that record names this ledger as `isPartOf` and
carries the note's Markdown, its signed record and its `.ots` proof. Cite the
note's DOI for the note, the ledger's for the chain it sits in.

## Layout

- `keys/` — published Ed25519 public keys, one file per key generation
  (`<pubkey_id>.pub`, raw 32-byte key, base64). See `keys/README.md`.
- `notes/<note_uid>/v<version>.json` — a signed, hash-anchored commit record
  for one version of one Note. `note_uid` is a stable UUID (survives slug/ID
  changes); `version` increments per non-trivial edit.
- `notes/<note_uid>/v<version>.ots` — the matching OpenTimestamps proof over
  `content_hash`, upgraded from `pending` to Bitcoin-`confirmed` by the
  Worker's hourly sweep.
- `pages/<note_uid>/v<version>.{json,ots}`: the same record and proof for a
  signed Page. Signing a Page is opt-in.
- `genesis/` — baseline records for Notes that existed before the
  provenance system went live (backlog import; set via WordPress's
  `_sn_prov_genesis_parent` meta).
- `genesis/2026-07-09-leaves.json` + `normalize/merkle-v1.mjs` — all 21
  public v0 derivations, the domain-separated historical tree algorithm, and
  audit-path inputs; `verify-genesis.mjs` proves them offline.
- `rights-signals/<slug>/v<version>.{raw,json,ots}` — the same anchoring applied
  to the site's rights signals: the machine-readable `/robots.txt`,
  `/license.xml` and `/.well-known/tdmrep.json`, the human-readable
  `/tdm-policy/` page, and the script `/webmcp/bridge.js` (`webmcp-bridge`).
  `.raw` is the exact served bytes; unlike a Note record there is no `payload`
  and no `sn-normalize-v1` pass —
  `content_hash` is the plain SHA-256 of those bytes, the Ed25519 signature is
  over the same bytes, and `.ots` is the detached proof over `content_hash`.
- `rights-evidence/<uuid>/v1.{json,ots}`: one record per crawler family per
  calendar month, composed by the site from its edge sensor (plugin 17.0.0)
  and signed through the ordinary webhook (worker 1.21.0): the reservation in
  force (the `rights-signals` versions and hashes above, as of composition),
  that family's fetches of the rights files (per path, first and last), and
  its crawling per day with the training share, each block saying whether the
  sensor read covered the whole month. Counts and paths only, never a
  user-agent string. A Note's envelope (hash and signature over
  `canonical(payload)`); the `<uuid>` is the UUIDv5 of
  `<site>/rights-evidence/<family>/<month>`, so the path is derivable from the
  claim and `verify-rights-evidence.mjs` checks that it was. Minted once per
  month; a correction is a retraction, never a v2. Corrections are listed in
  [ERRATA.md](ERRATA.md).
  Two shapes are on the ledger. Schema 1 (no `schema` field, the August 2026
  records) lists the reservation as of composition. Schema 2 (`schema: 2`,
  from September 2026) lists every version in force at any point of the
  month, splits the rights-file reads into `rights_reads` (training),
  `retrieval_reads` (search, user and other purposes) and `unlabelled_reads`
  (no recorded purpose), keys `crawling.by_surface` by purpose, names the
  sensor's taxonomy, and carries an `identity` block: the counts are by
  claimed user agent, split into verified, unverified and unverifiable against
  Cloudflare's verified-bot category from the date that signal began. [VERIFY.md](VERIFY.md#rights-evidence) has the rules.
  The rules live in `rights-evidence-checks.mjs`, exported from `package.json`
  as `./rights-evidence-checks.mjs`: no imports and no Node globals, so the
  provenance worker runs the same `evidenceDivergences()` before it signs and
  refuses a record this ledger would reject.
- `retractions/<uid>/v<version>.{json,ots}`: signed, anchored statements that an
  earlier record was wrong. The retracted record stays where it was published;
  `verify-retractions.mjs` verifies the retraction and that the retracted file is
  still there.
- `retired-subjects.json` and `misfiled-records.json`: declared exceptions to the
  coverage check, each with a date and a reason. The first lists subjects that
  are no longer Notes, the second a record filed in the wrong directory and
  published again, byte for byte, in the right one.
- `index.json` + `verify-coverage.mjs`: one coverage row per public Note, signed
  Page and rights signal, and live-site gap detection for Notes.
- `keys/key-history.json` + `verify-key-history.mjs` — key lifecycle and
  transition verification; DNS and HTTPS carry independent off-repo pins.
- `normalize/sn-normalize-v1.mjs` — the JS reference implementation of the
  `sn-normalize-v1` content-normalization algorithm. **Authoritative for
  third-party verifiers**. `normalize/parity.test.mjs` compares it byte for byte
  with the PHP source of truth (`inc/provenance-core.php`'s
  `sn_prov_normalize_v1()` in the plugin repo) when that repo is checked out
  beside this one; without it, as in CI, those comparisons are skipped.
- `pending.json` — the Worker's sweep work queue:
  `{note_uid, version, path, kind, queued_at}` for every record whose OTS proof
  hasn't yet been confirmed on-chain. `kind` is `note`, `page`, `rights-signal`,
  `rights-evidence`, `retraction`, `countersignature` or `key-fingerprint`.
  `queued_at` is an ISO-8601 timestamp; entries written before it was introduced
  carry none and are age-unknown rather than fresh.
- `verify.mjs` + `verify/` — the one-command verifier
  (`node verify.mjs <note_uid>`, or `npm run verify -- <note_uid>`): recompute
  the canonical hash via `normalize/canonical-json.mjs`, verify the Ed25519
  signature, and confirm the OTS proof's merkle root against the real block
  header from a public explorer. `verify/ots.mjs` is a minimal, vendored OTS
  reader; everything but the block-header lookup is offline. Tested against a
  real confirmed record in `verify/verify.test.mjs` (`npm test`).
- `countersign.mjs` + `countersign-checks.mjs` + `countersign-ledger.mjs` +
  `sshsig.mjs`: the author's own SSH key countersigns note and page records in
  batches under `countersignatures/`. The script writes the bytes to sign and
  the `ssh-keygen -Y sign` command, then checks the returned signature before
  writing anything; the private key never reaches it. The author key sits in
  `keys/key-history.json` with role `author` beside the publisher key, which
  stays current. `verify-countersignatures.mjs` checks every batch offline
  (`npm run verify:countersignatures`). See "What a countersignature attests" in
  VERIFY.md. Tested in `verify/countersign.test.mjs` with real `ssh-keygen` keys.
  Live since 2026-10-05: the key is `sn-author-ed25519-2026-10`, pinned at DNS
  `_provenance-author.juanlentino.com` and in the site's key document, and the
  first batch, `countersignatures/2026-10-05-1.json`, attests all 105 note and
  page records that passed. To countersign records published since, on `main`:
  `node countersign.mjs prepare`, run the commands it prints (an `ssh-add` line
  first when the agent does not hold the key, then `ssh-keygen -Y sign`), then
  `node countersign.mjs finish <batch-id>` and open a pull request. If the
  Worker's hourly sweep changes `pending.json` while that pull request is open,
  take `main`'s `pending.json` as it is and append only the batch's own row, so
  entries the sweep confirmed and removed stay removed.
- `verify-records.mjs` checks every version of every indexed note, and every
  page directory on disk, the same way:
  hash, signature, proof digest, a publisher key (never the author key),
  versions contiguous from v1, the parent chain across `notes/` and `pages/`,
  and the block a confirmed record names. `verify-genesis.mjs` also checks the
  genesis root's own signature and signer.
- `weigh.mjs` + `weigh/`: the key's weight under a policy the verifier states,
  equation (1) of *Provenance Without Institutions* (SSRN 7456638), computed
  offline from the records here with exact fractions and the confirmed Bitcoin
  block height as the clock (`npm run weigh -- --policy policy/example.json`,
  add `--explain` for sentences). It refuses to run without a policy. See
  "Weigh the key" in VERIFY.md for what a result means and what it does not
  show. Tested in `verify/weigh-compose.test.mjs` and
  `verify/weigh-ledger.test.mjs`.
- `policy/example.json`: an illustrative weighing policy, the seven inputs the
  paper leaves to the verifier. It says in its own description that it is an
  illustration and carries no authority.
- `backfill-v1.done` — one-time marker: present once the Worker's historical
  `bitcoin_block` backfill has run (for Notes confirmed before the Worker began
  recording the block).

## CI and the edge

Verification is deliberately **live**: the set of *public* Notes is only
knowable from the site, and comparing it against the ledger is the whole point
of the reverse-coverage guard. That puts about 145 requests per run against
juanlentino.com from a GitHub Actions runner (86 to rebuild the index, 57 for
served pages, one each for the key mirror and the note list, measured
2026-10-11).

Only a push to `main`, the daily schedule and a manual dispatch make those
requests. Branch, pull request and tag runs skip the four live steps and run
`verify:coverage --offline`, so a pull request is still held to every offline
check and is checked against the site once it lands on `main`. Until
2026-10-11 every branch and PR run fetched the site too: on 2026-10-05, 58 runs
(51 of them branch or PR runs) made 8,659 requests, enough to dominate the site's
machine-reader counts.

The edge intermittently answers those runners with a **bot-challenge
interstitial carrying HTTP 200** — ~12 KB titled `"One moment, please..."`
where a real Note is ~119 KB. Because it is a genuine `200` and genuine
`text/html`, neither a status check nor a content-type check can see it. It has
also appeared as `HTTP 415` (2026-07-29) and as `<!DOCTYPE html>` on a JSON
endpoint (2026-08-02). It is genuinely intermittent: the `pull_request` and
`push` runs of one commit, five seconds apart, have disagreed.

### Reading a green run

A pass used to be ambiguous: "the retry absorbed a challenge" and "no challenge
happened" produced identical output, so a green run was consistent with the
retry never having been exercised. Every leg now ends with a line saying which
it was:

```
[evidence] verify:pages: 34 fetches, 34 attempts, no challenge from the edge
                         (this run did not exercise the retry)

[evidence] verify:pages: 34 fetches, 36 attempts, 2 challenges from the edge
                         at SJC — 2 absorbed by retry (worst case: attempt 2),
                         0 exhausted the budget
```

The second line is the evidence that the retry works; the first is an honest
statement that this run proves nothing about it. Both are appended to the run's
GitHub step summary, and a challenge that occurs is logged the moment it
happens, so it survives an unrelated later failure. Any interstitial body CI is
served is kept as a `challenge-evidence-<run_id>` artifact for 30 days — a
challenge cannot be reproduced from a residential IP, so that artifact is the
only way to hold a real one.

`fetch-site.mjs` is the single hardened path for every site fetch. It sends a
named `User-Agent`, asserts the payload **shape** rather than the status alone,
recognises the interstitial by `<title>` and by `cf-mitigated`, retries a
bounded 4s/12s, and on exhaustion reports the status, content-type, `cf-ray`
and a body snippet — so a recurrence is diagnosable from the CI log alone.

**Cloudflare is RULED OUT (owner-verified 2026-08-03).** In the zone's
Security -> Bots panel, Bot Fight Mode is **off** and AI-bot blocking is set to
**"Allow (do not block)"**. Cloudflare's bot mitigation is not running, so a
Cloudflare WAF skip rule — recommended in an earlier revision of this file —
would have been a no-op. Do not re-investigate Cloudflare.

**CONFIRMED: Imunify360 bot-protection on the Cloudways host.** It named
itself. Run 30775546845 (2026-08-03, `cf-ray …-SEA`) got this on the `.json`
twin, as HTTP 200 `application/json`:

```json
{"message":"Access denied by Imunify360 bot-protection.
            IPs used for automation should be whitelisted"}
```

So the same product answers in two shapes depending on what is asked for: an
HTML splash titled *"One moment, please..."* for page requests, and this JSON
envelope for `.json` ones. Both are HTTP 200. Also ruled out along the way:
Cloudflare (above) and this project's own plugin and theme (no interstitial
markup in either).

**It is not visible in the Cloudways dashboard** — do not hunt for a toggle.
Note also that the message asks for **IPs** to be whitelisted, and GitHub
Actions publishes thousands of rotating CIDRs, so an IP allowlist is not
practical. The support request should lead with the User-Agent and let
Cloudways say whether Imunify360 can match on it:

> Requests to `juanlentino.com` from GitHub Actions runners intermittently
> receive `{"message":"Access denied by Imunify360 bot-protection. IPs used
> for automation should be whitelisted"}` with HTTP 200, and an HTML splash
> titled "One moment, please..." on page requests. This is automated
> verification of my own site, identifying itself as
> `sn-ledger-verify/1.0 (+https://github.com/juanlentino/signal-and-noise-provenance)`.
> IP allowlisting is impractical — GitHub Actions egress rotates across
> thousands of CIDRs. Can Imunify360 allowlist by User-Agent, or exempt
> `/wp-json/wp/v2/posts`, `/notes/*` and `/.well-known/*` for this application?

A captured `challenge-evidence-<run_id>` artifact contains the interstitial
verbatim and names its own system in its markup. None has been captured yet
(capture landed after the last challenge). Attach one to the support request
when it appears — it turns the ticket into a one-look confirmation.

The retry logic stays regardless — it makes a challenge survivable, not
impossible.

## Why "bot-written"

The Worker's write path is a scoped, fine-grained GitHub PAT
(`Contents: Read and write` on this repo only) held only by the Worker.
Records are committed atomically (blob → tree → commit → ref, GitHub's Git
Data API) so a `vN.json` and its `vN.ots` never land as two separate,
observable commits. No record is meant to be edited by hand.

## Algorithm versioning

`sn-normalize-v1` is content-addressed by name (`payload.algo`). If the
normalization pipeline ever needs to change in a way that would alter output
for existing content, that requires a new `sn-normalize-v2` file and algo
name — never silently reordering or editing v1's steps.

That clause was exercised on 2026-08-25: **`sn-normalize-v2`**
(`normalize/sn-normalize-v2.mjs`) prepends one step to the unchanged v1
pipeline — every VOID `signal-noise/*` block delimiter expands to its
top-level string-typed attribute values (the delimiter's own serialized
JSON, in order, empty strings skipped) as paragraphs in place of the
delimiter. This signs the text the theme's dynamic blocks (sidenote,
pull-quote) carry in attributes — text v1 removed with the delimiter, which
both left it outside the record and broke byte-equality page verification
(the rendered page shows it; the payload didn't). v2 output is
byte-identical to v1 for any content with no such block, so no existing
record re-signs. `verify.mjs` picks the implementation from the record's
own `payload.algo` and refuses unknown algo names outright.
`normalize/sn-normalize-v2.test.mjs` compares v2 with the authoritative PHP
(`sn_prov_normalize_v2()`) the way the v1 suite does, under the same condition.
