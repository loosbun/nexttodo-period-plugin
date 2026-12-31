import "./style.css";
import {
  type CycleInfo,
  type DayLog,
  type Flow,
  type Lh,
  type Mode,
  type Period,
  type Settings,
  type State,
  CHECKUPS,
  LH_STATES,
  SYMPTOMS,
  addDays,
  analyzeCycle,
  analyzePregnancy,
  checkupDates,
  cleanLog,
  dayMark,
  daysInMonth,
  diffDays,
  fmtDate,
  fmtFullDate,
  fmtRange,
  loadState,
  pad2,
  periodEndOf,
  periodOn,
  saveLogs,
  savePregnancy,
  savePeriods,
  saveSettings,
  sortPeriods,
  syncReminders,
  todayStr,
  weekdayShort,
} from "./model";
import { t, uiLang, type Lang } from "./i18n";

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const app = $("#app");
const seg = $("#mode") as HTMLElement & { value: string };
const hero = $("#hero");
const actions = $("#actions");
const prep = $("#prep");
const calEl = $("#cal");
const dayEl = $("#day");
const pregEl = $("#preg");
const histEl = $("#hist");
const foot = $("#foot");

/** 插件数据；加载完之前是 null。 */
let S: State | null = null;
/** 日历正在看的年月。 */
let viewY = new Date().getFullYear();
let viewM = new Date().getMonth() + 1;
/** 选中的日子（某天日志面板）；没选是 null。 */
let sel: string | null = null;
/** 选中日子正在编辑的日志草稿。 */
let draft: DayLog | null = null;
let draftDate: string | null = null;
let dirty = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saving = false;
let midnight = 0;

// ---------- 小工具 ----------

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const toast = (text: string) => void nt.ui.toast(text);

function relDays(date: string, today: string, lang: Lang): string {
  const d = diffDays(today, date);
  if (d === 0) return t(lang, "today_word");
  return d > 0 ? t(lang, "in_days", d) : t(lang, "days_ago", -d);
}

