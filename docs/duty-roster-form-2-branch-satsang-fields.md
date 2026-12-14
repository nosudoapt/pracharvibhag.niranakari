# Duty Roster — FORM 2: Branch / Satsang Requirement — Field List

**Purpose:** for every branch (satsang location) that needs a pracharak — describes
*where* the duty is, *when* it happens and *what kind* of pracharak is required.
**Filled by:** branch incharge / Mukhi / Sanyojak (public form on website) or admin.
**How the algorithm uses it:** these rows become the *slots* in `lib/duty-engine.js`.
One branch can have many satsangs; one satsang has one schedule.

> **To the authorities:** the last column is for you. Please write
> **K** = keep, **D** = drop, or the **new name** you want.
> Anything left blank is treated as "keep as proposed".

Database target: `duty_branches` + `duty_satsangs` (already live in the system).
**Sections 1–2 and 6 are filled once per branch. Sections 3–5 repeat for every satsang held at that branch.**

**Legend — Req. column**
`M` = mandatory, `O` = optional, `C` = conditional, `A` = admin/internal only, `X` = auto/computed.

---

## Section 1 — Branch identity (once per branch)

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 1 | Branch ID | Auto (UUID) | X | System | Unique key for every duty slot | |
| 2 | Branch name | Text, max 200 chars | M | Branch | Printed on duty list | |
| 3 | Branch code | Text, unique (e.g. BR-001) | M | Admin | Short code in exports / registers | |
| 4 | Zone number | Search (zone no. or area name) | M | Branch | Grouping for every report | |
| 5 | Sector | Dropdown from selected zone | C | Branch | Required for special zones | |
| 6 | Area / locality | Text | M | Branch | Shown on duty slip, locality scoring | |
| 7 | City | Text | M | Branch | Distance & travel planning | |
| 8 | Full address | Textarea | M | Branch | Pracharak must be able to reach it | |
| 9 | Nearest landmark | Text | O | Branch | Last-mile guidance | |
| 10 | Google Maps link | URL | O | Branch | Travel time estimation | |
| 11 | Location type | Dropdown: Urban / Semi-urban / Rural / Village (Kheda) | M | Branch | Tier matching, travel allowance logic | |
| 12 | Branch established since (year) | Number | O | Branch | Context only | |

## Section 2 — Branch contacts (once per branch)

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 13 | Mukhi / Branch Incharge name | Text | M | Branch | Duty confirmation & escalation | |
| 14 | Mukhi mobile | 10 digits | M | Branch | Duty confirmation call | |
| 15 | Sanyojak name | Text | O | Branch | Coordination for Main Satsang | |
| 16 | Sanyojak mobile | 10 digits | C | Branch | Coordination | |
| 17 | Alternate contact person + mobile | Text + 10 digits | O | Branch | Backup on the satsang day | |
| 18 | Branch email | Email | O | Branch | Written communication | |

## Section 3 — Satsang schedule (repeat for every satsang at this branch)

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 19 | Satsang name | Text | M | Branch | Shown on duty list | |
| 20 | Satsang category | Dropdown: Regular / Main Satsang / Bal Samagam / Mahila Samagam / EMS | M | Branch | Decides which pool + capability is used | |
| 21 | Day of week | Dropdown Sunday–Saturday | M | Branch | Slot generation | |
| 22 | Week(s) of month | Multi-select: 1st / 2nd / 3rd / 4th / 5th / Every week / Last week | M | Branch | Controls how many slots per month | |
| 23 | Frequency | Radio: Weekly / Fortnightly / Monthly / One-off | M | Branch | Slot generation | |
| 24 | One-off / special date | Date | C | Branch | Samagam, anniversaries | |
| 25 | Start time | Time (HH:MM) | M | Branch | Duty slip + same-day clash check | |
| 26 | End time / duration (minutes) | Time or number | M | Branch | Back-to-back duty prevention | |
| 27 | Session type | Radio: Morning / Evening | M | Branch | Time preference matching | |
| 28 | Language of satsang | Dropdown: Hindi / English / Punjabi / Mixed | M | Branch | Language-specialization matching | |

## Section 4 — Requirement per satsang (the core of the roster)

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 29 | Satsang importance rating | Dropdown: 1 · Most important / 2 · Normal / 3 · Small | M | Branch (approved by Admin) | Hard rule: a Tier 3 pracharak cannot take a rating 1 satsang | |
| 30 | How many pracharaks needed per satsang | Number (default 1) | M | Branch | One slot per pracharak; drives total duty count | |
| 31 | Minimum tier required | Dropdown: Tier 1 / Tier 2 / Tier 3 / Any | M | Branch | Alternative to rating; whichever is stricter wins | |
| 32 | Required specialization | Multi-select: Hindi / Punjabi / Ramcharitmanas / Bhagavad Gita / Quran / Psychology / General / Any | M | Branch | Hard rule for scripture-specific satsang | |
| 33 | Is a Main Satsang speaker needed? | Radio: Yes / No | M | Branch | Local pool gets priority, then open pool | |
| 34 | Predefined local pracharak | Search by name / mobile (optional) | O | Branch | This person gets the slot automatically | |
| 35 | Expected attendance (gathering size) | Number | O | Branch | Capacity planning, rating sanity check | |
| 36 | Number of saints expected | Number | O | Branch | Same as above | |

