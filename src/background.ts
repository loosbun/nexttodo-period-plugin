// 后台：给 agent 用的动作，以及定时把经期 / 排卵提醒排成 30 天内的通知。
import type { Json } from "@nexttodo/plugin";
import {
  LH_STATES,
  SYMPTOMS,
  addDays,
  analyzeCycle,
  analyzePregnancy,
  cleanLog,
  diffDays,
  fmtDate,
  isDate,
  loadState,
  periodOn,
  saveLogs,
  savePregnancy,
  savePeriods,
  saveSettings,
  sortPeriods,
  syncReminders,
  todayStr,
  type DayLog,
  type Flow,
  type Lh,
  type Period,
  type State,
  type Symptom,
} from "./model";
import { t } from "./i18n";

function lang(): "zh" | "en" {
  return nt.context.language === "zh" ? "zh" : "en";
}

function dateArg(value: Json | undefined, name: string): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (!isDate(value)) throw new Error(`${name} 必须是 YYYY-MM-DD 的日期 / ${name} must be a date in YYYY-MM-DD`);
  return value;
}

function periodView(p: Period, state: State): Record<string, Json> {
  const end = p.end ?? addDays(p.start, Math.max(0, state.settings.periodLength - 1));
  return { id: p.id, start: p.start, end: p.end ?? null, periodEnd: end, days: diffDays(p.start, end) + 1, ongoing: !p.end };
}

function summaryOf(state: State, today: string, lg: "zh" | "en"): string {
  if (state.settings.mode === "pregnant" && state.pregnancy) {
    const pi = analyzePregnancy(state.pregnancy.lmp, today);
    return `${t(lg, "preg_label", pi.weeks, pi.dayOfWeek)} · ${t(lg, "preg_due")} ${fmtDate(pi.due, lg)}`;
  }
  const info = analyzeCycle(state.periods, state.settings, today);
  if (!info.hasData) return t(lg, "no_data_title");
  const title = info.onPeriod ? t(lg, "period_day", info.cycleDay) : t(lg, "cycle_day", info.cycleDay);
  const parts = [title, t(lg, `phase_${info.phase}`)];
  if (info.lateDays > 0) parts.push(t(lg, "days_late", info.lateDays));
  else if (info.nextStart) parts.push(`${t(lg, "next_period")} ${fmtDate(info.nextStart, lg)}`);
  return parts.join(" · ");
}

async function status(): Promise<Json> {
  const state = await loadState();
  const today = todayStr();
  const lg = lang();
  const info = analyzeCycle(state.periods, state.settings, today);
  const cycle: Record<string, Json> = {
    hasRecords: info.hasData,
    cycleDay: info.hasData ? info.cycleDay : null,
    phase: info.phase,
    avgCycleDays: info.avgCycle,
    avgFromCycles: info.avgFrom,
    lastPeriodStart: info.lastStart,
    nextPeriod: info.nextStart,
    daysToNextPeriod: info.daysToNext,
    lateDays: info.lateDays,
    ovulation: info.ovulation,
    fertileStart: info.fertileStart,
    fertileEnd: info.fertileEnd,
    periodEnd: info.periodEnd,
  };
  let pregnancy: Json = null;
  if (state.pregnancy) {
    const pi = analyzePregnancy(state.pregnancy.lmp, today);
    pregnancy = {
      lmp: pi.lmp,
      due: pi.due,
      daysPregnant: pi.days,
      weeks: pi.weeks,
      daysInWeek: pi.dayOfWeek,
      daysToDue: pi.daysToDue,
      trimester: pi.trimester,
    };
  }
  const recentPeriods: Json[] = sortPeriods(state.periods).slice(-6).reverse().map((p) => periodView(p, state) as Json);
  const recentLogs: Json[] = Object.entries(state.logs)
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 7)
    .map(([date, log]) => ({ date, ...log }) as unknown as Json);
  return {
    today,
    mode: state.settings.mode,
    summary: summaryOf(state, today, lg),
    cycle,
    pregnancy,
    recentPeriods,
    recentLogs,
  } as Json;
}