function monthLabel(lang: Lang, y: number, m: number): string {
  if (lang === "zh") return `${y}年${m}月`;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function todayLine(lang: Lang, today: string): string {
  return `${t(lang, "today")} · ${fmtDate(today, lang)} ${weekdayShort(today, lang)}`;
}

// ---------- 渲染：顶部状态 ----------

function renderHero(lang: Lang, today: string, st: Settings, info: CycleInfo | null) {
  const eyebrow = todayLine(lang, today);
  if (st.mode === "pregnant") {
    if (!S!.pregnancy) {
      hero.innerHTML = `<div class="hero-head"><div><div class="eyebrow">${esc(eyebrow)}</div><div class="big">${esc(t(lang, "preg_none"))}</div><div class="sub">${esc(t(lang, "preg_none_sub"))}</div></div></div>`;
      return;
    }
    const pi = analyzePregnancy(S!.pregnancy.lmp, today);
    const pill = t(lang, `preg_trimester_${pi.trimester}`);
    const big = pi.days < 0 ? "—" : t(lang, "preg_label", pi.weeks, pi.dayOfWeek);
    let dueRel: string;
    if (pi.daysToDue > 0) dueRel = t(lang, "preg_to_due", pi.daysToDue);
    else if (pi.daysToDue === 0) dueRel = t(lang, "preg_due_today");
    else dueRel = t(lang, "preg_overdue", -pi.daysToDue);
    const sub = pi.days < 0 ? t(lang, "preg_future_lmp") : `${t(lang, "preg_due")} ${fmtFullDate(pi.due, lang)} · ${dueRel}`;
    const pct = Math.round(pi.progress * 100);
    const lmpRel = pi.days > 0 ? t(lang, "days_ago", pi.days) : pi.days === 0 ? t(lang, "today_word") : "—";
    hero.innerHTML = `
      <div class="hero-head">
        <div>
          <div class="eyebrow">${esc(eyebrow)}</div>
          <div class="big">${esc(big)}</div>
          <div class="sub">${esc(sub)}</div>
        </div>
        <span class="pill primary">${esc(pill)}</span>
      </div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
      <div class="stats">
        <div class="stat"><small>${esc(t(lang, "preg_due"))}</small><b>${esc(fmtDate(pi.due, lang))}</b><span>${esc(dueRel)}</span></div>
        <div class="stat"><small>${esc(t(lang, "preg_lmp"))}</small><b>${esc(fmtDate(pi.lmp, lang))}</b><span>${esc(lmpRel)}</span></div>
        <div class="stat"><small>${esc(t(lang, "preg_days"))}</small><b>${esc(t(lang, "preg_days_val", Math.max(0, pi.days)))}</b><span>${pct}%</span></div>
      </div>`;
    return;
  }
  if (!info || !info.hasData) {
    hero.innerHTML = `<div class="hero-head"><div><div class="eyebrow">${esc(eyebrow)}</div><div class="big">${esc(t(lang, "no_data_title"))}</div><div class="sub">${esc(t(lang, "no_data_sub"))}</div></div></div>`;
    return;
  }
  const title = info.onPeriod ? t(lang, "period_day", info.cycleDay) : t(lang, "cycle_day", info.cycleDay);
  const pill = t(lang, `phase_${info.phase}`);
  const sub = info.lateDays > 0
    ? t(lang, "days_late", info.lateDays)
    : `${t(lang, "next_period")} ${fmtDate(info.nextStart!, lang)} · ${relDays(info.nextStart!, today, lang)}`;
  const pct = Math.min(100, Math.round((info.cycleDay / Math.max(1, info.avgCycle)) * 100));
  const nextRel = info.daysToNext === null ? "" : info.daysToNext < 0 ? t(lang, "days_late", -info.daysToNext) : relDays(info.nextStart!, today, lang);
  const ovRel = info.ovulation ? relDays(info.ovulation, today, lang) : "";
  const fertileTxt = info.fertileStart && info.fertileEnd ? fmtRange(info.fertileStart, info.fertileEnd, lang) : "";
  const fertileRel = info.inFertile ? t(lang, "phase_fertile") : info.fertileStart ? relDays(info.fertileStart, today, lang) : "";
  const avgArg = lang === "zh" ? `${info.avgFrom} 次记录` : `${info.avgFrom} ${info.avgFrom === 1 ? "cycle" : "cycles"}`;
  const note = info.avgFrom > 0 ? t(lang, "avg_cycle_note", info.avgCycle, avgArg) : t(lang, "avg_cycle_default", info.avgCycle);
  hero.innerHTML = `
    <div class="hero-head">
      <div>
        <div class="eyebrow">${esc(eyebrow)}</div>
        <div class="big">${esc(title)}</div>
        <div class="sub">${esc(sub)}</div>
      </div>
      <span class="pill ${esc(info.phase)}">${esc(pill)}</span>
    </div>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
    <div class="stats">
      <div class="stat"><small>${esc(t(lang, "next_period"))}</small><b>${esc(fmtDate(info.nextStart!, lang))}</b><span class="${info.lateDays > 0 ? "late" : ""}">${esc(nextRel)}</span></div>
      <div class="stat"><small>${esc(t(lang, "ovulation"))}</small><b>${esc(fmtDate(info.ovulation!, lang))}</b><span>${esc(ovRel)}</span></div>
      <div class="stat"><small>${esc(t(lang, "fertile_window"))}</small><b>${esc(fertileTxt)}</b><span>${esc(fertileRel)}</span></div>
    </div>
    <div class="hero-note">${esc(note)}</div>`;
}

// ---------- 渲染：操作按钮 ----------

function lastPeriodEndingOn(date: string): Period | null {
  if (!S) return null;
  const list = sortPeriods(S.periods).filter((p) => date >= p.start && date <= periodEndOf(p, S!.settings));
  return list.length ? list[list.length - 1] : null;
}

function renderActions(lang: Lang, today: string, st: Settings, info: CycleInfo | null) {
  if (st.mode === "pregnant") {
    actions.hidden = true;
    actions.innerHTML = "";
    return;
  }
  actions.hidden = false;
  const btns: string[] = [];
  const on = info?.onPeriod ? lastPeriodEndingOn(today) : null;
  if (on) {
    if (on.end !== today) btns.push(`<nt-button variant="tonal" data-act="end-today">${esc(t(lang, "period_end"))}</nt-button>`);
    btns.push(`<nt-button variant="text" data-act="pick-period">${esc(t(lang, "pick_period_start"))}</nt-button>`);
    btns.push(`<nt-button variant="text" data-act="del-period" data-id="${esc(on.id)}">${esc(t(lang, "undo_start"))}</nt-button>`);
  } else {
    btns.push(`<nt-button variant="tonal" data-act="start-today">${esc(t(lang, "period_came"))}</nt-button>`);
    btns.push(`<nt-button variant="text" data-act="pick-period">${esc(t(lang, "pick_period_start"))}</nt-button>`);
  }
  actions.innerHTML = btns.join("");
}

// ---------- 渲染：备孕专区 ----------

function bbtChart(lang: Lang): string {
  if (!S) return "";
  const pts = Object.entries(S.logs)
    .filter(([, log]) => typeof log.bbt === "number")
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14);
  if (!pts.length) return "";
  const vals = pts.map(([, l]) => l.bbt as number);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const lo = Math.floor((min - 0.1) * 10) / 10;
  const hi = Math.ceil((max + 0.1) * 10) / 10;
  const W = 320;
  const H = 96;
  const padX = 14;
  const padY = 14;
  const x = (i: number) => (pts.length === 1 ? W / 2 : padX + (i * (W - padX * 2)) / (pts.length - 1));
  const y = (v: number) => padY + ((hi - v) / Math.max(0.1, hi - lo)) * (H - padY * 2);
  const poly = pts.map(([, l], i) => `${x(i).toFixed(1)},${y(l.bbt as number).toFixed(1)}`).join(" ");
  const dots = pts.map(([, l], i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(l.bbt as number).toFixed(1)}" r="3" />`).join("");
  return `<svg class="bbt-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t(lang, "bbt_title"))}">
      <polyline points="${poly}" />${dots}
    </svg>
    <div class="bbt-days"><span>${esc(fmtDate(pts[0][0], lang))}</span><span>${esc(fmtDate(pts[pts.length - 1][0], lang))}</span></div>`;
}

function logSummary(lang: Lang, log: DayLog): string {
  const parts: string[] = [];
  if (log.flow) parts.push(`${t(lang, "sec_flow")} ${t(lang, `flow_${log.flow}`)}`);
  if (log.symptoms?.length) parts.push(log.symptoms.map((s) => t(lang, `sym_${s}`)).join("、"));
  if (log.bbt !== undefined) parts.push(`${log.bbt.toFixed(2)}℃`);
  if (log.lh) parts.push(`${t(lang, "sec_lh")} ${t(lang, `lh_${log.lh}`)}`);
  if (log.intimacy) parts.push(t(lang, "sec_intimacy"));
  if (log.note) parts.push(log.note);
  return parts.join(" · ");
}

function renderPrep(lang: Lang, st: Settings, info: CycleInfo | null) {
  if (!S || st.mode !== "trying") {
    prep.hidden = true;
    prep.innerHTML = "";
    return;
  }
  prep.hidden = false;
  let tip: string;
  if (!info || !info.hasData) tip = t(lang, "tip_none");
  else if (info.lateDays > 0) tip = t(lang, "tip_late", info.lateDays);
  else if (info.phase === "ovulation") tip = t(lang, "tip_ovulation");
  else if (info.phase === "fertile") tip = t(lang, "tip_fertile", fmtRange(info.fertileStart!, info.fertileEnd!, lang));
  else if (info.phase === "period") tip = t(lang, "tip_period");
  else if (info.daysToOvulation !== null && info.daysToOvulation > 0) tip = t(lang, "tip_fertile_next", info.daysToOvulation, fmtDate(info.ovulation!, lang));
  else tip = t(lang, "tip_luteal", Math.max(0, info.daysToNext ?? 0));

  const chart = bbtChart(lang);
  const recent = Object.entries(S.logs)
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 5);

  prep.innerHTML = `
    <h2 class="sec-title">${esc(t(lang, "prep_title"))}</h2>
    <p class="tip">${esc(tip)}</p>
    <h2 class="sec-title">${esc(t(lang, "bbt_title"))}</h2>
    ${chart || `<p class="muted">${esc(t(lang, "bbt_empty"))}</p>`}
    <h2 class="sec-title">${esc(t(lang, "bbt_latest"))}</h2>
    ${
      recent.length
        ? `<div class="recent">${recent
            .map(([date, log]) => `<div class="recent-row"><b>${esc(fmtDate(date, lang))}</b><span>${esc(logSummary(lang, log))}</span></div>`)
            .join("")}</div>`
        : `<p class="muted">${esc(t(lang, "no_logs"))}</p>`
    }`;
}

