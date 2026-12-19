# Design & Product Guide

This document covers the UI, UX, data model and scheduling rules for the work delivered in this branch. It is the reference for anyone changing the branch-requirement form, the admin trackers, or the Sunday duty planner.

---

## 1. Product surfaces

| Surface | Route | Audience | Purpose |
|---|---|---|---|
| Branch / Satsang Requirement form | `/branch-satsang` (`public/branch-satsang.html`) | Branch Mukhi / incharge (public) | Collect branch details and its weekly satsang schedule |
| Branch requirement tracker | `/admin/branch-satsang` (`app/admin/branch-satsang/page.js`) | Admin | Coverage by zone, submissions, CSV download |
| Duty roster admin | `/admin/duty` (`app/admin/duty/page.js`) | Admin | Generate/review/commit duty lists, masters, tours, preferences, data quality |
| Sunday Planner preview | `/admin/duty` → **Sunday Planner** tab (`app/admin/duty/SundayPlannerPreview.js`) | Admin | Read-only, mock-data preview of the new Sunday general-satsang planner |

The Sunday planner is **not yet wired to live generation or the live database**. The preview uses deterministic mock data built from real sector names and pracharak records, and writes nothing.

---

## 2. Design tokens

### Colour

| Token | Value | Use |
|---|---|---|
| Primary | `#2563EB` / gradient `#3B82F6 → #1D4ED8` | Primary actions, active nav |
| Primary soft | `#EFF6FF` / `#EEF2FF` | Selected states, info pills |
| Ink | `#0F172A` | Headings |
| Body | `#334155` / `#1F2937` | Body text |
| Muted | `#64748B` / `#94A3B8` | Secondary text, hints |
| Border | `#E5EAF1` / `#DBE3EC` | Cards, inputs, tables |
| Background | `#F8FAFC` | Admin canvas |
| Success | `#15803D` on `#F0FDF4` | Assigned/local/committed |
| Warning | `#B45309` on `#FFFBEB` | Preview banner, pending, unfilled |
| Danger | `#B91C1C` on `#FEF2F2` | Errors, cleared, missing first duty |
| Info | `#3730A3` on `#EEF2FF` | Outside pracharak |
| Discourse | `#7C3AED` on `#F5F3FF` | 1st-Sunday discourse |
| Local | `#0F766E` on `#F0FDFA` | Local Pracharak |
| Unfilled | `#B91C1C` on `#FEF2F2` | Unfilled |

### Type

- UI font: **Inter**, system fallbacks.
- Display font (public form): **Space Grotesk** for `h1`.
- Scale: `1.5rem` stat values, `1.25–1.35rem` screen titles, `0.9–0.95rem` body, `0.72–0.8rem` labels/pills.
- Labels are uppercase, `0.72rem`, `700`, `0.04–0.05em` letter-spacing.

### Spacing / radius / shadow

- Spacing steps: `4, 8, 10, 12, 14, 16, 18, 24, 32`.
- Radius: inputs `10–12px`, cards `14–16px`, pills `999px`, drawers `20px`.
- Shadow: `0 1px 3px rgba(15,23,42,0.05)` for cards, `0 18px 50px` for the public form card.

---

## 3. Component inventory

| Component | Notes |
|---|---|
| Page shell | Sticky topbar, 248px sidebar on desktop, stacked on small screens |
| Stat card grid | `repeat(auto-fit, minmax(140px, 1fr))` |
| Panel | White card with border, radius 16, subtle shadow |
| Table | Sticky header, `0.72rem` uppercase headers, row hover, horizontal scroll |
| Pill / tag | Bordered, colour-coded, `999px` radius |
| Segmented control | Month tabs and zone filters |
| Banner | Amber “Preview only” / warning banners |
| Empty state | Dashed border, centred muted text |
| Toast | Bottom-right, success/error variants |
| Drawer | Right-side detail/edit panel |
| Inline hints | Muted, `0.8rem`, line-height 1.5 |

---

## 4. UX principles

1. **No dead ends on public forms.** The public branch form has no “Home” link (it previously sent public users to the admin login). Submission ends in a quiet success state.
2. **Bilingual labels where the audience is public.** English + Hindi on the branch form.
3. **Explicit states.** Every planned duty is one of: Discourse, Local Pracharak, Outside with a name, or Unfilled. Nothing is silently blank.
4. **Local is first-class.** A local slot needs no pracharak record and is never “Unfilled”.
5. **First before second.** Every branch gets its first outside duty before any branch gets a second.
6. **Second shortfall is Local, not Unfilled.** Unfilled is reserved for a missing first duty or a planned duty that genuinely could not be staffed.
7. **Fair, explainable allocation.** The fewest-past-outside branches get the second outside duty first.
8. **Read-only previews are labelled.** The Sunday planner preview clearly says it is mock data and writes nothing.

---

## 5. Public branch form

File: `public/branch-satsang.html`

