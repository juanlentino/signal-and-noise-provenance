# Changelog

## 2026-12-25: `README.md` and `VERIFY.md` describe the ledger as it is today

- `README.md` and `VERIFY.md` say who commits what, which version `verify.mjs` checks, which checks read the site, what the coverage check waits for, and list the pages, the retractions, the declared exceptions and the fifth rights signal.

## 2026-12-24: `verify.mjs` verifies signed pages, and the index reads the whole list

- `verify.mjs --from-page` reads the page's `.json` twin when a served page lost only whitespace, the source `verify-pages.mjs` already uses. `VERIFY.md` names that source.
- `node verify.mjs <id>` verifies signed pages as well as notes.
- The index builder and the coverage check read every part of the site's list of notes, so the index stays complete past 100 notes.
- The rights-signal check requires the `webmcp-bridge` surface, like the other four.
- A verification run runs the test suite once; the check of the skipped tests reads that run's report.
- Removed `scripts/build-genesis-derivations.mjs`, the one-time builder of `genesis/2026-07-09-leaves.json`; `verify-genesis.mjs` still rebuilds all 21 leaves and the root from that file.
- Removed the unused helper `latestRecordVersion`.

## 2026-10-22: the index reads a Note's uid from its ledger link, and the anchor window is 72h

From 2026-10-19 every scheduled and `main` run failed with `unanchored public
note`, first for `the-credit-that-has-to-stay-private`, then for
`provenance-has-to-stay-refusable`. Neither Note was unanchored: both have
confirmed records (`4c48f80a` v1 is in block 972344). Every Note page now
carries a degree credential in its JSON-LD whose parchment.com URL holds an
unrelated uuid, ahead of the provenance block, and `build-index.mjs` took the
first uuid in the document. The failing slug was simply the newest Note.
`noteUidFromPage` (in `ledger-records.mjs`) now reads the uid from the
`/main/notes/<uid>` ledger link, the way the pages loop already reads
`/main/pages/<uid>`; `build-genesis-derivations.mjs` uses it too. The rebuilt
`index.json` adds the missing row and catches up the `01cea10c` page row.