// ---------- 渲染：日历 ----------

function renderCal(lang: Lang, today: string, st: Settings, info: CycleInfo | null) {
  if (!S || st.mode === "pregnant" || !info) {
    calEl.hidden = true;
    calEl.innerHTML = "";
    return;
  }
  calEl.hidden = false;
  const y = viewY;
  const m = viewM;
  const dim = daysInMonth(y, m);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const cells: string[] = [];
  for (let i = 0; i < lead; i++) cells.push(`<span class="cell empty"></span>`);
  for (let d = 1; d <= dim; d++) {
    const date = `${y}-${pad2(m)}-${pad2(d)}`;
    const mk = dayMark(date, S.periods, st, info, today);
    const cls = ["cell"];
    if (mk.period) cls.push("mk-period");
    else if (mk.predicted) cls.push("mk-pred");
    if (mk.fertile) cls.push("mk-fertile");
    if (mk.ovulation) cls.push("mk-ov");
    if (date === today) cls.push("mk-today");
    if (date === sel) cls.push("mk-sel");
    cells.push(`<button type="button" class="${cls.join(" ")}" data-act="pick-day" data-date="${date}" aria-label="${date}"><span>${d}</span></button>`);
  }
  const wds = t(lang, "weekdays").split("|");
  calEl.innerHTML = `<div class="cal-in">
    <div class="cal-head">
      <nt-button variant="text" data-act="month-prev" aria-label="${esc(t(lang, "prev_month"))}">‹</nt-button>
      <b>${esc(monthLabel(lang, y, m))}</b>
      <nt-button variant="text" data-act="month-next" aria-label="${esc(t(lang, "next_month"))}">›</nt-button>
    </div>
    <div class="cal-grid wd">${wds.map((w) => `<span>${esc(w)}</span>`).join("")}</div>
    <div class="cal-grid">${cells.join("")}</div>
    <div class="legend">
      <span><i class="dot d-period"></i>${esc(t(lang, "legend_period"))}</span>
      <span><i class="dot d-pred"></i>${esc(t(lang, "legend_predicted"))}</span>
      <span><i class="dot d-fertile"></i>${esc(t(lang, "legend_fertile"))}</span>
      <span><i class="dot d-ov"></i>${esc(t(lang, "legend_ovulation"))}</span>
    </div>
  </div>`;
}