- Header: logo + “Public form” pill.
- Section 1 — Branch details: branch name/code, zone search, sector (special zones), city, full address, location type, Mukhi name/mobile.
- Section 2 — Satsang schedule: day chips (Monday-first), up to 4 satsangs per day, each with category, start/end time, morning/evening and main language.
- Time input is **hour + minute selects**, not a native time picker. Minutes are limited to `00 / 15 / 30 / 45`, so phone and laptop behave the same.
- Area/Locality was removed; City + Full Address remain.
- Submit is sticky at the bottom on small screens; the success state offers “Submit another branch”.

Category labels: Regular Satsang, Main Satsang, **Bal Satsang**, **Mahila Satsang**, EMS.

---

## 6. Admin branch tracker

File: `app/admin/branch-satsang/page.js`

- Stat cards: branches submitted, satsangs reported, zones covered, zones pending.
- Coverage-by-zone chips with All / Done / Pending filters.
- Submissions table: Mukhi + branch, zone/sector, days, satsang count, categories, submitted time.
- Row expansion: mobile, city, address, location type, per-satsang detail.
- Filters: search, zone, day, category, session, language, page size.
- CSV export: `/api/admin/branch-satsang/export`.
- “Area/Locality” is gone from the tracker; the expanded row shows **City** only.

---

## 7. Sunday planner preview

Files:

- UI: `app/admin/duty/SundayPlannerPreview.js`
- API: `app/api/admin/duty/planner-preview/route.js`
- Planner: `lib/duty-sunday-planner.js`
- Matcher: `lib/duty-assignment-flow.js`
- Mock builder: `lib/duty-mock.js` (re-exported by `scripts/mock/mock-build.mjs`)

UI:

- Amber **Preview only** banner: deterministic mock data, real sector/pracharak names, no database writes.
- Month tabs: January 2027 (5 Sundays) and February 2027 (4 Sundays).
- Sector dropdown.
- Stat cards: branches, outside filled/total, unfilled, branches with 0/1/2 outside.
- Sector sheet: branch × Sunday table with Discourse / Local Pracharak / Outside name / Unfilled cells, plus an outside count.
- Rules card listing the scheduling rules.

API: admin-only (`requireAdminSession`), `GET /api/admin/duty/planner-preview`.

---

## 8. Planner rules

| Rule | Behaviour |
|---|---|
| 1st Sunday | Sadguru Mata Ji’s discourse — no pracharak |
| 5-Sunday month | 2nd Local, 3rd Outside, 4th Local, 5th Outside |
| 4-Sunday month | `L-O-L` (1 outside) or `O-L-O` (2 outside) |
| Fairness | O-L-O (the second outside duty) goes to branches with the fewest outside duties in the last 3 months |
| First before second | Every branch gets a first outside duty before any branch gets a second |
| Local slots | Always “Local Pracharak”; never need a pracharak record; never Unfilled |
| Outside slots | Exactly one named active pracharak |
| Unfilled | Only when a first outside duty is missing, or a planned second cannot be filled |
| Hard limits | Max per week, max per month, unavailable dates, one duty per pracharak per Sunday, language match |
| Sector-level satsang | One slot per Sunday, never one slot per branch |

### Assignment method

1. Build one outside-slot set per branch: first pass = one per branch; second pass = extra slots for the fewest-past-outside branches.
2. Try a single combined max-flow matching for all branch outside duties. If it covers every first duty, use it.
3. Otherwise fall back to firsts-only, then seconds-only if all firsts are covered.
4. Max-flow enforces monthly capacity, one-per-Sunday, availability and language.
5. Sector-level satsangs are matched after branch duties.

---

## 9. Data model

### Live tables used by the existing roster

- `duty_sectors`, `duty_branches`, `duty_satsangs`, `duty_pracharaks`
- `duty_preferences`, `duty_branch_pracharaks`, `duty_tours`
- `duty_lists`, `duty_assignments`, `duty_rule_config`, `duty_audit`

### Mock fields used by the Sunday planner (not yet migrated live)

| Object | Field | Purpose |
|---|---|---|
| Branch | `category` | `general` |
| Branch | `language` | `null`/`any`, `hindi`, `punjabi`, `english` |
| Branch | `outsideCountLast3Months` | Fairness ordering for second outside duties |
| Branch | `satsangId`, `satsangName` | One Sunday general satsang per branch |
| Branch | `requiredCount` | 1 |
| Pracharak | `languages` | `general` wildcard or 1–2 languages |
| Pracharak | `maxPerWeek` | 1–2 |
| Pracharak | `maxPerMonth` | 3–6 |
| Pracharak | `unavailable` | date list or `{startDate,endDate}` ranges |
| Pracharak | `recentOutsideCount` | Rotation order |

To make 190 branches feasible for 109 pracharaks, the mock uses `maxPerMonth` 3–6. With 2–5 the same planner correctly reports 10 unfilled in February; it does not silently overbook.

---

## 10. Validation, errors and empty states

