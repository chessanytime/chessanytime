# Study Arena — Cloudflare activation and uploads

The GitHub Pages frontend is at `/study/` (Explore → Study). It intentionally
does not display mock studies, use Supabase or save player results to browser
storage. Until the Worker is configured, it displays a waiting message. The
existing Puzzle Arena is unchanged. Do not upload any private book files to GitHub.

## One-time activation (Cloudflare free tier)

1. In Cloudflare, create an R2 Standard bucket named **chessanytime-studies** if
   it does not exist. Keep public access (including r2.dev and public custom
   domains) disabled. Create a D1 database named **chessanytime-studies**.
2. Install/authorize Wrangler using your Cloudflare account. From the repo root,
   copy `cloudflare/study/wrangler.toml` to a local config; fill in the database
   ID Cloudflare gives you and the R2 binding, as shown below. Never commit
   tokens or secrets. Use the existing bucket if already created.
3. Initialize D1 with `npx wrangler d1 execute chessanytime-studies --remote --file cloudflare/study/schema.sql --config cloudflare/study/wrangler.toml`.
4. Deploy via `npx wrangler deploy --config cloudflare/study/wrangler.toml`, and
   set a secret with `npx wrangler secret put STUDY_SESSION_SECRET --config cloudflare/study/wrangler.toml`.
   Enter at least 32 cryptographically random characters (e.g. generated with
   a password manager), not a Lichess token. The secret signs 15-minute Study
   sessions only; Lichess identities are verified server-side.
5. The frontend uses the existing Worker URL
   `https://chessanytime-study.sos-shubham.workers.dev/study-api/`.
   No Cloudflare DNS zone, custom domain, or Worker route is needed. Cross-origin
   requests are explicitly allowed only from the two HTTPS Chess AnyTime origins;
   other website origins are rejected. All private API calls still require a
   verified signed session. Keep the bucket private.
6. Verify `https://chessanytime-study.sos-shubham.workers.dev/study-api/health`
   returns `{"service":"chessanytime-study","version":2}` and an unauthenticated
   call to `/study-api/` returns 401. The chapter-enabled Worker returns
   `"revision":"bookshelf-1"` in health. Test login from the live Study Arena.

Config additions (replace YOUR_D1_ID; no secrets here):
```toml
[[d1_databases]]
binding = "DB"
database_name = "chessanytime-studies"
database_id = "YOUR_D1_ID"

[[r2_buckets]]
binding = "STUDIES"
bucket_name = "chessanytime-studies"
```

## Upload a book

Each PGN game is one puzzle, beginning at its FEN or the initial chess position.
The main line and all legal SAN variations are treated as accepted solutions.
Include solutions where available. Missing or illegal solutions are retained as ungraded diagrams. The original sequence is preserved. Use only content
you own, have permission to distribute, or that is openly licensed.

Use Node.js on your computer, in a clone of this repository:

```bash
node tools/prepare_study.cjs mybook.pgn cover.webp my-book "My Chess Book" draft
node tools/prepare_study.cjs fork.pgn fork.jpg forks "Knight Forks" restricted student1 student2
```

Use a landscape cover (16:9), ideally 1280 × 720 pixels. Existing covers are
center-cropped to the landscape thumbnail without changing the stored image. The tool produces the following local files (the
folder is gitignored):
```
study-upload/
  catalog.json
  my-book/
    puzzles.pgn
    cover.webp
    puzzles.ndjson
    index.json
```

Upload each study's four files under its exact folder in **private** R2 first.
Upload the aggregate catalog last. If the catalog already exists on Cloudflare,
download it into study-upload/ before adding another study, to preserve other
entries. Do not overwrite/destroy previous studies. Each immutable study slug
must retain its exact original puzzle count and ordering; create a new slug
for an edited/reordered PGN so historical cycles remain correct.

To publish or change access, edit the catalog visibility and assigned usernames:
```json
{"studies":[{"id":"my-book","title":"My Chess Book","description":"","total":1200,"cover":"cover.webp","format":"indexed-v1","visibility":"restricted","assigned":["student1","student2"]}]}
```
- public: every verified Lichess user
- restricted: only the listed Lichess usernames (case insensitive)
- draft: hidden from all players until published
- assignment list is also how public books appear in Assigned to Me

### Optional rating level
Set the recommended rating level yourself in the book's catalog entry, for example
`"ratingLevel": "1200–1600"`. It is a display label only, not a restriction or an
automatically estimated rating. Omit it to hide the label. The uploader also accepts
`--rating-level "1200–1600"` after the visibility and assigned usernames.
The updated Worker exposes this metadata; an older Worker does not.

### Optional topic-wise training

Books without explicitly named topics always open as one collection, regardless
of puzzle count. A topic may contain any number of puzzles, without automatic
subdivision. With named topics, players can choose the whole book or a topic.
Add an optional `parts` array to its existing catalog entry:

```json
"parts": [
  {"title":"Knight checkmates","start":1,"end":100},
  {"title":"Rook checkmates","start":101,"end":240},
  {"title":"Queen checkmates","start":241,"end":300}
]
```

Example only: replace the names and ranges with the book's actual topics.
Ranges must be inclusive, contiguous, non-overlapping, and cover exactly 1
through the declared total. Keep puzzle numbering unchanged. The packer detects
contiguous `[Topic "..."]` or `[Chapter "..."]` tags when present on
every game. Alternatively supply a JSON file containing just the parts array
via `--parts parts.json` after the visibility/assigned arguments. Do not guess
chapter boundaries from game titles. If no valid named parts are available,
the frontend opens the whole book directly. A single explicitly named topic is
also valid. No automatic numbered blocks are created.