// ---------- 渲染：某天日志 ----------

function chip(token: string, on: boolean, label: string): string {
  return `<button type="button" class="chip${on ? " on" : ""}" data-log="${esc(token)}" aria-pressed="${on}">${esc(label)}</button>`;
}

function renderDay(lang: Lang, today: string) {
  if (!S || S.settings.mode === "pregnant" || !sel || !draft) {
    dayEl.hidden = true;
    dayEl.innerHTML = "";
    return;
  }
  dayEl.hidden = false;
  const date = sel;
  const p = periodOn(date, S.periods, S.settings);
  let status = "";
  if (p) {
    const dayNo = diffDays(p.start, date) + 1;
    const detail = p.end
      ? `${fmtDate(p.start, lang)} – ${fmtDate(p.end, lang)}`
      : `${fmtDate(p.start, lang)} · ${t(lang, "period_ongoing", S.settings.periodLength)}`;
    status = `<div class="day-status">
        <span class="pill period">${esc(t(lang, "phase_period"))} · ${esc(t(lang, "period_this_day", dayNo))}</span>
        <span class="muted">${esc(detail)}</span>
      </div>
      <div class="day-acts">
        ${p.end !== date ? `<nt-button variant="tonal" data-act="end-on" data-date="${date}">${esc(t(lang, "period_end_btn"))}</nt-button>` : ""}
        ${p.start === date ? `<nt-button variant="text" data-act="del-period" data-id="${esc(p.id)}">${esc(t(lang, "period_del_btn"))}</nt-button>` : ""}
      </div>`;
  } else {
    status = `<div class="day-acts"><nt-button variant="tonal" data-act="start-on" data-date="${date}">${esc(t(lang, "period_start_btn"))}</nt-button></div>`;
  }
  const flowChips = ([1, 2, 3] as Flow[]).map((n) => chip(`flow:${n}`, draft!.flow === n, t(lang, `flow_${n}`))).join("");
  const symptomChips = SYMPTOMS.map((s) => chip(`symptom:${s}`, draft!.symptoms?.includes(s) ?? false, t(lang, `sym_${s}`))).join("");
  const lhChips = LH_STATES.map((s) => chip(`lh:${s}`, draft!.lh === s, t(lang, `lh_${s}`))).join("");
  const todayTag = date === today ? ` · ${t(lang, "today_word")}` : "";
  dayEl.innerHTML = `
    <div class="day-head">
      <b>${esc(fmtDate(date, lang))} ${esc(weekdayShort(date, lang))}${esc(todayTag)}</b>
      <nt-button variant="text" data-act="close-day">${esc(t(lang, "close"))}</nt-button>
    </div>
    ${status}
    <div class="log-sec"><small>${esc(t(lang, "sec_flow"))}</small><div class="chips">${flowChips}</div></div>
    <div class="log-sec"><small>${esc(t(lang, "sec_symptoms"))}</small><div class="chips">${symptomChips}</div></div>
    <div class="log-sec">
      <label for="bbt">${esc(t(lang, "sec_bbt"))}</label>
      <input id="bbt" class="field" type="number" inputmode="decimal" step="0.01" min="35" max="42" placeholder="${esc(t(lang, "bbt_ph"))}" value="${draft.bbt !== undefined ? draft.bbt : ""}" data-in="bbt" />
    </div>
    <div class="log-sec"><small>${esc(t(lang, "sec_lh"))}</small><div class="chips">${lhChips}</div></div>
    <div class="log-sec"><div class="chips">${chip("intimacy", draft.intimacy === true, t(lang, "sec_intimacy"))}</div></div>
    <div class="log-sec">
      <label for="note">${esc(t(lang, "sec_note"))}</label>
      <input id="note" class="field" type="text" maxlength="500" placeholder="${esc(t(lang, "note_ph"))}" value="${esc(draft.note ?? "")}" data-in="note" />
    </div>
    <div class="day-foot">
      <span class="muted">${esc(t(lang, "autosave_hint"))}</span>
      <nt-button variant="tonal" data-act="save-day">${esc(t(lang, "save"))}</nt-button>
    </div>`;
}