- Public form: inline error box, field-level browser validation, 10-digit mobile guard, end-after-start time check, duplicate-free time selects.
- Public submit: 15s timeout, network error message, disabled button while submitting.
- Admin pages: 401 → redirect to `/admin/login`; empty states for no rows/no sectors; toast for success/failure.
- Planner preview: loading state, error state, “No sector sheet available”, and a clear mock-data banner.
- Unfilled duties carry a reason (`first_outside_unfilled`, `second_outside_unfilled`, `no_first_outside`, `sector_satsang_unfilled`).


---

## 11. Accessibility & responsive behaviour

- Every input has a label; time selects have `aria-label`s.
- `aria-live` on success and error boxes; `role="status"` on toasts.
- Focus-visible outlines on chips, buttons and submit.
- Tables scroll horizontally on small screens; stat grids and forms collapse to one column.
- Public form uses a sticky submit bar with a safe bottom offset.
- Colour is paired with text labels (never colour-only state).

---

## 12. Testing

| Command | Covers |
|---|---|
| `node --test test/duty-sunday-planner.test.js test/duty-mock.test.js` | 19 tests: 4/5-Sunday patterns, first-before-second, fairness, hard limits, unavailable dates, language, one-per-Sunday, sector-level single slot, determinism |
| `node --test test/branch-satsang.test.js` | Branch form payload helpers |
| `node scripts/branch-satsang-dom-check.mjs` | jsdom smoke test of the public form + time selects |
| `npm run build` | Production compile of all app routes/components |

Sample lists:

```bash
node --env-file=.env.local scripts/mock/run-sample-lists.mjs
```

Outputs: `scripts/mock/out/2027-01.json`, `scripts/mock/out/2027-02.json` (ignored by git — they contain real names).

---

## 13. Deployment

- Repository: `github.com/nosudoapt/pracharvibhag.niranakari.git`, branch `main`.
- Vercel deploys `main` automatically.
- The Sunday planner preview is admin-only. The public branch form and admin tracker are live.
- No live database writes are performed by the preview or mock scripts.

---

## 14. Known limitations / next steps

1. The Sunday planner is mock-only; it is not yet wired to `duty_lists`/`duty_assignments` or live generation.
2. New live fields still need a migration: `duty_satsangs.category/language/branch_id/required_count`, `duty_pracharaks.languages/max_per_week/max_per_month`, and `duty_pracharak_unavailability`.
3. `duty_branches` is still empty in live data; the 190-branch import is the next data step.
4. WhatsApp notifications and sector-wise Excel distribution are not implemented.
5. The existing duty engine (`lib/duty-engine.js`) is unchanged; the new planner is a separate pure module.


---

## 15. Feature branch: combined Sandbox workspace

Branch: `feature/duty-sandbox-combined`

### Combined navigation

The Duty Roster sidebar is reduced to four groups:

1. **Plan** — Duty List & Sunday Planner (one screen, two sub-tabs).
2. **Master Data** — Branches, Satsangs & Pracharaks (sub-tabs: Branches & Satsangs, Pracharaks, Preferences).
3. **Operations** — Tours & Data Quality (sub-tabs: Data Quality, Unavailable Dates).
4. **Account** — Back to Admin, Logout.

### Sandbox behaviour

- Data lives in browser `localStorage` (`snm_duty_sandbox_v1`). No live DB reads/writes from the workspace.
- **Load 10 satsangs / 5 pracharaks** loads a ready demo; **Reset sandbox** returns to the small default.
- Branches and satsangs are combined in one tab: a branch is shown with its own satsangs, and the Add Satsang form sits in the same screen.
- Each branch and satsang has a **Local pracharak name** field (with pracharak-master suggestions). When set, local slots show that name; otherwise they show “Local Pracharak”.
- Pracharak Master has name, contact, sector, languages, max/week, max/month, unavailable dates/ranges, recent outside count.
- Preferences are stored and shown; generation currently relies on hard limits, language, availability and the Sunday rules.

### Generation

`generateSandboxMonth()` in `lib/duty-sandbox.js`:

1. Takes each branch’s Sunday general/main satsang and runs `generateSundayDutyPlan()` (discourse → local/outside rules, first-before-second, fairness, hard limits).
2. Runs all other satsangs for the selected month using max-flow, respecting remaining monthly capacity, language, availability and one duty per pracharak per day.
3. Returns one combined duty list plus the Sunday planner sheet for the same month.

### Local sandbox test

1. Open `/admin/duty` on the feature branch.
2. Go to **Master Data** → **Branches & Satsangs**, add a branch and its satsangs (or click **Load 10 satsangs / 5 pracharaks**).
3. Add pracharaks with limits and unavailable dates.
4. Go to **Plan**, choose Jan 2027 or Feb 2027, click **Generate duty list**.
5. Check the Duty List and Sunday Planner tabs.

### Tests

`node --test test/duty-sandbox.test.js` covers the 10/5 demo, local-name propagation, complete January generation, growth with master data, quality checks and unavailable dates.

