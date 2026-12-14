# Duty Roster — FORM 1: Pracharak / Mahatma Registration — Field List

**Purpose:** master data for every pracharak (~190 people) who can be given a duty.
**Filled by:** the pracharak (public form on website) or admin (CSV bulk import).
**How the algorithm uses it:** `lib/duty-engine.js` reads these fields to decide
eligibility (hard rules) and ranking (scoring).

> **To the authorities:** the last column is for you. Please write
> **K** = keep, **D** = drop, or the **new name** you want.
> Anything left blank is treated as "keep as proposed".

Database target: `duty_pracharaks` + `duty_preferences` + `duty_tours` (already live in the system).

**Legend — Req. column**
`M` = mandatory, `O` = optional, `C` = conditional (shown only if parent answer is yes),
`A` = admin/internal only (never shown on the public form), `X` = auto/system-computed.

---

## Section 1 — Identification

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 1 | Pracharak ID | Auto (UUID) | X | System | Unique key for every duty assignment and history | |
| 2 | Full name (English) | Text, max 200 chars | M | Pracharak | Printed on duty list, matched to tour list | |
| 3 | Full name (Hindi) | Text | O | Pracharak | Local duty list / branch communication | |
| 4 | Designation | Dropdown: Pracharak / Mahatma / Pracharak Mahatma / Zonal Incharge / Mukhi / Sanyojak | M | Pracharak | Decides which sewa he can be given | |
| 5 | Gender | Radio: Male / Female | M | Pracharak | Mahila / Bal Samagam pairing rules | |
| 6 | Date of birth | Date (DD-MM-YYYY) | O | Pracharak | Age-band reporting, seniority | |
| 7 | Age | Number | X | System | Derived from DOB | |
| 8 | Date of initiation (Amrit Parchar) | Date / year | O | Pracharak | Seniority, eligibility for main satsang | |
| 9 | Native place / home town | Text | O | Pracharak | Travel / outstation planning | |
| 10 | Blood group | Dropdown | O | Pracharak | Emergency record at samagam | |

## Section 2 — Contact

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 11 | Mobile number (primary) | 10 digits, must be unique | M | Pracharak | Duty intimation, duplicate detection | |
| 12 | WhatsApp on same number? | Radio: Yes / No | M | Pracharak | How the duty slip is actually sent | |
| 13 | WhatsApp number (if different) | 10 digits | C | Pracharak | Duty intimation | |
| 14 | Alternate mobile | 10 digits | O | Pracharak | Fallback contact | |
| 15 | Email ID | Email | O | Pracharak | Written intimation / records | |
| 16 | Residential address | Textarea | O | Pracharak | Travel distance from branch | |
| 17 | City | Text | M | Pracharak | Locality scoring, outstation flag | |
| 18 | State | Text | O | Pracharak | Outstation travel planning | |
| 19 | PIN code | 6 digits | O | Pracharak | Address verification | |

## Section 3 — Zone / Sector / Branch affiliation

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 20 | Zone number | Search (zone no. or area name) | M | Pracharak | Primary grouping of every report | |
| 21 | Sector | Dropdown from selected zone | C | Pracharak | Required for special zones (12 Delhi NCR, 39 Maharashtra) | |
| 22 | Area name | Text (auto-filled from zone data) | X | System | Display on duty list | |
| 23 | Zonal Incharge name | Text (auto-filled) | X | System | Escalation / reporting | |
| 24 | Home branch (own branch) | Dropdown of branch master | M | Pracharak | "Own branch" priority + predefined local coverage | |
| 25 | Is outstation (outside Delhi-NCR)? | Radio: Yes / No | M | Pracharak | Outstation pool, travel & stay planning | |
| 26 | Home city (if outstation) | Text | C | Pracharak | Travel grouping / clubbing duties | |

## Section 4 — Capability (hard rules)

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 27 | Tier / capability rating | Dropdown: Tier 1 · Senior / Tier 2 · Mid / Tier 3 · Newer | M | Admin (proposed by pracharak) | Hard rule: a Tier 3 pracharak cannot lead a Tier 1 satsang | |
| 28 | Specializations | Multi-select: Hindi / Punjabi / Ramcharitmanas / Bhagavad Gita / Quran / Psychology / General | M | Pracharak | Hard rule where branch demands a specific scripture / language | |
| 29 | Can deliver discourse in English? | Radio: Yes / No | M | Pracharak | EMS satsang allocation | |
| 30 | Can deliver discourse in Punjabi? | Radio: Yes / No | O | Pracharak | Punjabi satsang allocation | |
| 31 | Can lead a Main Satsang (large gathering)? | Radio: Yes / No | M | Pracharak | Main vs Regular satsang slot | |
| 32 | Can handle Bal Samagam? | Radio: Yes / No | M | Pracharak | Bal satsang allocation | |
| 33 | Can handle Mahila Samagam? | Radio: Yes / No | M | Pracharak | Mahila satsang allocation | |
| 34 | Can handle EMS (English Medium Samagam)? | Radio: Yes / No | M | Pracharak | EMS allocation | |
| 35 | Years of experience in sewa | Number | O | Pracharak | Tie-break / seniority reporting | |
| 36 | Other sewa skills | Multi-select: Harmonium / Tabla / Singing (Geet) / Kavita / Skit / Manch Sanchalan / Sound | O | Pracharak | Special samagam allocation | |