// ---------- 渲染：孕期 ----------

function renderPreg(lang: Lang, today: string, st: Settings) {
  if (!S || st.mode !== "pregnant") {
    pregEl.hidden = true;
    pregEl.innerHTML = "";
    return;
  }
  pregEl.hidden = false;
  if (!S.pregnancy) {
    pregEl.innerHTML = `<div class="day-acts"><nt-button variant="tonal" data-act="preg-set">${esc(t(lang, "preg_set"))}</nt-button></div>`;
    return;
  }
  const pi = analyzePregnancy(S.pregnancy.lmp, today);
  const rows = CHECKUPS.map((c) => {
    const d = checkupDates(c, pi.due);
    const status = today > d.end ? "past" : today >= d.start ? "now" : "future";
    const name = lang === "zh" ? c.zh : c.en;
    const tip = lang === "zh" ? c.zhTip : c.enTip;
    const range = `${t(lang, "weeks_range", c.fromWeek, c.toWeek)} · ${fmtDate(d.start, lang)}–${fmtDate(d.end, lang)}`;
    const tag = t(lang, `ck_${status}`);
    return `<div class="ck ${status}">
        <div class="ck-main"><b>${esc(name)}</b><small>${esc(range)}</small><p>${esc(tip)}</p></div>
        <span class="ck-tag">${esc(tag)}</span>
      </div>`;
  }).join("");
  pregEl.innerHTML = `
    <div class="day-acts">
      <nt-button variant="tonal" data-act="preg-set">${esc(t(lang, "preg_change"))}</nt-button>
      <nt-button variant="text" data-act="preg-end">${esc(t(lang, "preg_end"))}</nt-button>
    </div>
    <h2 class="sec-title">${esc(t(lang, "preg_checkups"))}</h2>
    <div class="cklist">${rows}</div>`;
}