Deploy the updated Worker (health revision `bookshelf-1`) once to expose named parts
from the private R2 catalog. No D1 migration, new binding, secret, or puzzle
re-upload is needed. Existing cycles retain their original puzzle numbering.
Part completion and whole-book completion share the same per-puzzle results;
reports and new cycles still unlock only after the entire book is finished.

Access is checked on every request, including cover and puzzle requests.
The frontend reuses a short-lived signed Study session within the browser tab
only while the matching Lichess token is present, and preloads the next puzzle
with a fresh access/checkpoint check before displaying it. Catalog permissions
are always read from R2, never cached across requests.
Catalog metadata is private in R2. D1 contains only player cycles, per-puzzle
first outcomes, and attempt checkpoints. No Supabase changes.

A player's result is final once they finish the solution or reveal it; a wrong
move makes the completed attempt incorrect, and a hint without a wrong move
makes it assisted. The first recorded final result and time are immutable
within each cycle. Incomplete cycles remain selectable when starting a new
cycle; deleting history requires a clear confirmation. Reports unlock on full
completion and compare completed cycles on the website. The bookshelf shows
accuracy for every completed attempt (correct first results divided by total puzzles).
Only one authorized puzzle is sent to the browser at a time, not the entire
PGN; its recorded solution tree is client-visible to support efficient practice,
not suitable for high-stakes examinations. The dedicated admin page is deferred.

## Tests

`node --test tests/study-parser.test.cjs tests/study-api.test.mjs tests/study-session.test.mjs` (Node 24+).
The API test uses in-memory SQLite/R2 and mock Lichess authentication; it is
not a substitute for verifying the live Cloudflare account after activation.

### Chapter names and ungraded positions
PGN `[ChapterName "Italian Main line 1"]` is an optional display title for the individual puzzle. It is separate from Topic/Chapter grouping tags. Missing titles are hidden.
Positions without a recorded solution, invalid initial positions, or illegal solution moves are preserved in the original sequence as ungraded diagrams. Next marks them reviewed, so they do not block completion; accuracy excludes them. Malformed FEN that cannot describe an eight-by-eight board is displayed as an empty diagram with an explicit warning.
For an existing D1 database, run `migrate-unavailable.sql` once before deploying the updated Worker. The migration retains the previous results table as a backup. Verify existing result counts before and after migration. Health reports revision `chapter-positions-1`.
The updated bulk uploader or CLI must repack PGNs to include chapter titles and ungraded position flags. Do not change existing study numbering or silently replace a book with different positions.

## Study Manager browser upload and recoverable deletion

Deploy the updated `cloudflare/study/worker.mjs` to the **existing**
`chessanytime-study` Worker. Preserve the existing private R2/D1 bindings
and session secret. No new database migration is required for this release.
Health should report `revision: "study-manager-upload-1"`.

Open https://chessanytime.in/admin/studies.html and sign in with the existing
administrator's Lichess account. The existing server-verified administrator
check is unchanged. Use **Add study** to select a PGN and cover, preview the
puzzle count, ungraded positions and named topics, and choose the title,
unique ID, recommended rating, description, visibility and assigned users.
Draft is the default. Maximum per upload: 5 MiB PGN, 2 MiB cover, 12 MiB packed
puzzles, 20,000 puzzles. Split larger PGNs into separate studies.

The browser uses the same PGN parser as the CLI; the server validates bounds,
the index, metadata and image format, saves all four objects to a unique
immutable private R2 prefix, then conditionally updates the catalog. Existing
books retain their original storage paths. Duplicate IDs (including deleted
studies) are rejected. Do not manually overwrite an uploaded study's packed
positions or remove its storagePrefix.

**Delete study** requires typing the exact ID. This removes access by all
players, keeps the original files and student progress, and marks the entry as
deleted/draft. Use the Deleted / recoverable filter and Restore to draft to
recover it. Publish separately when ready. No permanent purge is exposed.
The manager disables upload/delete until the updated Worker advertises support.


## Divide studies by puzzle count

The Study Manager accepts three grouping options for new PGNs: automatic named
topics, one collection, or **Split by puzzle count**. For example, 250 puzzles
with a size of 100 produce ranges 1–100, 101–200 and 201–250. Preview the ranges
before upload. The PGN, packed positions, index and puzzle IDs are not changed.
The largest studies may be divided into at most 200 numbered parts.

For existing studies, choose the study in **Edit study → Study parts**, select
a grouping mode, preview ranges, then **Apply grouping** and confirm. This
changes only catalog metadata, preserves the original named ranges for later
restoration, and does not update any D1 records or immutable puzzle files.
Previously saved puzzle deep links are matched to the new containing range.

To enable editing existing studies, deploy the updated Worker to the existing
`chessanytime-study` service, preserving its bindings and secret. Health
should report `revision: "study-manager-parts-1"`. The manager checks the
`partGrouping` capability and disables existing-study grouping until it is
supported. New upload range grouping also works with the previous
upload-capable Worker, but the original named topics are saved separately only
with the newer API. No D1 migration or R2 object rewrite is needed.

For command-line preparation, alternatively use `--part-size 100` in place
of `--parts parts.json`. All puzzles remain in their original numbering.
