# Gyan Pracharak Availability form

Public form: **`/gyan-pracharak`** (`public/gyan-pracharak.html`)
Admin tracker: **`/admin/gyan-pracharak`** (`app/admin/gyan-pracharak/page.js`)

Implements the paper format "ज्ञान प्रचारक महात्माओं के लिए प्रारूप":

| Paper column | Form field |
|---|---|
| SR. NO. | Generated (row number / CSV order), not asked |
| NAME OF GYAN PRACHARAK | `gyanName` * |
| ZONE NAME & NO. | searchable zone + sector for special zones * |
| AGE | `age` (15–100) * |
| LANGUAGE | multi-select chips (Hindi / Punjabi / English / Urdu / Sanskrit / Other) * |
| PHONE NO. | `phone` (10 digits) * |
| AVAILABILITY — FROM / TO | `availableFrom` / `availableTo` date range * |

Same security as the other public forms: posts to `/api/submissions` (rate limit
5/min/IP, tag stripping) with server-side validation from `lib/gyan-pracharak.js`.
**No reference number and no confirmation message** — a quiet "Submitted" state only.

## Storage

```
category  = 'gyan-pracharak'
name      = Gyan Pracharak name
phone     = phone
zone_* / sector_* / *_incharge_name = zone data
payload   = { gyanName, age, languages[], availableFrom, availableTo,
              availableDays, zoneNo, zoneName, zoneType, ... }
```

Validation rules: age 15–100, at least one language, ISO dates, TO ≥ FROM,
window ≤ 400 days. Pure helpers + tests: `lib/gyan-pracharak.js`,
`test/gyan-pracharak.test.js`.

## Admin tracker

- **Pracharaks submitted / Available today / Zones covered / Average age**
- **Coverage by zone** with All / Done / Pending, click a zone to filter
- **Table**: Sr., name, zone, age, language, phone, FROM → TO (+day count),
  status badge (Available / Upcoming / Ended), submitted date
- **Filters**: search, zone, language, "available on" date, page size, sort by
  name / age / submitted
- **Pracharaks not yet submitted** — compared against the Duty Roster
  Pracharak Master (`duty_pracharaks`); shows a note when the master is empty
- **CSV** — `/api/admin/gyan-pracharak/export`, one row per pracharak with Sr. No.

APIs (admin only, `requireAdminSession`):

- `GET /api/admin/gyan-pracharak?q=&zone=&language=&availableOn=&sort=&order=&page=&limit=`
- `GET /api/admin/gyan-pracharak/export`

Run the checks:

```bash
node --test test/gyan-pracharak.test.js
```