nt.actions.handle("status", () => status());

nt.actions.handle("list_periods", async (args) => {
  const state = await loadState();
  const raw = args.count;
  const count = typeof raw === "number" && Number.isFinite(raw) ? Math.min(24, Math.max(1, Math.round(raw))) : 12;
  const periods: Json[] = sortPeriods(state.periods).slice(-count).reverse().map((p) => periodView(p, state) as Json);
  return { today: todayStr(), count: periods.length, periods } as Json;
});

nt.actions.handle("log_period", async (args) => {
  const state = await loadState();
  const today = todayStr();
  const lg = lang();
  const start = dateArg(args.start, "start") ?? today;
  const end = dateArg(args.end, "end");
  if (start > today) throw new Error("开始日不能晚于今天 / start cannot be after today");
  if (!state.periods.some((p) => p.start === start) && periodOn(start, state.periods, state.settings) !== null) {
    throw new Error("这一天已经在一条经期记录里了 / That day is already inside a recorded period");
  }
  if (end && end > today) throw new Error("结束日不能晚于今天 / end cannot be after today");
  if (end && end < start) throw new Error("结束日不能早于开始日 / end cannot be before start");

  let periods: Period[];
  const same = state.periods.find((p) => p.start === start);
  if (same) {
    periods = state.periods.map((p) => (p.id === same.id && end ? { ...p, end } : p));
  } else {
    periods = [...state.periods];
    const prev = sortPeriods(periods)
      .filter((p) => p.start < start)
      .pop();
    if (prev && !prev.end && diffDays(prev.start, start) <= 12) {
      periods = periods.map((p) => (p.id === prev.id ? { ...p, end: addDays(start, -1) } : p));
    }
    periods.push(end ? { id: nt.id(), start, end } : { id: nt.id(), start });
  }
  periods = sortPeriods(periods);
  await savePeriods(periods);
  void syncReminders();
  const saved = periods.find((p) => p.start === start) as Period;
  return {
    ok: true,
    period: periodView(saved, { ...state, periods }) as Json,
    summary: summaryOf({ ...state, periods }, today, lg),
    message: lg === "zh" ? "已记录经期" : "Period saved",
  } as Json;
});

nt.actions.handle("log_day", async (args) => {
  const state = await loadState();
  const today = todayStr();
  const date = dateArg(args.date, "date") ?? today;
  if (date > today) throw new Error("日期不能晚于今天 / date cannot be after today");
  const logs: Record<string, DayLog> = { ...state.logs };

  if (args.clear === true) {
    delete logs[date];
    await saveLogs(logs);
    return { ok: true, date, log: null, message: lang() === "zh" ? "已清空这一天" : "Day cleared" } as Json;
  }

  const current: DayLog = { ...(logs[date] ?? {}) };
  let touched = false;

  if (args.flow !== undefined) {
    if (args.flow !== 1 && args.flow !== 2 && args.flow !== 3) throw new Error("flow 只能是 1、2、3 / flow must be 1, 2 or 3");
    current.flow = args.flow as Flow;
    touched = true;
  }
  if (args.symptoms !== undefined) {
    if (!Array.isArray(args.symptoms)) throw new Error("symptoms 必须是数组 / symptoms must be an array");
    const list: Symptom[] = [];
    for (const s of args.symptoms) {
      if (typeof s !== "string" || !(SYMPTOMS as readonly string[]).includes(s)) throw new Error(`未知的症状 / Unknown symptom: ${String(s)}`);
      list.push(s as Symptom);
    }
    if (list.length) current.symptoms = [...new Set(list)];
    else delete current.symptoms;
    touched = true;
  }
  if (args.bbt !== undefined) {
    if (typeof args.bbt !== "number" || !Number.isFinite(args.bbt) || args.bbt < 35 || args.bbt > 42) throw new Error("bbt 应在 35–42 之间 / bbt must be between 35 and 42");
    current.bbt = Math.round(args.bbt * 100) / 100;
    touched = true;
  }
  if (args.lh !== undefined) {
    if (typeof args.lh !== "string" || !(LH_STATES as readonly string[]).includes(args.lh)) throw new Error("lh 只能是 neg、weak、pos 或 strong / lh must be neg, weak, pos or strong");
    current.lh = args.lh as Lh;
    touched = true;
  }
  if (args.intimacy !== undefined) {
    if (typeof args.intimacy !== "boolean") throw new Error("intimacy 必须是 true 或 false / intimacy must be true or false");
    if (args.intimacy) current.intimacy = true;
    else delete current.intimacy;
    touched = true;
  }
  if (args.note !== undefined) {
    if (typeof args.note !== "string") throw new Error("note 必须是字符串 / note must be a string");
    if (args.note.trim()) current.note = args.note.trim().slice(0, 500);
    else delete current.note;
    touched = true;
  }
  if (!touched) throw new Error("没有给出要记录的字段（flow、symptoms、bbt、lh、intimacy、note 或 clear） / No field given (flow, symptoms, bbt, lh, intimacy, note or clear)");

  const clean = cleanLog(current);
  if (Object.keys(clean).length) logs[date] = clean;
  else delete logs[date];
  await saveLogs(logs);
  return {
    ok: true,
    date,
    log: Object.keys(clean).length ? (clean as unknown as Json) : null,
    message: lang() === "zh" ? "已保存这一天的记录" : "Day log saved",
  } as Json;
});