## Section 5 — Capacity & availability

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 37 | Monthly sewa target (duties per month) | Number 0–31 | M | Admin (proposed by pracharak) | Utilization scoring + soft / hard cap | |
| 38 | Maximum duties per week | Number 1–7 | O | Pracharak | Prevents overloading | |
| 39 | Available days of week | Multi-select Sun–Sat | M | Pracharak | Hard rule (day) | |
| 40 | Available weeks of month | Multi-select 1st–5th | M | Pracharak | Hard rule (week of month) | |
| 41 | Preferred time slot | Radio: Morning / Evening / Both | M | Pracharak | Hard / soft rule on time | |
| 42 | AW-AD (available any day / any area) | Radio: Yes / No | M | Admin | Relaxes day / week / time restrictions, never area | |
| 43 | Minimum gap wanted between two duties (days) | Number | O | Admin | Overrides global min-gap (default 5 days) | |



## Section 6 — Geographic willingness

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 44 | Areas willing to serve | Multi-select: Own Branch / Ghaziabad / Noida / Delhi / East Delhi–Yamuna Paar / Indirapuram / Sahibabad / Entire Delhi-NCR / Other (text) | M | Pracharak | Hard rule (area) | |
| 45 | Willing to travel outstation? | Radio: Yes / No | M | Pracharak | Outstation duty pool | |
| 46 | Maximum travel distance / time acceptable | Number (km) or minutes | O | Pracharak | Reject far branches, travel planning | |
| 47 | Overnight stay allowed? | Radio: Yes / No | C | Pracharak | Two-day / far-branch duties | |
| 48 | Preferred areas (ranked, soft) | Multi-select + rank | O | Pracharak | Scoring bonus only, never blocks | |

## Section 7 — Exceptions

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 49 | Unavailable / on-tour dates | Repeater: From date, To date, Reason, Location | O | Pracharak / Admin | Hard rule: nobody is assigned while on tour | |
| 50 | Personal blackout dates | Repeater: From date, To date, Reason | O | Pracharak | Hard rule | |
| 51 | Branches I want to serve (preferred) | Multi-select branch master | O | Pracharak | Scoring bonus | |
| 52 | Branches I cannot serve | Multi-select branch master | O | Pracharak | Hard exclusion | |
| 53 | Health / physical restrictions | Textarea | O | Pracharak | Avoid long travel, outdoor venues | |
| 54 | Any other notes / preferences | Textarea | O | Pracharak | Human review during override | |

## Section 8 — Consent & admin records (not on the public form)

| # | Field | Type / Format | Req. | Filled by | Why we need it | Authorities: K / D / New name |
|---|-------|---------------|------|-----------|----------------|-------------------------------|
| 55 | Consent to contact on WhatsApp / phone | Checkbox | M | Pracharak | Compliance before sending duty slips | |
| 56 | Declaration that details are correct | Checkbox | M | Pracharak | Data accuracy | |
| 57 | Photo (optional) | Image file | O | Pracharak | Identification at large samagams | |
| 58 | Source of record | Auto: Registration form / CSV import / Admin entry | X | System | Data lineage | |
| 59 | Submitted on | Timestamp | X | System | Audit | |
| 60 | Verified by / Verified on | Text + date | A | Admin | Trust level of the data | |
| 61 | Status (Active / Inactive) | Toggle | A | Admin | Retired pracharaks drop out of allocation | |
| 62 | Effective from | Date | A | Admin | Transfers between sectors / branches | |

---

## Notes for the authorities

1. **Fields 27, 37, 42 and 43 must be approved by a senior, not self-declared** —
   they directly control who is allowed to lead which satsang. The public form can
   *propose* a value; the admin approves it.
2. **Fields 39, 40, 44 and 49 are the four hard rules** that cause "no eligible
   pracharak" gaps. If availability is captured loosely, the monthly list will have
   unfilled slots — so these must be answered honestly, not aspirationally.
3. **One pracharak = one unique mobile number.** The system blocks duplicates on
   name + mobile, and ~190 records will otherwise collide.
4. **1st Sunday of every month is reserved for Huzoor Discourse** — already built
   into the engine, no duty is generated, so no field is needed for it.
5. Fields marked `X` are computed by the system and must **not** be asked in the form.