// ---------- 渲染：经期记录 ----------

function renderHist(lang: Lang, st: Settings) {
  if (!S || st.mode === "pregnant" || S.periods.length === 0) {
    histEl.hidden = true;
    histEl.innerHTML = "";
    return;
  }
  histEl.hidden = false;
  const list = sortPeriods(S.periods).reverse();
  const rows = list.map((p, i) => {
    const end = periodEndOf(p, S!.settings);
    const days = diffDays(p.start, end) + 1;
    const newer = list[i - 1];
    let cycle: string | null = null;
    if (newer) {
      const d = diffDays(p.start, newer.start);
      if (d >= 15 && d <= 60) cycle = t(lang, "hist_cycle", d);
    }
    const main = p.end
      ? t(lang, "hist_row", fmtDate(p.start, lang), fmtDate(p.end, lang), days)
      : t(lang, "hist_unended", fmtDate(p.start, lang));
    const sub = [p.end ? null : t(lang, "hist_ongoing"), cycle].filter(Boolean).join(" · ");
    return `<div class="hist-row">
        <div class="hist-main"><b>${esc(main)}</b><small>${esc(sub)}</small></div>
        <nt-button variant="text" data-act="del-period" data-id="${esc(p.id)}" aria-label="${esc(t(lang, "hist_del_aria", fmtDate(p.start, lang)))}">${esc(t(lang, "delete"))}</nt-button>
      </div>`;
  }).join("");
  histEl.innerHTML = `
    <div class="hist-head">
      <h2 class="sec-title">${esc(t(lang, "hist_title"))}</h2>
      <nt-button variant="text" data-act="pick-period">${esc(t(lang, "hist_add"))}</nt-button>
    </div>
    ${rows}`;
}

// ---------- 总渲染 ----------

function render() {
  if (!S) return;
  const lang = uiLang();
  const today = todayStr();
  const st = S.settings;
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  for (const opt of seg.querySelectorAll("option")) opt.textContent = t(lang, `mode_${opt.value}`);
  if (seg.value !== st.mode) seg.value = st.mode;
  const info = analyzeCycle(S.periods, st, today);
  renderHero(lang, today, st, info);
  renderActions(lang, today, st, info);
  renderPrep(lang, st, info);
  renderCal(lang, today, st, info);
  renderDay(lang, today);
  renderPreg(lang, today, st);
  renderHist(lang, st);
  foot.textContent = t(lang, "disclaimer");
}