A public Note with no record at all is now judged by
`missingRecordVerdict`: within 2h of publication it is reported as awaiting
its record (the Worker's push lands minutes later); past 2h it fails as a
missed dispatch, in both `build-index` and the live `verify:coverage`.

The pending-anchor window moves from 24h to 72h. Over 155 pending-to-confirmed
pairs in this ledger's history the median is 1.8h, p99 4.8h, and the slowest
25.0h (`8cf78cdb` v1, 2026-09-16), which the old window would have failed.
Countersignature batches share the window.

The dependabot pull request runs that failed (#55, #56) were not failing on
the author key: those lines are stderr from tests that expect the throw. The
real failure was `weigh-ledger`'s byte-identical test, which spawns four
full-ledger processes and took 5.4-6.1s on a busy runner against vitest's 5s
default. It now has a 30s budget; its assertion is unchanged.

## 2026-10-16: every action is pinned to a commit, and Dependabot watches them

`release-attest.yml` was the last workflow still naming actions by a moving
tag: `actions/checkout@v4` and `actions/attest-build-provenance@v2`, the step
that signs the verifier tarball. Both now name a full commit SHA with the
release it resolves to (`v4.4.0`, `v2.4.0`; same major, no behavior change).
The `setup-node` pin's comment now names its exact release (`v6.5.0`).
A new `.github/dependabot.yml` keeps the pinned actions and the npm
devDependencies current, weekly.

## 2026-10-11: branch and pull request runs no longer fetch the site

The verify workflow read juanlentino.com on every push and pull request on
every branch, about 145 requests a run under the `sn-ledger-verify` user agent.
On 2026-10-05, 58 runs, 51 of them branch or PR runs, made 8,659 of them and
dominated the site's machine-reader counts. The four steps that read the site (rebuilding the
index, `verify:key-pins`, the live note list in `verify:coverage`, and
`verify:pages`) now run only on a push to `main`, the daily schedule and a
manual dispatch. Branch, PR and tag runs make no request to the site: they run
the test suite and every offline check, and `verify:coverage` runs with
`--offline`, which still holds every index row to its record and every record
to an index row. A PR's live checks run when it lands on `main`. The
record-push tolerance in `verify:pages` is unchanged.

Offline, `verify:coverage` tolerates exactly one lag and names it: a record the
Worker's OTS sweep confirmed (rewritten in place under `[skip ci]`) while the
committed index row still says pending with no block. Without that, a branch
run after every sweep would go red for hours until the next live run rebuilt
the index (about 30% of the five days before this change). A row that claims
more than its record, a different block, or any hash or version drift still
fails. No record or key changed.

## 2026-10-11: the release ships every verifier it documents

The release workflow's tar list carried the rights-evidence and retraction
check modules (added 2026-10-05) but not the two scripts that run them, so the
next attested tarball would have shipped `npm run verify:rights-evidence`,
`npm run verify:retractions` and VERIFY.md's `node verify-rights-evidence.mjs`
broken. The list now packs both, and `verify/release-tarball.test.mjs` fails
when a script that package.json or VERIFY.md names is missing from it. The last
release, Verifier v1.0.0 (2026-08-14), predates these checks and the
countersignature verifier; the next tag carries all of them.

## 2026-10-11: the daily verification runs again

The verify workflow had failed on every run since 2026-10-05, and because
`npm test` runs first, every record, key, countersignature and served-page check
after it was skipped for six days. The ledger was sound throughout: each of
those checks passes when run on the 2026-10-11 ledger. The fault was in
`verify/weigh-ledger.test.mjs`, which read the live ledger in two ways that its
growth broke. It took "the newest version of the subject with the most
versions" as a note, but since 2026-10-05 that subject is the /provenance/
page, filed under `pages/`. And it expected the live ledger to exclude nothing,
while a record whose anchor is still pending is excluded until Bitcoin confirms
it, which is most hours. The test now picks its target among notes only, and
each case asserts only the exclusions its own damage adds. No record, key or
verifier changed.

## 2026-10-05: the README says what is live

The README now names the live author key, its pins and the first batch, gives the routine steps for countersigning new records, and describes what `verify-records.mjs` and `verify-genesis.mjs` check since #41. Docs only.

## 2026-10-05: the author countersigns with a key of their own

The Worker signs every note and page at publish. `countersign.mjs` lets the
author add a second signature with an Ed25519 SSH key the author holds: a batch
under `countersignatures/` lists records by path and content hash under a fixed
statement, and `ssh-keygen -Y sign` signs it in this ledger's namespace
(`sn-provenance@juanlentino.com`). The script writes the bytes to sign and the
command, then checks the returned signature before writing; the private key
never reaches it. The Worker's sweep anchors each batch through `pending.json`.

The author key enters `keys/key-history.json` with role `author`, beside the
publisher key, which stays current. Its own signed fingerprint record names the
publisher key's fingerprint, and `verify-key-history.mjs` refuses an author key
that is current or the trust root. `verify-countersignatures.mjs` (a CI step)
checks every batch offline: the signature, the content hash, every listed record
passing the offline checks with the same hash, no record attested twice, and the
proof once it lands. `sshsig.mjs` verifies OpenSSH signatures (ssh-ed25519 only).
The author key only countersigns: every verifier that resolves a signing key
(`verify.mjs`, `verify-records.mjs`, the rights and retraction checks, and
`weigh.mjs`) refuses a publisher record signed by it or by any key the history
does not declare. It must differ from every publisher key, takes no part in
publisher transitions, and is pinned like the publisher key (DNS
`_provenance-author` and the site's key document). `verify:key-pins` compares those pins with the history in both directions, so a repository that deletes its author key while the pins still advertise it fails. `verify:records` now checks every page record on disk offline as well, indexed or not, exactly as it checks notes: hash, signature, proof digest, a publisher key, versions contiguous from v1, the parent chain, and the block a confirmed record names. Nothing did before: `verify:coverage` compared indexed page rows with their records but never a signature. A page record must also be a page (no `kind`, a string body, the `note_uid` of its directory), so a signed record of another kind copied into `pages/` fails. `verify:genesis` now checks the root's own envelope (hash, signature, proof digest) and that a publisher key signed it; it rebuilt the Merkle tree but never looked at the signer. A mirror that lists the same key id twice fails `verify:key-pins`. `key-finish` and `finish` recheck at write time, so a second author key or a record attested in two batches is refused before it lands. Deleting a batch is not detected; VERIFY.md says why. Only one active author key is supported until
pinned retirement exists, so no unpinned key can sign batches. Pending batches
are bounded by the grace window. The release tarball now carries every module its verifiers
import, which `verify/release-tarball.test.mjs` checks; it caught two that
earlier releases already lacked (`stale-edge.mjs`, `index-parity.mjs`).

Pinned in `verify/countersign.test.mjs` with real `ssh-keygen` keys: a good
signature, a changed message, another key, another namespace, an ECDSA key, each
batch and author-key rule by name, and the whole flow on a copy of the ledger.
Every rule was broken once and its test went red. No author key or batch exists
yet; `weigh.mjs` is unchanged and does not read countersignatures.

## 2026-10-05: weigh the key

`weigh.mjs` computes the key's weight under a policy the verifier states,
equation (1) of *Provenance Without Institutions* (Lentino, SSRN 7456638,
Section 6), from the records already in this repository. It is the first step
on identity, the gap the plugin's gap analysis parked until the third paper was
public. The paper splits that gap into custody and anchoring and answers
anchoring with this computation; custody stays open, and the key is still the
Worker-held one.

A record contributes only if it passes the offline checks `verify-records.mjs`
runs, and the clock is the earliest block its `.ots` proof attests, never
`published_at`. Offline that is the block the proof names; matching it to the
chain is `verify.mjs`'s network step, which this tool does not make. Decay is exact: `retain ^ floor((at − h) / epoch_blocks)` in
BigInt fractions, so the weight is the same reduced fraction in any language.
The attestation term is computed in full and fed nothing, because no
recognition attestation exists here. Under `policy/example.json` W therefore
equals the persistence sum, which is the paper's floor property on a key with
no recognized attester. The policy is required, unknown fields and decay forms
are refused, and D is a table checked against the paper's four properties.
Retractions name withdrawn subjects and never count as events.
`rights-signals/` is not read: those records sign raw bytes that
`verifyRecord()` cannot check.

Pinned in `verify/weigh-compose.test.mjs` (the cap, the multiplier, the floor,
the decay grid, every policy refusal) and `verify/weigh-ledger.test.mjs`
(an --at too far past an event to compute exactly; copies of this repository with a bad signature, a pending anchor, an unknown
key, a mutated `published_at`, a failed or missing middle version, a damaged
copy of a record filed twice (its content_hash damaged too), a note's records
copied under another id, a retraction moved into pages/, a forked proof's named
block edited, a malformed genesis note entry, a key
rotation, an incomplete genesis set, a rights-evidence record copied under a
second id and a retraction its own rules reject; genesis heights and the
genesis root rule; withdrawn subjects of every class, exclusions and omitted
classes, each only from its own height; member order inside a policy; no
network; byte-identical output). Each rule was broken once and its test went
red. CI runs `weigh` twice and compares the bytes. Nothing under `notes/`,
`pages/`, `keys/`, `genesis/`, `rights-signals/`, `rights-evidence/` or
`retractions/` changed.

## 2026-10-01: the rights-evidence checker runs on Workers

`rights-evidence-checks.mjs` decodes its namespace hex by hand instead of with
`Buffer`, which Cloudflare Workers lacks without `nodejs_compat`, so the
provenance worker can run `evidenceDivergences()` before it signs and refuse a
record this ledger would reject. `package.json` exports the file
(`./rights-evidence-checks.mjs`, listed in `files`), and
`verify/rights-evidence-checks-portable.test.mjs` pins that the module imports
nothing, names no Node global, and still derives ids and passes a record with
`Buffer` undefined. No rule changed; the four August records verify as before.

## 2026-10-01: the cron-liveness check reads three times

`scripts/check-cron-liveness.mjs` reads each watched workflow's scheduled-run
list three times and keeps the newest stamp. GitHub served a stale list on
2026-10-01 (newest `verify.yml` run 24 days old while it had fired that morning)
and redded PR #36. One stale answer can no longer do that; a stopped cron still
fails.

## 2026-10-01: a note on identity in the August erratum

`ERRATA.md` adds that August's crawling counts are by claimed user agent and
cannot be verified: the sensor began recording Cloudflare's verified-bot
category on 2026-09-27 and the requesting network on 2026-09-29. Docs only.

## 2026-10-01: schema 2 says who it counted

Schema 2 is amended, not bumped: no schema-2 record has been posted yet.
Every count in a rights-evidence record is by claimed user agent, and most
of a month cannot be verified, so a schema-2 record must now carry
`identity`: the basis (`claimed user agent`), the verification source
(`cloudflare verified bot category`) and the time it began, the reads and
training counts each split into verified, unverified and unverifiable, and a
line on how the rights files were identified. `evidenceDivergences()` checks
that each split is three counts summing to the crawling count it splits,
that no training component exceeds its reads component, that nothing is
verified or unverified when verification began after the month, and that
nothing is unverifiable when it began at or before the month's first
instant. A schema-2 record without `identity` fails. Schema 1 is untouched
and the four August records pass as before. Thirteen new tests; each rule
mutation-checked.

## 2026-09-30: the August rights-evidence erratum

`ERRATA.md` records two errors in the four August 2026 rights-evidence
records: the reservation named versions that were not in force in August, and
the rights-file reads were reported as none because the site's own probes had
filled the sensor's capped stream. It gives the versions in force and the reads
re-read with that traffic excluded, with their limits. The records themselves
are untouched.

## 2026-09-30: the evidence learns schema 2

The plugin now composes rights-evidence records with `schema: 2` (PR #1810):
the reservation as every version in force during the month, each with its
anchor block and the span it held for, and the rights-file reads split into
training, retrieval and unlabelled blocks. `rights-evidence-checks.mjs` knew
only schema 1, so September's records would have failed on a missing
`as_of`. `evidenceDivergences()` now dispatches on the field: no `schema` is
schema 1 and runs the old rules unchanged (the four August records pass as
before), `2` runs the new ones (a window that is the record's month,
versions distinct and ascending, each in force during the window by the
plugin's own rule, purposes kept in their own block, a named taxonomy),
anything else fails. The version rule is untouched: a schema-2
month is minted once too. Eighteen offline tests, each rule mutation-checked.

## 2026-09-19: a forked proof names several blocks

sn-provenance 1.20.0 sends every digest to every calendar and forks the
proof at the root, so a proof now carries one Bitcoin attestation per
calendar that aggregated it, in different blocks: `tdm-policy v8` commits to
967489 and 967491, the record names 967489. `bitcoinAttestation()` took the
first attestation in serialization order, which was the other one, and
`verify:rights-signals` has been red on main since 2026-09-18 for a record
that is doubly anchored. It now reads every attestation
(`bitcoinAttestations()`, earliest first) and cites the block the record
names when the proof carries it, else the earliest. `verifyRecord()` and the
rights-signal check pass the record's block through; the CLI verifier's
on-chain step follows. Four tests against the real forked proof in this
ledger; single-attestation proofs read as before.

## 2026-09-19: the evidence is verified, not just kept

`rights-evidence/` (plugin 17.0.0, worker 1.21.0: one record per crawler
family per month, the reservation plus who fetched it plus what was crawled)
would have sat in the ledger unchecked, the way `rights-signals/` did until
2026-08-04. `verify-rights-evidence.mjs` now runs in CI after the
rights-signal check: hash, signature, OTS digest and confirmed block through
`verifyRecord()`, then the claim through `rights-evidence-checks.mjs` (kind,
site, month, the UUIDv5 the contents derive, v1 only, a reservation with
hashes, counts that are counts, no month filed twice). Six offline tests pin
the rules, two of them against the ids the plugin's own derivation produces.
An absent directory passes: the first record lands on the first pass after a
month closes.

## 2026-09-18 — the ledger gets a DOI of its own

Zenodo's GitHub integration is on for this repository. It mints a DOI per
GitHub release and nothing per commit, so `ledger-snapshot.yml` tags
`ledger-YYYY-MM` on the first of each month and publishes a release naming
the record count from `index.json`. `.zenodo.json` makes the record a dataset
under CC BY 4.0 with the ORCID creator; `release-attest.yml` keeps to `v*`
tags. The new cron is watched by `check-cron-liveness.mjs` with a monthly
grace. Per-document DOIs are the plugin's (16.1.0); this one is for citing
the ledger as a whole. `.gitattributes` marks the CI, the test files and the
lockfile `export-ignore`, so the archive Zenodo keeps is the ledger and the
verifier, about 1.5 MB, not the scaffolding around them.

## 2026-08-23 — the guard was right; its advice was wrong

`records missing from the index: X; rerun node scripts/build-index.mjs` has
fired three times, and only the first was an index rebuild that had not run:

| when | record | actual cause |
| --- | --- | --- |
| 2026-07-28 | `0ab100ea`, `422f8047` | a genuine rebuild that had not happened |
| 2026-08-17..18 | `045d4cec` | `start-here` converted from a Note to a Page |
| 2026-08-20..22 | `01cea10c` | the About PAGE's v2 written under `notes/` |

For the last two, the suggested remedy **cannot work**. `build-index.mjs` derives
`entries` from the live posts endpoint, so it will never emit a row for a subject
that is no longer a Note, and it must not emit one for a record filed in the
wrong directory. Each time, the one remedy on offer pointed at the one action
guaranteed not to fix it, and CI stayed red for days while the fix was a
one-line declaration.

The condition is unchanged — this guard has never had a false positive, and both
exemption files are still consulted exactly as before. What changed is the
message. It now names all three causes, puts the likeliest first **per record**,
and uses evidence already on disk: a UID that also has records under `pages/` is
a misfiling with near-certainty, which is precisely the About case.

Verified both branches by forcing them: a UID with a `pages/` counterpart reads
as a misfiling, one without reads as a retirement-or-rebuild. The clean tree
still passes, and a passing run still prints what it skipped — an exemption list
that grows in silence is the failure these checks exist to prevent.

## 2026-08-18 — a record outlives its subject

CI had been red since 2026-08-17, alternating between two errors on successive
runs: `records missing from the index: 045d4cec…` and
`coverage drift: gaps=…; stale=start-here`. Both name the same object, and the
alternation was the clue — the two guards in `verify-coverage.mjs` were asking
for opposite things.

`start-here` was converted from a Note to a Page. `build-index.mjs` derives
`entries` from the live **posts** endpoint, so a correct rebuild stops emitting a
row for it. But the reverse-coverage guard (added after the 2026-07-28 incident
where two anchored Notes had records and no rows) requires **every record
directory to have an index row**; and the forward drift guard requires **every
index row to have a live post**. A subject that has left the posts corpus can
satisfy neither at once, so each rebuild flipped the failure to the other guard.

**The record is not the problem, and it is not what changed.** `045d4cec…`
remains exactly where it is — a genesis-anchored v2 claim in bitcoin block
957359, untouched. A signed record is permanent; the *subject* it describes is
not, and nothing in this repo said what to do when the two part ways.

`retired-subjects.json` says it. A retirement is DECLARED — uid, slug, date,
reason, and `record_kept: true` — so the exemption is evidence in the diff rather
than an inference in a script. Both guards consult it, and a passing run now
prints what it skipped: an exemption list that grows in silence is precisely the
failure this repo's checks exist to prevent.

The other half of the same failure needed nothing: `payment-systems-…` was a
genuine gap for a few hours (published 11:41, record committed and confirmed
later the same day), and the guard was right to say so.

## 2026-08-11 — signed pages enter the index (R2A step 4)

The About page was signed today — `pages/01cea10c…/v1.json`, the first record
ever written outside `notes/`. It was also **invisible**: absent from
`index.json`, and therefore outside the record↔index consistency check this
repo's CI runs. CI stayed green over it, because CI only ever checked things
that were indexed. A page record was not wrong; it was unchecked.

- **The UID is read from the panel's own ledger link**, `/tree/main/pages/<uid>`,
  not from any uuid-shaped string in the document. The notes loop can afford the
  loose regex — a published note always renders its panel and the only uuid on
  the page is its own — but an arbitrary page can contain a uuid for any reason.
  Borrowing the loose pattern failed immediately and correctly on first CI run:
  `/music/` carries a uuid with no record behind it, and the coarse matcher read
  that as a signed page whose proof had gone missing. Anchoring on the link also
  confirms the KIND in the same match.
- **`build-index.mjs` discovers signed pages the same way it discovers notes** —
  fetch the site, read the UID out of the rendered page — rather than by walking
  `pages/` on disk. Disk enumeration would publish records with nothing to
  compare them against, and the site→ledger cross-exam is the entire point of
  this file.
- **The one asymmetry with notes, stated because it looks like a missing check:**
  a page with **no UID is normal**, not an error. Signing a page is opt-in per
  page (plugin v10.84.0), so most pages carry no provenance and are skipped in
  silence. The notes loop throws on a missing UID because every published note
  must be signed; the same rule here would fail CI on every ordinary page.
  Conversely, a page that **renders a UID with no record on disk** throws — the
  site claiming a proof that does not exist is exactly what this cross-exam is
  for.
- **`verify-coverage.mjs` holds page rows to the same record↔index checks** —
  newest version, matching `content_hash`, matching OTS status and block. The
  record side reads `?? null` so a record written before worker v1.10.1 (which
  omitted the key rather than writing null) compares equal to the explicit null
  the index always writes. That mismatch is what reddened CI earlier today.
- **The site→ledger reverse-coverage tier is deliberately NOT applied to pages**,
  and says so in the code: with opt-in signing, "a published page with no record"
  is normal rather than a gap. Left silent, the missing tier would read as an
  oversight instead of a decision.
- **Additive by contract**: `pages` is a new top-level key. `entries` rows are
  untouched, because plugin-side readers index into them by shape and a row with
  different fields inside that array would be a silent contract break.

Requires plugin **v10.86.0** to be installed before it finds anything: the UID
this reads only appears in a signed page's HTML once that release's render
lands. Until then the pages section is empty and everything behaves exactly as
before — verified against the current index, which has no `pages` key at all.


## 2026-08-11 — the mirror moved to v2 and the verifier was not told

Every push run since 01:45 failed with:

```
HTTPS key mirror does not match key history — schema: got "sn-provenance-keys-v2",
expected "sn-provenance-keys-v1".
```

**The key material was byte-identical.** Id, algorithm, public key, fingerprint, status
and introduction date all agreed with `keys/key-history.json`, and the DNS pin agreed too.
The only divergence was the version string: the plugin's v10.77.0 ("key history with a
future") moved the served document to **v2**, adding a per-key validity window and an
optional `next_key_commitment`, and this repo — a separate repo, released separately —
kept asserting v1. It went unnoticed until the plugin carrying v2 reached the live site.

`verify:key-pins` now expects `sn-provenance-keys-v2`, deliberately as a **single accepted
version** rather than an allow-list. This is the trust root's mirror; "either shape is
fine" is how a downgrade goes unremarked.

**Bumping the string alone would have traded a loud failure for a blind spot,** because
v2's entire contribution is the validity window and nothing verified it. So the comparison
also asserts:

- `valid_from` agrees with the key history's `introduced_at`.
- `valid_until` is `null` — the key we are still signing with has an open window by
  definition, and a date there contradicts `status: "active"` rather than refining it.
- An **absent** `valid_until` is reported as absent, not collapsed to `null`. A mirror that
  dropped the field would otherwise pass as though it had declared an open window.

**Why this had no test.** The comparison lived inline in `verify-key-pins.mjs`, below a DNS
lookup and a live fetch at module scope — reaching it from a test meant performing both, so
it had none. It moves to `key-pins.mjs` as a pure function over `(document, current)`;
`verify-key-pins.mjs` stays the runner that resolves, fetches and reports. 9 assertions in
`verify/key-pins.test.mjs`.

**Also refreshed `keys/provenance-keys.json`**, the committed copy of the served document,
which was still at v1. Nothing read it — no script imports it, only prose points at the live
URL — which is exactly why it drifted: an artifact with no reader has no guard. It now has
one: the snapshot is held to the same comparison as the live mirror, so the next skew is a
red test rather than a red deploy.

## 2026-08-05 — a pending anchor is a state, not a failed build

`verify:coverage` failed at 11:35 with `anchor is not confirmed for
the-pen-is-not-the-notary`. The Note had been published at 11:28. Seven minutes
into a wait that routinely takes hours, the trust repo declared a problem — and
the check would have kept failing until Bitcoin confirmed, on every publication,
forever. A check that reds the build every time you publish is a check people
learn to ignore, which defeats the only thing this repo is for.

**Pending is now a state.** `anchor-grace.mjs` decides whether an unconfirmed
anchor is young or stuck: within the window (24h by default,
`SN_ANCHOR_GRACE_HOURS` to override) it passes; past it, the build fails **and
names the age** — `pending for 31.4h, past the 24h grace window` — so the report
is actionable rather than binary.

Deliberately narrow, because the point is to keep catching real trouble:

- Only `ots_status: "pending"` waits. Any other value — `failed`, missing,
  misspelled — is a fault regardless of age.
- An entry whose `published_at` is absent or unparseable **fails**. An age that
  cannot be established is unknown, and unknown must not pass as young.
- A future-dated `published_at` fails too: a scheduled post or a clock problem
  is not evidence an anchor is progressing.
- A pass that carries pending anchors **says so** — the run prints which Notes
  are waiting and for how long, so green never reads as "everything confirmed".

The decision is extracted into its own module so it can be tested with an
injected clock; a grace window tested against the wall clock would pass today
and fail at some future hour. 21 assertions in `verify/anchor-grace.test.mjs`,
including the live 11:28/11:35 case and the invariant that a failure always
carries a reason.

**Also rebuilt `index.json`.** The sweep that confirmed the-pen-is-not-the-notary
(block 961,153) committed with `[skip ci]`, so nothing rebuilt the index and
nothing re-ran the checks — the row still read `pending/null` while the record on
disk read `confirmed/961153`. The staleness guard that catches exactly this was
already in place and correct; it simply had not run yet. Rebuilt, so the next
run starts from a consistent ledger.


## 2026-08-04 — index.json carries the rights-signals ledger, so the anchoring gap becomes answerable

`verify:rights-signals` (below) proves every anchored rights-signal claim is
internally sound. It says nothing about whether the surface the site serves
*right now* has been anchored at all — if the Worker stopped re-anchoring a
changed `robots.txt`, the ledger would stay perfectly valid and perfectly stale.
Answering that from outside needs the newest record's hash per surface, and the
rights-signals ledger had no index: a reader had to probe `v1`, `v2`, … until a
404, or spend one of GitHub's 60 unauthenticated tree calls an hour.

- **`index.json` gains a `rights_signals` section** — one row per surface, with
  `slug`, `url`, `version`, `content_hash`, `ots_status`, `bitcoin_block`.
  Derived exactly like the note rows (newest record wins), so `robots-txt`
  correctly lands on v2. One read of a file the ledger already publishes and CI
  already self-heals. Additive to `sn-provenance-index-v1`.
- **`verify:coverage` holds the new rows to the records**, with the same
  anti-stale guard the note rows got this morning: a row pinned to a superseded
  record, a surface missing from the index, a row whose hash or URL disagrees
  with its record, a stale anchor, or a row naming a surface with no records —
  each fails by name with the command that fixes it. Without this the section
  would become exactly the stale mirror that caused today's earlier incident,
  and any consumer trusting it would report drift that is really index staleness.

The consumer is the WordPress side: a Content-Health check comparing each live
surface against its anchored hash. This section is what makes that a single
cheap read. Note what is deliberately NOT here — a heartbeat from the Worker
saying "sweep completed" would be a success-only readout, and this Worker has
exactly that shape (per-signal failures are caught, logged, and stepped over),
so it would report healthy while a surface silently never anchored.

## 2026-08-04 — The rights-signals ledger was signed, anchored, and checked by nothing

A sweep for the `v1.json` hardcode fixed earlier today found no second instance
of it — but found that the repo's **other** ledger had no verifier at all. Four
machine-readable rights surfaces (`robots-txt`, `license-xml`, `tdm-policy`,
`tdmrep-json`), five records, each hashed, signed with the same production
ed25519 key as the Notes and anchored in Bitcoin. No `verify:*` script and no
workflow step read any of it; only `CHANGELOG.md` and `README.md` mentioned it,
in prose. `robots-txt` already had a v2, so the multi-version case had been
exercised there unobserved. All five were checked by hand and verify.

- **`verify:rights-signals`** (new), wired into the workflow. Per record: the
  `.raw` capture hashes to `content_hash`; the signature verifies over those
  same raw bytes under the published key; the OTS proof commits to the hash; a
  `confirmed` record's proof attests the block it claims. Per surface: versions
  contiguous from v1, every version carrying all three of `.json`/`.ots`/`.raw`,
  and no record filed under another surface's slug.
- **Its scope is pinned, because it discovers its own scope.** Listing the
  ledger to decide what to verify means a surface that *disappears* is
  invisible — deleting one had it report "4/4 across 3 surfaces" and pass. The
  four surfaces are now a floor, taken from the writer's own `RIGHTS_SIGNALS`
  list. Additive: a fifth is verified without being listed; none of the four may
  vanish quietly.
- **Re-anchoring an unchanged surface is a failure.** The writer appends only
  when the bytes changed, so two consecutive identical hashes mean dedup did not
  hold — a version burned and a Bitcoin anchor spent on a surface that never
  moved.
- **Deliberately offline, and this is the interesting difference.** A Note's
  record claims *this is the Note's content*, so `verify:pages` holds the served
  page to it. A rights-signal record claims *on this date the surface served
  these bytes*, which a later edit does not falsify. Since the worker re-anchors
  hourly on change, a live comparison would red CI for the window between an
  edit and the next sweep — turning worker latency into a ledger integrity
  failure. Freshness belongs to the worker's monitoring; this script answers
  only whether every anchored claim is internally sound.
- `contiguousFromV1()` moved into `ledger-records.mjs` and is unit-tested; both
  verifiers now state that invariant once.

Each guard was confirmed to fire against a deliberately broken copy — tampered
capture, tampered signature, wrong slug, wrong block, unpublished key,
re-anchored unchanged surface, missing `.raw`, version gap, deleted surface, and
a record attesting to another host. Added as a workflow *step*, not a job, so it
bills no additional rounded minute.

## 2026-08-04 — The first edited Note broke the index, because the index assumed no Note was ever edited

**Root cause:** `scripts/build-index.mjs` read `notes/<uid>/v1.json` — hardcoded.
That held for 29 Notes because none had ever been edited. `start-here` was
edited on 2026-08-04; the Worker appended a correct, signed `v2.json`, and the
index row went on naming v1. `verify-pages.mjs` reads
`v${entry.version}.json`, so it compared the live page against the *superseded*
record and reported `served-page drift for start-here` — the ledger accusing
the site of tampering over its own stale index. It was not a race: the failing
run was the run for the v2 push, with v2 already in the tree.

The failure was permanent, not transient. Every run — including the nightly
schedule — would have stayed red for as long as the edit stood.

- **The index tracks the newest record.** `recordVersions()` /
  `latestRecordVersion()` in the new `ledger-records.mjs` are now the single
  answer to "which record is current?", shared by the index builder, the
  coverage guard, and the offline record verifier. They sort numerically: a
  string sort puts v10 before v2 and reports v9 as the newest record of a
  ten-version Note.
- **A pending edit no longer un-anchors a Note.** A fresh record is `pending`
  for the hours between its commit and its Bitcoin confirmation. The row's
  top-level anchor now names the newest *confirmed* record, and a new
  `anchored_version` field says which one — a row carrying the current text's
  `content_hash` beside an older record's `bitcoin_block`, with nothing saying
  so, reads as a claim that the current text is in that block. `standalone_*`
  continues to report the current record's own OTS state, which for
  `start-here` is honestly `pending`/`null` until its v2 confirms. Additive to
  `sn-provenance-index-v1`; no code outside this repo reads the index.
- **The guard that should have caught it.** `verify:coverage` compared the row
  against `v1.json` too, so it could not see the staleness; its live check
  compares *slugs*, and an edited Note keeps its slug. It now rejects a row
  pinned to a superseded record, by name, with the command that fixes it — the
  bug would have surfaced as "index is pinned to a superseded record" instead
  of as drift.
- **Superseded records stay verified.** `verify:records` checked only the
  version the index named, so pointing the row at v2 would have quietly dropped
  v1 from verification. It now verifies every version on disk and requires them
  contiguous from v1: 30/30 records across 29 Notes, up from 29/29.
- **The commit chain is verified for the first time.** `payload.parent` was
  written but never checked — with one record per Note the link was always
  null-or-genesis and never load-bearing. The chain runs genesis leaf → v1 → v2
  → …, and it is what makes an *edit* auditable rather than merely recorded.
  Note the limit of the end-to-end check: `parent` sits inside the signed
  payload, so a tampered link fails the hash and signature long before the
  chain comparison — the rule only fires on a validly signed record naming the
  wrong predecessor, which cannot be constructed without the signing key. The
  rule is therefore a unit-tested pure function rather than an unfalsifiable
  claim in a script.

## 2026-08-02 — Every site fetch validates its payload, not just its status

**Root cause, confirmed on the runner:** the edge answers GitHub Actions
requests with a **bot-challenge interstitial carrying HTTP 200** — 12,015
bytes titled `"One moment, please..."` in place of a ~119,000-byte Note
(`cf-ray …-SJC`, `cf-cache-status BYPASS`). Neither the status nor the
content-type can see it. It is intermittent: two runs of the *same commit*
five seconds apart disagreed (PR passed, push failed). The 2026-07-29
HTTP 415 and this `<!DOCTYPE html>` JSON parse failure are the same
mitigation wearing different faces.

- **Made a green run mean something.** A pass could not be distinguished from
  a pass that never met a challenge, so consecutive green runs were weak
  evidence the fix worked. Every leg now reports fetches, attempts, challenges,
  which attempt recovered, and the PoP — to stdout, to the GitHub step summary,
  and at the moment a challenge occurs so it survives a later unrelated
  failure. CI keeps any interstitial body it is served as a 30-day artifact:
  a challenge is ASN-based and cannot be reproduced from a residential IP, so
  that artifact is the only route to a real one.
- Replaced the remaining verdict-only assertions with evidence-bearing ones.
  `verify-key-pins` threw a single opaque `"does not match key history"` from
  an 8-way `||`, so a runner that hit it on 2026-08-03 — while the same
  document verified perfectly from a residential IP — could not say whether
  the mirror was wrong or the edge had served something else. It now names
  every diverging field with got/expected, the document's keys and its byte
  count, and keeps the raw bytes. Proven by negative control against a
  deliberately wrong document. `verify-pages` likewise prints the twin
  document rather than only its key names.
- Asserted that the 12 tests CI skips are **only** the live-PHP cross-checks,
  which need the plugin source and are absent by design. Verified by negative
  control — an injected stray `it.skip` fails the step. Without it a broken
  guard could silently skip real tests and still read as green.
- `fetch-site.mjs` now detects the interstitial by `<title>` and by the
  `cf-mitigated` header, treats it as retryable, and names it in the error
  instead of blaming the payload.

- Fixed the CI failure on the `10bc8a21…` record push: the edge answered
  `scripts/build-index.mjs`'s REST call with **HTTP 200 carrying an HTML
  body**, which walked through `if (!response.ok)` and died as
  `SyntaxError: Unexpected token '<', "<!DOCTYPE "...` inside `JSON.parse`.
  The failure discarded the status, content-type, `cf-ray` and body, so the
  edge's actual verdict was unrecoverable after the fact.
- Added `fetch-site.mjs`: one hardened path for every juanlentino.com fetch —
  a named `User-Agent` and `Accept`, an assertion on the payload **shape**
  and not merely the status, three bounded spaced attempts, and an error that
  reports the status, content-type, `cf-ray` and a bounded body snippet.
  14 offline tests cover both observed interception shapes.
- Routed all eight site call sites through it — `build-index`,
  `build-genesis-derivations`, `verify-coverage`, `verify-pages` (page +
  twin), `verify.mjs` (REST + `--from-page`), and `verify-key-pins`, whose
  bespoke 2026-07-29 retry this generalises. The `.json` twin's 404 stays a
  *legitimate absence* via an explicit `tolerate`, so "no twin" and
  "intercepted" can no longer be confused. Blockstream calls are deliberately
  untouched: different origin, different failure mode.
- Rebuilt `index.json` with the `10bc8a21…` row. The failed run never reached
  its self-heal push, so `verify:coverage` was left red on `main` — the
  reverse-coverage guard correctly catching the record the index had lost.
  The ledger stands at **29/29** confirmed Note records.

## 2026-07-24 to 2026-07-31 — Coverage self-heal and rights-signal expansion

- Closed the `index.json` coverage drift that had held CI red since
  2026-07-21 by rebuilding the index from committed records (#1).
- Fixed the missing-index-rows bug, added a reverse-coverage guard, and
  closed a twin whitespace-only false-fallback in page verification (#2).
- Hardened `verify-key-pins.mjs`'s HTTPS mirror fetch with a named User-Agent,
  an `Accept` header, and bounded retry (#3).
- Made the coverage index self-healing in CI: the Worker commits records but
  never writes index rows, so the verify workflow now rebuilds `index.json`
  from the committed files on every run and pushes the healed tree on `main`
  (#4).
- Added confirmed provenance records for rights-signals `robots-txt` (v1,
  v2), `tdmrep-json` (v1), `license-xml` (v1), and `tdm-policy` (v1) —
  the ledger's first four rights-signal anchors, documented in the README.
- Landed four new confirmed Note records
  (`0ab100ea…`, `15240786…`, `422f8047…`, `afdc55c0…`), taking the ledger
  from 24/24 to **28/28** confirmed Note records.

## 2026-07-20 — Provenance ledger hardening

- Added rendered-page extraction, `verify.mjs --from-page`, exact drift tests,
  and scheduled live-page verification.
- Removed generated article TOCs during extraction and added a fail-closed
  public-REST fallback for optimizer-induced, whitespace-only inline-SVG loss.
- Added workflow concurrency so a rapid immutable-record backfill keeps only
  the newest branch verification run.
- Published the historical Merkle v1 algorithm, all 21 v0 payload derivations,
  offline root reconstruction, and per-leaf audit-path verification.
- Unified PHP, ledger JS, and Worker JS on recursive sorted-key canonical JSON;
  genesis verification now understands its Merkle-root hash convention.
- Added one-at-a-time, genesis-linked standalone v1 backfill tooling for the 18
  formerly batch-only notes without changing note content.
- Added `index.json`, live coverage enforcement, and the `24/24` verifier.
- Corrected key documentation; added DNS/HTTPS pin artifacts, a key-history
  chain, verifier, and signed OTS fingerprint-record path.
- Extended key-history verification through the signed fingerprint anchor and
  added an online verifier requiring exact DNS/HTTPS/history agreement.
- Bound every detached OTS proof explicitly to its record `content_hash` and
  added a 24-record offline verification sweep to CI.
- Pinned the verification workflow's checkout and Node setup actions to
  immutable commit SHAs and disabled persisted checkout credentials.
- Enabled GitHub secret scanning, push protection, and Dependabot security
  updates. Protected `main` for administrators too: linear history is required,
  and force-pushes and branch deletion are rejected while the provenance Worker
  may continue normal fast-forward ledger commits.
- Regression-protected the original six confirmed JSON/OTS pairs. The only
  permitted historical JSON change is the controlled genesis signature value;
  its root and OTS proof remain byte-identical.
