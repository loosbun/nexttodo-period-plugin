# 开发

[English](DEVELOPMENT.en.md)

「经期备孕」是 [NextTodo](https://github.com/JunieXD/NextTodo) 的插件：记录经期和每日体征、预测周期、跟踪孕期。用 TypeScript + Vite 写，从官方模板 nexttodo-plugin-template 起步。

`README.md` 和 `README.en.md` 写给用户，会打进插件包；这份写给开发者，不打进插件包。

## 目录

| 文件 | 内容 |
|---|---|
| `plugin.json` | 名称、权限（只有 `notify`）、页面、设置页、后台、给 agent 的动作（6 个） |
| `index.html` + `src/main.ts` + `src/style.css` | 主页面：经期 / 备孕 / 孕期三种模式，日历、某天日志、经期记录、产检时间表 |
| `settings.html` + `src/settings.ts` + `src/settings.css` | 设置页：默认周期、经期天数、提醒开关与提前天数、清除全部记录 |
| `background.html` + `src/background.ts` | 后台：`nt.actions.handle` 的 6 个动作；每 30 分钟对一次提醒 |
| `src/model.ts` | 数据模型、storage 读写、周期与孕期计算、提醒计划 |
| `src/i18n.ts` | 中英文案 |

## 数据（`nt.storage`）

没有用事项或文件夹，全部存在插件自己的数据里，四个键：

| 键 | 形状 |
|---|---|
| `settings` | `{ mode: "cycle" \| "trying" \| "pregnant", cycleLength: 15–60, periodLength: 1–14, remind: boolean, remindDays: 0–14 }`，默认 `28 / 5 / true / 3` |
| `periods` | `[{ id, start: "YYYY-MM-DD", end?: "YYYY-MM-DD" }]`，按 `start` 不重复；`end` 没记时按 `periodLength` 推算 |
| `logs` | `{ "YYYY-MM-DD": { flow?: 1\|2\|3, symptoms?: string[], bbt?: number, lh?: "neg"\|"weak"\|"pos"\|"strong", intimacy?: boolean, note?: string } }` |
| `pregnancy` | `{ lmp: "YYYY-MM-DD" }`（末次月经第一天） |

- `symptoms` 取值：`cramps` `backache` `headache` `breast` `mood` `fatigue` `bloating` `nausea`。
- 读取时都经过 `asSettings` / `asPeriods` / `asLogs` / `asPregnancy` 清洗，遇到旧数据或坏数据不会崩。
- 写入整键覆盖（数据量小）；同一时刻多设备写同一键按后到为准。
- 没有 `public:` 键：没有给别的插件读的公开数据。卡片刻意没做（v1）。

## 计算规则

- **平均周期**：取最近最多 6 个落在 15–60 天的相邻 `start` 间隔，四舍五入平均；没有历史就用 `settings.cycleLength`。
- **下次经期** = 最近一次经期开始 + 平均周期；今天已过这个日期则显示「已推迟 N 天」（`lateDays`）。
- **排卵日** = 下次经期 − 14 天（黄体期按 14 天固定）；**易孕期** = 排卵日前 5 天到排卵日后 1 天（共 7 天）。
- **阶段**：在经期记录内（或未记 `end` 且周期天数 ≤ `periodLength`）→ 月经期；否则按 排卵日当天 / 易孕期 / 之前卵泡期 / 之后黄体期 判断。
- **孕期**：`due = lmp + 280`；`days = today − lmp`；`weeks = ⌊days/7⌋`；孕早期 `days < 98`，孕中期 `< 196`，其余孕晚期。
- **产检时间表**（`CHECKUPS`）：按孕周给出起止日期，`start = due − (40 − fromWeek) × 7`，`end = due − (40 − toWeek) × 7 + 6`；只按孕周算，属通用参考，不是医嘱。

## 提醒

`model.ts` 的 `syncReminders()` 用 `nt.notify.schedule` 排三个固定 id 的通知（`period`、`ovulation`、`fertile`），内容是未来 30 天内、当天 09:00（本地时区）的：预测经期前 `remindDays` 天、排卵日、易孕期开始。和 `nt.notify.list()` 的比较，只有不同才写；孕期模式或没有经期记录时取消。页面在保存后调一次，后台在加载、`context` 变化时和每 30 分钟调一次。设备 `can.notify` 为 false 时直接跳过。注意通知文案在排的时候按当前界面语言定，之后改语言要等下次重排。

## 给 agent 的动作

`plugin.json` 的 `agent.actions` 与 `src/background.ts` 的 `nt.actions.handle` 一一对应：

| 动作 | 读写 | 做什么 |
|---|---|---|
| `status` | 只读 | 今天的状态：周期第几天、阶段、下次经期 / 排卵日 / 易孕期，或孕期周数与预产期，最近的经期和日志 |
| `list_periods` | 只读 | 最近 N 条经期（默认 12） |
| `log_period` | 写 | 记一次经期（`start` 默认今天，可带 `end`）；同一天已存在则更新；上一条未记结束日且间隔 ≤ 12 天会补上结束日 |
| `log_day` | 写 | 记某一天（默认今天）的日志；`clear: true` 清空整天；`intimacy: false`、`note: ""`、`symptoms: []` 会去掉对应字段 |
| `set_pregnant` | 写 | `lmp` 或 `due` 二选一设置孕期并切到孕期模式；`clear: true` 清除并回到经期模式 |
| `set_mode` | 写 | 切 `cycle` / `trying` / `pregnant` |

## 命令

须 Node.js 22.12 或更新。

| 命令 | 做什么 |
|---|---|
| `npm install` | 安装依赖 |
| `npm run build` | 类型检查并打出 `dist/plugin.zip`（`dist/plugin/` 是解开的样子） |
| `npm run check` | 按 NextTodo 安装时的检查查包；`npm run check -- --strict` 连社区规范一起查 |
| `npm run dev` | 搭档 NextTodo 的开发者模式：`http://127.0.0.1:5174`，改了文件自动重打包 |

本机已用 `nexttodo` CLI 登录服务器：`npm run build` 后 `nexttodo install dist/plugin.zip`（同版本再装会替换）。手机上要重新打包后再 `install` 才会更新。

## 试用与发布

- 本地文件安装的插件 ID 是 `file/cycle-pregnancy`（由英文名改写成小写字母、数字、短横线）。
- 要发布到 GitHub：仓库公开 → 改 `version` 提交（带上 `package-lock.json`）→ `git tag -a v1.0.0 -m "…"` 并 push 标签 → GitHub Actions 发 Release 附 `plugin.zip`。
- 要进社区列表：先 `npm i -D @nexttodo/plugin@latest`，`npm run check -- --strict` 无提示后，用 `npx --yes --allow-git=root github:JunieXD/nexttodo-plugins check <owner/repo>` 生成条目并给 `JunieXD/nexttodo-plugins` 提 PR。
- `screenshot.png` 是手机竖屏截图占位（正式上架前建议换成真机截图，1 MB 以内）。