// ---------- 数据操作 ----------

async function reload() {
  S = await loadState();
  if (draftDate && !dirty) draft = cleanLog(S.logs[draftDate] ?? {});
  render();
}

function selectDay(date: string | null) {
  if (dirty) void flushSave();
  sel = date;
  draft = date && S ? cleanLog(S.logs[date] ?? {}) : null;
  draftDate = date;
  dirty = false;
  render();
  if (date) dayEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function queueSave() {
  dirty = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void flushSave();
  }, 500);
}

async function flushSave(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!dirty || !draft || !draftDate || !S) return;
  const date = draftDate;
  const log = cleanLog(draft);
  const logs = { ...S.logs };
  if (Object.keys(log).length) logs[date] = log;
  else delete logs[date];
  S.logs = logs;
  dirty = false;
  saving = true;
  try {
    await saveLogs(logs);
    void syncReminders();
  } catch (e) {
    dirty = true;
    throw e;
  } finally {
    saving = false;
  }
}

function toggleLog(token: string) {
  if (!draft) return;
  const [kind, value] = token.split(":");
  if (kind === "flow") {
    const n = Number(value) as Flow;
    if (draft.flow === n) delete draft.flow;
    else draft.flow = n;
  } else if (kind === "symptom") {
    const set = new Set(draft.symptoms ?? []);
    if (set.has(value as never)) set.delete(value as never);
    else set.add(value as never);
    if (set.size) draft.symptoms = [...set] as DayLog["symptoms"];
    else delete draft.symptoms;
  } else if (kind === "lh") {
    const lh = value as Lh;
    if (draft.lh === lh) delete draft.lh;
    else draft.lh = lh;
  } else if (kind === "intimacy") {
    if (draft.intimacy) delete draft.intimacy;
    else draft.intimacy = true;
  }
  queueSave();
  renderDay(uiLang(), todayStr());
}

async function addPeriod(date: string) {
  if (!S) return;
  const lang = uiLang();
  const today = todayStr();
  if (date > today) {
    toast(t(lang, "future_date"));
    return;
  }
  if (S.periods.some((p) => p.start === date)) {
    toast(t(lang, "period_exists"));
    return;
  }
  if (periodOn(date, S.periods, S.settings) !== null) {
    toast(t(lang, "period_overlap"));
    return;
  }
  let list = S.periods.filter((p) => p.start !== date);
  const prev = sortPeriods(list).filter((p) => p.start < date).pop();
  if (prev && !prev.end && diffDays(prev.start, date) <= 12) {
    list = list.map((p) => (p.id === prev.id ? { ...p, end: addDays(date, -1) } : p));
  }
  list.push({ id: nt.id(), start: date });
  S.periods = sortPeriods(list);
  await savePeriods(S.periods);
  void syncReminders();
  render();
  toast(t(lang, "period_added"));
}

async function setPeriodEnd(id: string, date: string) {
  if (!S) return;
  const lang = uiLang();
  const list = S.periods.map((p) => (p.id === id ? { ...p, end: date < p.start ? p.start : date } : p));
  S.periods = sortPeriods(list);
  await savePeriods(S.periods);
  void syncReminders();
  render();
  toast(t(lang, "period_ended"));
}

async function removePeriod(id: string) {
  if (!S) return;
  const lang = uiLang();
  if (!(await nt.ui.confirm(t(lang, "confirm_del_period")))) return;
  S.periods = S.periods.filter((p) => p.id !== id);
  await savePeriods(S.periods);
  void syncReminders();
  render();
  toast(t(lang, "deleted"));
}

async function pickPeriodStart() {
  const date = await nt.ui.pickDate();
  if (date) await addPeriod(date);
}

async function pickLmp() {
  const date = await nt.ui.pickDate();
  if (!date) return;
  await setLmp(date);
}

