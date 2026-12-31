# Developing

[简体中文](DEVELOPMENT.md)

"Cycle & Pregnancy" is a [NextTodo](https://github.com/JunieXD/NextTodo) plugin that logs periods and daily signs, predicts the cycle and tracks pregnancy. It is written in TypeScript + Vite, starting from the official nexttodo-plugin-template.

`README.md` and `README.en.md` are for users and are packed; this file is for developers and is not.

## Layout

| File | What it is |
|---|---|
| `plugin.json` | Name, permissions (only `notify`), page, settings page, background, and 6 agent actions |
| `index.html` + `src/main.ts` + `src/style.css` | Main page: Period / Trying / Pregnancy modes, calendar, day log, period history, checkup schedule |
| `settings.html` + `src/settings.ts` + `src/settings.css` | Settings: default cycle, period length, reminders, clear all data |
| `background.html` + `src/background.ts` | Background: the 6 `nt.actions.handle` actions; reconciles reminders every 30 minutes |
| `src/model.ts` | Data model, storage access, cycle and pregnancy math, reminder planning |
| `src/i18n.ts` | Chinese and English strings |

## Data (`nt.storage`)

No tasks or folders are used; everything is in the plugin's own storage, four keys:

| Key | Shape |
|---|---|
| `settings` | `{ mode: "cycle" \| "trying" \| "pregnant", cycleLength: 15–60, periodLength: 1–14, remind: boolean, remindDays: 0–14 }`, defaults `28 / 5 / true / 3` |
| `periods` | `[{ id, start: "YYYY-MM-DD", end?: "YYYY-MM-DD" }]`, unique by `start`; without `end` the length falls back to `periodLength` |
| `logs` | `{ "YYYY-MM-DD": { flow?: 1\|2\|3, symptoms?: string[], bbt?: number, lh?: "neg"\|"weak"\|"pos"\|"strong", intimacy?: boolean, note?: string } }` |
| `pregnancy` | `{ lmp: "YYYY-MM-DD" }` (first day of the last period) |

- `symptoms` values: `cramps` `backache` `headache` `breast` `mood` `fatigue` `bloating` `nausea`.
- Every read is sanitised by `asSettings` / `asPeriods` / `asLogs` / `asPregnancy`, so stale or bad data cannot break the page.
- Writes replace the whole key (small data); concurrent writes from devices follow last-write-wins per key.
- There are no `public:` keys and no cards in v1.

## Calculations

- **Average cycle**: up to the last 6 gaps between consecutive `start` dates that fall within 15–60 days, rounded; without history `settings.cycleLength` is used.
- **Next period** = last period start + average cycle; once today is past that date the UI shows "N days late" (`lateDays`).
- **Ovulation** = next period − 14 days (luteal phase fixed at 14); **fertile window** = 5 days before ovulation through 1 day after it (7 days total).
- **Phase**: inside a period record (or no `end` logged and cycle day ≤ `periodLength`) → period; otherwise ovulation day / fertile window / follicular before / luteal after.
- **Pregnancy**: `due = lmp + 280`; `days = today − lmp`; `weeks = ⌊days/7⌋`; first trimester `days < 98`, second `< 196`, third otherwise.
- **Checkup schedule** (`CHECKUPS`): dates from weeks, `start = due − (40 − fromWeek) × 7`, `end = due − (40 − toWeek) × 7 + 6`. This is a generic reference, not medical advice.

## Reminders

`syncReminders()` schedules three fixed notification ids (`period`, `ovulation`, `fertile`) with `nt.notify.schedule`, at 09:00 local time within the next 30 days: `remindDays` before the next period, on ovulation day, and on the first day of the fertile window. It compares with `nt.notify.list()` and only writes when something differs; in pregnancy mode or without period data it cancels them. The page calls it after saving; the background calls it on load, on `context` changes and every 30 minutes. Skipped where `can.notify` is false. Notification text is in the UI language at the time of scheduling.

## Agent actions

`agent.actions` in `plugin.json` maps one-to-one to `nt.actions.handle` in `src/background.ts`:

| Action | Kind | What it does |
|---|---|---|
| `status` | read-only | Today's state: cycle day, phase, next period / ovulation / fertile window, or pregnancy weeks and due date, recent periods and logs |
| `list_periods` | read-only | Last N periods (default 12) |
| `log_period` | write | Log a period (`start` defaults to today, optional `end`); updates a record with the same start; closes a previous record without an end when the gap is ≤ 12 days |
| `log_day` | write | Log one day (default today); `clear: true` clears it; `intimacy: false`, `note: ""`, `symptoms: []` remove those fields |
| `set_pregnant` | write | Set pregnancy from `lmp` or `due` (one of them) and switch to pregnancy mode; `clear: true` removes it and returns to cycle mode |
| `set_mode` | write | Switch to `cycle`, `trying` or `pregnant` |

## Commands

Requires Node.js 22.12 or later.

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run build` | Type-check and build `dist/plugin.zip` (`dist/plugin/` is the unpacked form) |
| `npm run check` | Check the package as NextTodo does on install; `npm run check -- --strict` also checks the community rules |
| `npm run dev` | Live preview for NextTodo's developer mode at `http://127.0.0.1:5174` |

The local `nexttodo` CLI is logged in to the user's server: after `npm run build`, run `nexttodo install dist/plugin.zip` (installing the same version again replaces it). Phones pick up changes after reinstalling.

## Trying and releasing

- A file-installed plugin's ID is `file/cycle-pregnancy` (the English name in lowercase letters, digits and hyphens).
- To publish on GitHub: make the repo public → bump `version` and commit (with `package-lock.json`) → `git tag -a v1.0.0 -m "…"` and push the tag → GitHub Actions creates the Release with `plugin.zip`.
- To join the community list: `npm i -D @nexttodo/plugin@latest`, make sure `npm run check -- --strict` is silent, run `npx --yes --allow-git=root github:JunieXD/nexttodo-plugins check <owner/repo>` and open a PR to `JunieXD/nexttodo-plugins` with the generated entry.
- `screenshot.png` is a placeholder phone-portrait screenshot; replace it with a real one (under 1 MB) before publishing publicly.