## Section 5 — Venue facilities (repeat per satsang, or once per branch if same)

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 37 | Venue type | Radio: Indoor / Outdoor | M | Branch | Outdoor needs different capability | |
| 38 | Seating capacity | Number | O | Branch | Space for large samagam | |
| 39 | Sound system | Dropdown: Fixed / Rented / None | M | Branch | Ties to feedback questions | |
| 40 | Number of microphones | Number | O | Branch | Equipment check before duty | |
| 41 | Projector / screen available | Radio: Yes / No | O | Branch | EMS / Bal requirement | |
| 42 | Banner / backdrop installed | Radio: Yes / No | O | Branch | Matches the feedback form question | |
| 43 | Scripture available at venue | Radio: Yes / No | O | Branch | Scripture-based discourse | |
| 44 | Washroom facility | Radio: Yes / No | O | Branch | Mahila / Bal satsang suitability | |
| 45 | Parking available | Radio: Yes / No | O | Branch | Logistics note | |
| 46 | Power backup / inverter | Radio: Yes / No | O | Branch | Outdoor evening satsang | |

## Section 6 — Access & logistics (once per branch)

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 47 | Distance from sector HQ | Number (km) | O | Branch | Locality scoring, travel cost | |
| 48 | Travel time from city | Number (minutes) | O | Branch | Outstation duty feasibility | |
| 49 | Nearest railway station / bus stop | Text | O | Branch | Outstation travel instructions | |
| 50 | Pickup required for pracharak? | Radio: Yes / No | O | Branch | Logistics responsibility | |
| 51 | Pickup point and time | Text + time | C | Branch | Duty slip detail | |
| 52 | Stay / accommodation available for outstation pracharak? | Radio: Yes / No | O | Branch | Outstation duties | |
| 53 | Accommodation address & contact | Textarea | C | Branch | Outstation duties | |
| 54 | Is this an outstation branch? | Radio: Yes / No | M | Branch | Outstation pool routing | |

## Section 7 — Exceptions

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 55 | Blackout dates (no satsang) | Repeater: From, To, Reason | O | Branch | Prevents generating impossible slots | |
| 56 | Special event / samagam dates | Repeater: Date, Event name, Extra pracharaks needed | O | Branch | Additional slots + higher rating | |
| 57 | Branches sharing the same pracharak pool | Multi-select branch master | O | Admin | Pool-based allocation for Main Satsang | |
| 58 | Branch-level notes | Textarea | O | Branch | Human review | |

## Section 8 — Verification & admin records

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 59 | Submitted by (name / mobile) | Text + 10 digits | M | Branch | Accountability of the requirement | |
| 60 | Verified by / Verified on | Text + date | A | Admin | Trust level of the requirement | |
| 61 | Active status | Toggle | A | Admin | Closed / merged branches drop out | |
| 62 | Effective from / to | Date range | A | Admin | Temporary schedule changes (e.g. renovation) | |
| 63 | Last updated | Timestamp | X | System | Audit | |

---

## Notes for the authorities

1. **Field 29 (satsang rating) is the single most important number.** It decides
   which pracharaks are even allowed to be sent. Please fix a simple written
   definition — e.g. *1 = Main Samagam with 500+ gathering, 2 = normal weekly
   satsang, 3 = small / kheda satsang* — and keep it identical for all branches.
2. **Field 30 (how many pracharaks needed) sets the total work.** Total monthly
   duties = sum over all satsangs of (occurrences × pracharaks needed). With ~190
   pracharaks this must be balanced against their monthly targets, otherwise the
   list will either be overloaded or have unfilled slots.
3. **Fields 21–23 must be exact.** A wrong week-of-month or frequency generates
   wrong slots for the whole month, and manual fixing after generation is slow.
4. **1st Sunday of every month is Huzoor Discourse** — the engine already skips it
   automatically; branches should not list a duty requirement for it.
5. **One satsang = one record.** If a branch holds a Sunday morning and a Sunday
   evening satsang, that is two satsang records, not one.
6. If a branch's address / contact is wrong, every pracharak sent there is affected —
   so fields 8, 14 and 54 need verifying by the sector incharge before go-live.
7. Fields marked `X` are computed by the system and must **not** be asked in the form.