async function setLmp(lmp: string) {
  if (!S) return;
  const lang = uiLang();
  S.pregnancy = { lmp };
  S.settings = { ...S.settings, mode: "pregnant" };
  await savePregnancy(S.pregnancy);
  await saveSettings(S.settings);
  void syncReminders();
  render();
  toast(t(lang, "preg_set_done"));
}

async function clearPregnancy() {
  if (!S) return;
  const lang = uiLang();
  if (!(await nt.ui.confirm(t(lang, "preg_confirm_end")))) return;
  S.pregnancy = null;
  S.settings = { ...S.settings, mode: "cycle" };
  await savePregnancy(null);
  await saveSettings(S.settings);
  void syncReminders();
  render();
  toast(t(lang, "preg_cleared"));
}

// ---------- 事件 ----------

const handlers: Record<string, (el: HTMLElement) => void | Promise<void>> = {
  "start-today": () => addPeriod(todayStr()),
  "end-today": () => {
    const p = lastPeriodEndingOn(todayStr());
    if (p) return setPeriodEnd(p.id, todayStr());
  },
  "pick-period": () => pickPeriodStart(),
  "start-on": (el) => addPeriod(el.dataset.date!),
  "end-on": (el) => {
    const date = el.dataset.date!;
    const p = S ? periodOn(date, S.periods, S.settings) : null;
    if (p) return setPeriodEnd(p.id, date);
  },
  "del-period": (el) => {
    const id = el.dataset.id;
    if (id) return removePeriod(id);
  },
  "pick-day": (el) => {
    const date = el.dataset.date ?? null;
    if (!date) return;
    selectDay(sel === date ? null : date);
  },
  "close-day": () => selectDay(null),
  "save-day": async () => {
    await flushSave();
    toast(t(uiLang(), "saved"));
  },
  "month-prev": () => {
    viewM -= 1;
    if (viewM < 1) {
      viewM = 12;
      viewY -= 1;
    }
    render();
  },
  "month-next": () => {
    viewM += 1;
    if (viewM > 12) {
      viewM = 1;
      viewY += 1;
    }
    render();
  },
  "preg-set": () => pickLmp(),
  "preg-end": () => clearPregnancy(),
};

app.addEventListener("click", (e) => {
  const target = e.target as Element | null;
  const logEl = target?.closest?.("[data-log]");
  if (logEl) {
    toggleLog(logEl.getAttribute("data-log") ?? "");
    return;
  }
  const actEl = target?.closest?.("[data-act]") as HTMLElement | null;
  if (!actEl) return;
  const name = actEl.getAttribute("data-act") ?? "";
  const fn = handlers[name];
  if (fn) void Promise.resolve(fn(actEl)).catch((err: unknown) => toast((err as Error).message));
});

app.addEventListener("input", (e) => {
  const el = e.target as HTMLInputElement | null;
  const field = el?.dataset?.in;
  if (!field || !draft) return;
  if (field === "bbt") {
    const v = el.value.trim();
    if (v === "") delete draft.bbt;
    else {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 30 && n <= 45) draft.bbt = Math.round(n * 100) / 100;
    }
  } else if (field === "note") {
    draft.note = el.value;
  }
  queueSave();
});

seg.addEventListener("change", () => {
  void (async () => {
    if (!S) return;
    const mode = seg.value as Mode;
    if (mode === S.settings.mode) return;
    S.settings = { ...S.settings, mode };
    await saveSettings(S.settings);
    void syncReminders();
    render();
  })();
});

nt.on("context", () => render());
nt.on("data", () => {
  if (saving || saveTimer || dirty) return;
  void reload();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") render();
});

function scheduleMidnight() {
  clearTimeout(midnight);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  midnight = window.setTimeout(() => {
    render();
    scheduleMidnight();
  }, next.getTime() - now.getTime());
}

async function boot() {
  S = await loadState();
  const now = new Date();
  viewY = now.getFullYear();
  viewM = now.getMonth() + 1;
  render();
  scheduleMidnight();
  void syncReminders();
}

void boot();