nt.actions.handle("set_pregnant", async (args) => {
  const state = await loadState();
  const today = todayStr();
  const lg = lang();

  if (args.clear === true) {
    await savePregnancy(null);
    await saveSettings({ ...state.settings, mode: "cycle" });
    void syncReminders();
    return { ok: true, mode: "cycle", pregnant: false, message: lg === "zh" ? "已清除孕期记录" : "Pregnancy cleared" } as Json;
  }

  const lmpArg = dateArg(args.lmp, "lmp");
  const dueArg = dateArg(args.due, "due");
  if (lmpArg && dueArg) throw new Error("lmp 和 due 只给一个 / Give either lmp or due, not both");
  if (!lmpArg && !dueArg) throw new Error("需要给出 lmp 或 due（或用 clear: true 清除） / Provide lmp or due (or clear: true)");
  const lmp = lmpArg ?? addDays(dueArg as string, -280);
  if (lmp > today) throw new Error("末次月经第一天不能晚于今天 / lmp cannot be after today");

  await savePregnancy({ lmp });
  await saveSettings({ ...state.settings, mode: "pregnant" });
  void syncReminders();
  const pi = analyzePregnancy(lmp, today);
  return {
    ok: true,
    mode: "pregnant",
    lmp: pi.lmp,
    due: pi.due,
    weeks: pi.weeks,
    daysInWeek: pi.dayOfWeek,
    daysToDue: pi.daysToDue,
    message: lg === "zh" ? `已设置孕期：孕 ${pi.weeks} 周 + ${pi.dayOfWeek} 天，预产期 ${fmtDate(pi.due, lg)}` : `Pregnancy set: ${pi.weeks}w + ${pi.dayOfWeek}d, due ${fmtDate(pi.due, lg)}`,
  } as Json;
});

nt.actions.handle("set_mode", async (args) => {
  const mode = args.mode;
  if (mode !== "cycle" && mode !== "trying" && mode !== "pregnant") throw new Error("mode 只能是 cycle、trying 或 pregnant / mode must be cycle, trying or pregnant");
  const state = await loadState();
  await saveSettings({ ...state.settings, mode });
  void syncReminders();
  return { ok: true, mode, message: lang() === "zh" ? `已切换到${t(lang(), `mode_${mode}`)}模式` : `Switched to ${t(lang(), `mode_${mode}`)} mode` } as Json;
});

// 提醒：加载时排一次，之后每 30 分钟对一次（数据或语言变了就重排）。
void syncReminders();
setInterval(() => void syncReminders(), 30 * 60 * 1000);
nt.on("context", () => void syncReminders());
