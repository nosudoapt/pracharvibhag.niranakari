# Local mock duty data (no database writes)

This folder holds the **local-only** mock dataset and sample runner for the
Sunday general-satsang planner (`lib/duty-sunday-planner.js`).

Nothing here writes to the live database or changes a real record. The runner
only performs `SELECT`s to reuse the existing sector names and pracharak
records; all branches, limits, languages, unavailable dates and history counts
are generated deterministically from a fixed seed.

## Run

```bash
node --env-file=.env.local scripts/mock/run-sample-lists.mjs
```

Outputs:

- `scripts/mock/out/2027-01.json` — January 2027 (5 Sundays)
- `scripts/mock/out/2027-02.json` — February 2027 (4 Sundays)

Each file contains the full assignment list, per-branch outside counts,
unfilled slots with blocker counts, and the summary.

## Mock model (Step 1 fields)

Branches (190, names prefixed `MOCK`):

| Field | Meaning |
|---|---|
| `id`, `name`, `sectorId` | Real sector spread, mock branch identity |
| `category` | `general` |
| `dayOfWeek` | `0` (Sunday) |
| `satsangId`, `satsangName` | One Sunday general satsang per branch |
| `requiredCount` | `1` |
| `language` | `null` (any) or `hindi` / `punjabi` / `english` |
| `outsideCountLast3Months` | 0–5, used for the “give 2 first” fairness rule |

Pracharaks (real records, mock attributes):

| Field | Meaning |
|---|---|
| `languages` | `general` (wildcard) or 1–2 of hindi/punjabi/english |
| `maxPerWeek` | 1–2 |
| `maxPerMonth` | 3–6 (feasible for 190 branches / 109 pracharaks) |
| `unavailable` | 0–2 date ranges / dates in Jan–Feb 2027 |
| `recentOutsideCount` | 0–8, rotation history |

## Rules exercised by the planner

- 1st Sunday: discourse, no pracharak.
- 5-Sunday month: `2L, 3O, 4L, 5O`.
- 4-Sunday month: `L-O-L` (1 outside) or `O-L-O` (2 outside).
- Every branch gets its **first** outside duty before any branch gets a second.
- O-L-O (the second outside duty) goes first to branches with the fewest
  last-3-month outside duties.
- Local slots are always `Local Pracharak` and never unfilled.
- If there is no capacity for a branch's second outside duty, that Sunday is
  `Local Pracharak` (not `Unfilled`).
- `Unfilled` is used only when a first outside duty cannot be filled, or a
  planned second one cannot be filled.
- Hard limits: max/week, max/month, unavailable dates, one duty per day,
  language match.
- Assignment uses a max-flow matcher (`lib/duty-assignment-flow.js`) so monthly
  limits are spread and the last Sunday does not run out of pracharaks.
- A sector-level satsang produces one slot per Sunday, never one per branch.

## Tests

```bash
node --test test/duty-sunday-planner.test.js test/duty-mock.test.js
```
