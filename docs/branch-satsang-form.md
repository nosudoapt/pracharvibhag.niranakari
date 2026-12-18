# Branch / Satsang Requirement form

Public form: **`/branch-satsang`** (`public/branch-satsang.html`)
Admin tracker: **`/admin/branch-satsang`** (`app/admin/branch-satsang/page.js`)

This is the second of the two new duty-roster forms. It captures what each branch
needs, so the monthly duty list can be generated from real requirements instead of
guesswork.

## What the branch fills

1. **Branch details** (once per submission): branch name, branch code, zone
   (searchable from `zones-data.js`), sector for special zones, city, full
   address, location type, Mukhi / branch incharge name and 10-digit mobile.
2. **Satsang schedule**: the seven day chips (Monday → Sunday, Monday first).
   Selecting a day opens a panel; each panel holds up to **4 satsang cards**, and
   each card asks only:
   - category (Regular / Main / Bal / Mahila / EMS)
   - start time, end time (hour + minutes chosen from 00 / 15 / 30 / 45 only)
   - morning or evening (auto-filled from the start time, still editable)
   - **main language** (Hindi / English / Punjabi / Mixed) — shown as the
     highlighted field

There is **no reference number and no confirmation message** after submit — the
page just switches to a quiet "Submitted" state.

## How it is stored

Same table and pipeline as the existing public forms (`submissions`), so the same
rate limiting (5 requests / minute / IP), tag stripping and validation apply.

```
category  = 'branch-satsang'
name      = Mukhi / branch incharge name
phone     = Mukhi mobile
zone_no / zone_name / zone_type / sector_* / *_incharge_name  = zone data
payload   = { branchName, branchCode, city, address, locationType,
              satsangs: [{ day, dayName, category, startTime, endTime,
                           durationMin, session, language }],
              days, satsangCount, mukhiName, mukhiPhone }
```

`day` is stored the same way as `duty_satsangs.day_of_week` (**0 = Sunday**) so it
can feed the duty engine directly. Shared constants + validation live in
`lib/branch-satsang.js` and are unit-tested in `test/branch-satsang.test.js`.

## Admin tracker

`/admin/branch-satsang` shows:

- headline counts — branches submitted, satsangs reported, zones covered / pending
- **coverage by zone** — every zone from the roster marked done or pending, with
  All / Done / Pending filters; clicking a zone filters the table
- submission table — Mukhi, branch + code, zone, days, satsang count, categories,
  submitted time; clicking a row expands all satsangs, address and mobile
- filters — search, zone, day of week, satsang category, morning/evening,
  language, page size
- **branches not yet submitted** — compared against the Duty Roster branch master
  (`duty_branches`); if the master is empty the panel says so and zone coverage is
  the source of truth
- CSV download — `/api/admin/branch-satsang/export`, one row per satsang, ready to
  hand to the duty-roster engine

APIs (both admin-only, `requireAdminSession`):

- `GET /api/admin/branch-satsang?q=&zone=&day=&category=&session=&language=&sort=&order=&page=&limit=`
- `GET /api/admin/branch-satsang/export`

## Run the checks

```bash
node --test test/branch-satsang.test.js
node scripts/branch-satsang-dom-check.mjs   # jsdom smoke test of the public form
```
