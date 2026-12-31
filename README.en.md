# Cycle & Pregnancy

[简体中文](README.md)

Log periods and daily signs, predict your next period, ovulation day and fertile window, and switch to pregnancy mode for weeks, due date and a routine checkup schedule. Data lives in the plugin's own storage and syncs across your devices.

## How to use

There are three modes at the top: **Period**, **Trying** and **Pregnancy**.

**Period**: on first use tap "Period started today" or "Pick another date" to log the first day of your last period; after that tap once when each period starts and once when it ends. The top card shows your cycle day, the current phase (period, follicular phase, fertile window, ovulation, luteal phase) and the predicted next period, ovulation and fertile window.

**Calendar**: filled days are logged period days, outlined days are predicted period days, tinted days are the fertile window and days with a dot are ovulation. Tap any day to log flow, symptoms, basal body temperature, ovulation test, intimacy and a note, or to start or end a period on that day.

**Trying**: adds a trying-to-conceive panel to the period view with a tip for the current phase, a chart of your last 14 basal body temperatures and recent logs.

**Pregnancy**: pick "Set first day of last period" to get your due date, weeks (e.g. 12w + 3d), trimester and a routine checkup schedule. You can change the date or end pregnancy tracking at any time.

"Period history" at the bottom lists recent periods; you can add past ones or delete them.

## Settings

- **Average cycle length**: used for predictions until you have two periods logged; after that it is averaged from your last 6 cycles.
- **Period length**: how many days a period usually lasts, used for periods without a logged end and for calendar marks.
- **Period & ovulation reminders**: notifies you before the predicted period, on ovulation day and when the fertile window starts, at 9:00 (where the device supports notifications).
- **Remind before period**: how many days before the predicted period to remind you; 0 means 9:00 on the day itself.
- **Clear all records**: clears periods, daily logs and pregnancy data. This cannot be undone.

## Permissions

- Notify (`notify`): reminders before your period, on ovulation day and when the fertile window starts.

## FAQ

**How accurate are the predictions?**

The prediction uses the usual rule: ovulation is 14 days before the next period, and the fertile window runs from 5 days before ovulation to 1 day after it. Irregular cycles make it less accurate; ovulation tests and basal body temperature are more reliable.

**How are pregnancy weeks counted?**

The due date is the first day of your last period plus 280 days, and weeks are counted from that first day. Your doctor's ultrasound-based correction takes precedence.

**Is the checkup schedule medical advice?**

No. It lists routine checkup windows from common guidelines for reference only; follow your obstetrician's plan for actual tests and dates.

**Where is my data kept?**

In NextTodo's plugin storage, synced to your account. The plugin does not request access to read your tasks, and neither sees nor needs your other to-dos.
