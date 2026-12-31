// 经期备孕：数据模型、周期与孕期计算、提醒排程。主页面、设置页和后台共用这一份。
import type { Json } from "@nexttodo/plugin";
import type { Lang } from "./i18n";

export type Mode = "cycle" | "trying" | "pregnant";
export type Flow = 1 | 2 | 3;
export const SYMPTOMS = ["cramps", "backache", "headache", "breast", "mood", "fatigue", "bloating", "nausea"] as const;
export type Symptom = (typeof SYMPTOMS)[number];
export const LH_STATES = ["neg", "weak", "pos", "strong"] as const;
export type Lh = (typeof LH_STATES)[number];

/** 一次经期：开始日，结束日（没记就按经期天数推算）。 */
export interface Period {
  id: string;
  start: string;
  end?: string;
}

/** 某一天的记录：经量、症状、基础体温、排卵试纸、同房、备注。 */
export interface DayLog {
  flow?: Flow;
  symptoms?: Symptom[];
  bbt?: number;
  lh?: Lh;
  intimacy?: boolean;
  note?: string;
}

/** 孕期：末次月经第一天（预产期 = 末次月经 + 280 天）。 */
export interface Pregnancy {
  lmp: string;
}

export interface Settings {
  mode: Mode;
  cycleLength: number;
  periodLength: number;
  remind: boolean;
  remindDays: number;
}

export interface State {
  settings: Settings;
  periods: Period[];
  logs: Record<string, DayLog>;
  pregnancy: Pregnancy | null;
}

export const KEYS = { settings: "settings", periods: "periods", logs: "logs", pregnancy: "pregnancy" } as const;
export const DEFAULT_SETTINGS: Settings = { mode: "cycle", cycleLength: 28, periodLength: 5, remind: true, remindDays: 3 };
export const LIMITS = {
  cycleLength: { min: 15, max: 60 },
  periodLength: { min: 1, max: 14 },
  remindDays: { min: 0, max: 14 },
} as const;

/** 黄体期长度固定按 14 天算：排卵日 = 下次经期 - 14。 */
export const LUTEAL = 14;
export const FERTILE_BEFORE = 5;
export const FERTILE_AFTER = 1;
export const PREGNANCY_DAYS = 280;

// ---------- 日期 ----------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** 本设备时区的今天，`YYYY-MM-DD`。 */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayStr(now: Date = new Date()): string {
  return ymd(now);
}

export function parseYmd(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dayNum(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function addDays(date: string, n: number): string {
  const dt = new Date((dayNum(date) + n) * 86400000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/** `b - a`，单位天。 */
export function diffDays(a: string, b: string): number {
  return dayNum(b) - dayNum(a);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

const WD_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function weekdayShort(date: string, lang: Lang): string {
  return (lang === "zh" ? WD_ZH : WD_EN)[parseYmd(date).getDay()];
}

/** “12月31日” / “Dec 31”。 */
export function fmtDate(date: string, lang: Lang): string {
  const [, m, d] = date.split("-").map(Number);
  if (lang === "zh") return `${m}月${d}日`;
  return new Date(2000, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function fmtFullDate(date: string, lang: Lang): string {
  const [y, m, d] = date.split("-").map(Number);
  if (lang === "zh") return `${y}年${m}月${d}日`;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

/** 同月同年的区间写成“12月19日–25日”；跨月写成“11月28日–12月4日”。 */
export function fmtRange(start: string, end: string, lang: Lang): string {
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  if (lang === "zh") {
    if (sy === ey && sm === em) return `${sm}月${sd}日–${ed}日`;
    return `${sm}月${sd}日–${em}月${ed}日`;
  }
  if (sy === ey && sm === em) return `${new Date(sy, sm - 1, sd).toLocaleDateString("en-US", { month: "short" })} ${sd}–${ed}`;
  if (sy === ey) {
    return `${new Date(sy, sm - 1, sd).toLocaleDateString("en-US", { month: "short" })} ${sd} – ${new Date(ey, em - 1, ed).toLocaleDateString("en-US", { month: "short" })} ${ed}`;
  }
  return `${fmtDate(start, lang)} – ${fmtDate(end, lang)}`;
}

// ---------- 读取与保存 ----------

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function asSettings(value: unknown): Settings {
  const o = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  const mode: Mode = o.mode === "trying" || o.mode === "pregnant" ? o.mode : "cycle";
  return {
    mode,
    cycleLength: clampInt(o.cycleLength, DEFAULT_SETTINGS.cycleLength, LIMITS.cycleLength.min, LIMITS.cycleLength.max),
    periodLength: clampInt(o.periodLength, DEFAULT_SETTINGS.periodLength, LIMITS.periodLength.min, LIMITS.periodLength.max),
    remind: o.remind !== false,
    remindDays: clampInt(o.remindDays, DEFAULT_SETTINGS.remindDays, LIMITS.remindDays.min, LIMITS.remindDays.max),
  };
}

export function asPeriods(value: unknown): Period[] {
  if (!Array.isArray(value)) return [];
  const out: Period[] = [];
  const ids = new Set<string>();
  const starts = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (!isDate(o.start)) continue;
    if (starts.has(o.start)) continue;
    const id = typeof o.id === "string" && o.id ? o.id : `p-${o.start}`;
    if (ids.has(id)) continue;
    const p: Period = { id, start: o.start };
    if (isDate(o.end) && o.end >= o.start) p.end = o.end;
    ids.add(id);
    starts.add(o.start);
    out.push(p);
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  return out;
}

export function cleanLog(value: unknown): DayLog {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const o = value as Record<string, unknown>;
  const log: DayLog = {};
  if (o.flow === 1 || o.flow === 2 || o.flow === 3) log.flow = o.flow;
  if (Array.isArray(o.symptoms)) {
    const list = (o.symptoms as unknown[]).filter((x): x is Symptom => typeof x === "string" && (SYMPTOMS as readonly string[]).includes(x));
    const uniq = [...new Set(list)];
    if (uniq.length) log.symptoms = uniq;
  }
  if (typeof o.bbt === "number" && Number.isFinite(o.bbt) && o.bbt >= 30 && o.bbt <= 45) log.bbt = Math.round(o.bbt * 100) / 100;
  if (typeof o.lh === "string" && (LH_STATES as readonly string[]).includes(o.lh)) log.lh = o.lh as Lh;
  if (o.intimacy === true) log.intimacy = true;
  if (typeof o.note === "string" && o.note.trim()) log.note = o.note.trim().slice(0, 500);
  return log;
}

export function asLogs(value: unknown): Record<string, DayLog> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, DayLog> = {};
  for (const [date, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isDate(date)) continue;
    const log = cleanLog(raw);
    if (Object.keys(log).length) out[date] = log;
  }
  return out;
}

export function asPregnancy(value: unknown): Pregnancy | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  if (isDate(o.lmp)) return { lmp: o.lmp };
  if (isDate(o.due)) return { lmp: addDays(o.due, -PREGNANCY_DAYS) };
  return null;
}

export async function loadState(): Promise<State> {
  const [s, p, l, g] = await Promise.all([
    nt.storage.get(KEYS.settings),
    nt.storage.get(KEYS.periods),
    nt.storage.get(KEYS.logs),
    nt.storage.get(KEYS.pregnancy),
  ]);
  return { settings: asSettings(s), periods: asPeriods(p), logs: asLogs(l), pregnancy: asPregnancy(g) };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await nt.storage.set(KEYS.settings, settings as unknown as NonNullable<Json>);
}

export async function savePeriods(periods: Period[]): Promise<void> {
  await nt.storage.set(KEYS.periods, periods as unknown as NonNullable<Json>);
}

export async function saveLogs(logs: Record<string, DayLog>): Promise<void> {
  await nt.storage.set(KEYS.logs, logs as unknown as NonNullable<Json>);
}

export async function savePregnancy(pregnancy: Pregnancy | null): Promise<void> {
  if (pregnancy) await nt.storage.set(KEYS.pregnancy, pregnancy as unknown as NonNullable<Json>);
  else await nt.storage.remove(KEYS.pregnancy);
}

// ---------- 经期周期 ----------

export type Phase = "none" | "period" | "follicular" | "fertile" | "ovulation" | "luteal";

export interface CycleInfo {
  hasData: boolean;
  /** 本次预测用的平均周期（有历史用历史，没有用设置里的默认值）。 */
  avgCycle: number;
  /** 平均周期来自几次历史周期；0 表示用的是默认值。 */
  avgFrom: number;
  lastStart: string | null;
  cycleDay: number;
  phase: Phase;
  /** 预测的下次经期开始日（若已推迟，这个日期在今天之前）。 */
  nextStart: string | null;
  ovulation: string | null;
  fertileStart: string | null;
  fertileEnd: string | null;
  daysToNext: number | null;
  /** 今天超过预测经期日的天数；0 表示没推迟。 */
  lateDays: number;
  daysToOvulation: number | null;
  inFertile: boolean;
  onPeriod: boolean;
  /** 当前这次经期的结束日（记了就按记录的，没记按经期天数推算）。 */
  periodEnd: string | null;
}

/** 这次经期占到的最后一天：记了结束日就用它，否则按设置的经期天数推算。 */
export function periodEndOf(p: Period, settings: Settings): string {
  if (p.end && p.end >= p.start) return p.end;
  return addDays(p.start, Math.max(0, settings.periodLength - 1));
}

export function sortPeriods(periods: Period[]): Period[] {
  return [...periods].sort((a, b) => a.start.localeCompare(b.start));
}

export function analyzeCycle(periods: Period[], settings: Settings, today: string): CycleInfo {
  const sorted = sortPeriods(periods.filter((p) => isDate(p.start)));
  const past = sorted.filter((p) => p.start <= today);
  const last = past.length ? past[past.length - 1] : null;

  const lens: number[] = [];
  for (let i = 1; i < past.length; i++) {
    const d = diffDays(past[i - 1].start, past[i].start);
    if (d >= 15 && d <= 60) lens.push(d);
  }
  const use = lens.slice(-6);
  const avgCycle = use.length ? Math.round(use.reduce((a, b) => a + b, 0) / use.length) : settings.cycleLength;

  if (!last) {
    return {
      hasData: false, avgCycle, avgFrom: use.length, lastStart: null, cycleDay: 0, phase: "none",
      nextStart: null, ovulation: null, fertileStart: null, fertileEnd: null, daysToNext: null,
      lateDays: 0, daysToOvulation: null, inFertile: false, onPeriod: false, periodEnd: null,
    };
  }

  const cycleDay = diffDays(last.start, today) + 1;
  const nextStart = addDays(last.start, avgCycle);
  const lateDays = Math.max(0, diffDays(nextStart, today));
  const ovulation = addDays(nextStart, -LUTEAL);
  const fertileStart = addDays(ovulation, -FERTILE_BEFORE);
  const fertileEnd = addDays(ovulation, FERTILE_AFTER);
  const periodEnd = periodEndOf(last, settings);
  const onPeriod = today >= last.start && today <= periodEnd;

  let phase: Phase;
  if (onPeriod) phase = "period";
  else if (lateDays > 0) phase = "luteal";
  else if (today === ovulation) phase = "ovulation";
  else if (today >= fertileStart && today <= fertileEnd) phase = "fertile";
  else if (today < fertileStart) phase = "follicular";
  else phase = "luteal";

  return {
    hasData: true, avgCycle, avgFrom: use.length, lastStart: last.start, cycleDay, phase,
    nextStart, ovulation, fertileStart, fertileEnd,
    daysToNext: diffDays(today, nextStart), lateDays,
    daysToOvulation: diffDays(today, ovulation),
    inFertile: today >= fertileStart && today <= fertileEnd,
    onPeriod, periodEnd,
  };
}

/** 某天在日历上的状态：实际经期、预测经期、易孕期、排卵日。 */
export interface DayMark {
  period: boolean;
  predicted: boolean;
  fertile: boolean;
  ovulation: boolean;
}

export function dayMark(date: string, periods: Period[], settings: Settings, info: CycleInfo, today: string): DayMark {
  const period = periods.some((p) => date >= p.start && date <= periodEndOf(p, settings));
  let predicted = false;
  let fertile = false;
  let ovulation = false;
  if (info.hasData && info.nextStart && info.nextStart >= today && !period) {
    if (date >= info.nextStart && date <= addDays(info.nextStart, settings.periodLength - 1)) predicted = true;
    if (info.fertileStart && info.fertileEnd && date >= info.fertileStart && date <= info.fertileEnd) fertile = true;
    if (date === info.ovulation) ovulation = true;
  }
  return { period, predicted, fertile, ovulation };
}

/** 某天所在的经期记录（按推算的经期天数覆盖的也算）。 */
export function periodOn(date: string, periods: Period[], settings: Settings): Period | null {
  for (const p of periods) {
    if (date >= p.start && date <= periodEndOf(p, settings)) return p;
  }
  return null;
}

// ---------- 孕期 ----------

export type Trimester = 0 | 1 | 2 | 3;

export interface PregInfo {
  lmp: string;
  due: string;
  /** 从末次月经第一天到今天的天数。 */
  days: number;
  weeks: number;
  dayOfWeek: number;
  daysToDue: number;
  trimester: Trimester;
  /** 0–1，已过孕期比例。 */
  progress: number;
}

export function analyzePregnancy(lmp: string, today: string): PregInfo {
  const due = addDays(lmp, PREGNANCY_DAYS);
  const days = diffDays(lmp, today);
  const weeks = Math.floor(days / 7);
  const dayOfWeek = ((days % 7) + 7) % 7;
  const trimester: Trimester = days < 0 ? 0 : days < 98 ? 1 : days < 196 ? 2 : 3;
  return {
    lmp, due, days, weeks, dayOfWeek, daysToDue: diffDays(today, due), trimester,
    progress: Math.max(0, Math.min(1, days / PREGNANCY_DAYS)),
  };
}

export interface Checkup {
  id: string;
  fromWeek: number;
  toWeek: number;
  zh: string;
  en: string;
  zhTip: string;
  enTip: string;
}

/** 常规产检时间表（按孕周，通用参考）。 */
export const CHECKUPS: Checkup[] = [
  { id: "early-us", fromWeek: 6, toWeek: 8, zh: "早孕 B 超", en: "Early ultrasound", zhTip: "确认宫内孕与胎心", enTip: "Confirm intrauterine pregnancy and fetal heartbeat" },
  { id: "first-visit", fromWeek: 8, toWeek: 12, zh: "建档 · 首次产检", en: "First prenatal visit", zhTip: "建档，血压、体重、血常规、尿常规等", enTip: "Open maternity records; blood pressure, weight, routine blood and urine tests" },
  { id: "nt", fromWeek: 11, toWeek: 13, zh: "NT 检查", en: "NT scan", zhTip: "11–13⁺⁶ 周，颈项透明层超声", enTip: "11–13+6 weeks: nuchal translucency ultrasound" },
  { id: "screening", fromWeek: 15, toWeek: 20, zh: "中期唐筛", en: "Second-trimester screening", zhTip: "15–20⁺⁶ 周；NIPT 可在 12–22⁺⁶ 周做", enTip: "15–20+6 weeks; NIPT can be done at 12–22+6 weeks" },
  { id: "anomaly", fromWeek: 20, toWeek: 24, zh: "系统超声（大排畸）", en: "Anomaly scan", zhTip: "20–24 周，胎儿结构筛查", enTip: "20–24 weeks: fetal structural scan" },
  { id: "ogtt", fromWeek: 24, toWeek: 28, zh: "糖耐量试验（OGTT）", en: "Glucose tolerance test", zhTip: "24–28 周，空腹及服糖后 1、2 小时血糖", enTip: "24–28 weeks: fasting and 1- and 2-hour glucose" },
  { id: "biweekly", fromWeek: 28, toWeek: 36, zh: "每 2 周产检", en: "Checkup every 2 weeks", zhTip: "28–36 周，常规产检、数胎动", enTip: "28–36 weeks: routine checkups and fetal movement counting" },
  { id: "weekly", fromWeek: 36, toWeek: 40, zh: "每周产检 · 胎心监护", en: "Weekly checkup & NST", zhTip: "36 周起每周一次；37 周足月", enTip: "Weekly from 36 weeks; full term at 37 weeks" },
];

export interface CheckupDates {
  start: string;
  end: string;
}

/** 某个产检项目对应的日期范围：第 w 周从预产期 - (40 - w) × 7 天那天开始，到 toWeek 那周的最后一天。 */
export function checkupDates(checkup: Checkup, due: string): CheckupDates {
  return {
    start: addDays(due, -(40 - checkup.fromWeek) * 7),
    end: addDays(due, -(40 - checkup.toWeek) * 7 + 6),
  };
}

// ---------- 提醒 ----------

export const REMINDER_IDS = ["period", "ovulation", "fertile"] as const;

export interface Planned {
  id: (typeof REMINDER_IDS)[number];
  at: number;
  title: string;
  body: string;
}

function atNine(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d, 9, 0, 0, 0).getTime();
}

/** 未来 30 天内要发的提醒：下次经期（提前 remindDays 天）、排卵日、易孕期开始。 */
export function planReminders(settings: Settings, info: CycleInfo, today: string, lang: Lang, now: Date = new Date()): Planned[] {
  if (!settings.remind || !info.hasData || !info.nextStart || !info.ovulation || !info.fertileStart || !info.fertileEnd) return [];
  if (info.nextStart < today) return [];
  const nowMs = now.getTime();
  const out: Planned[] = [];
  const add = (id: Planned["id"], date: string, title: string, body: string) => {
    const at = atNine(date);
    if (at > nowMs && at - nowMs <= 29 * 86400000) out.push({ id, at, title, body });
  };
  const zh = lang === "zh";

  const remindDate = addDays(info.nextStart, -settings.remindDays);
  if (remindDate >= today) {
    add(
      "period",
      remindDate,
      zh ? "经期提醒" : "Period reminder",
      zh ? `预计 ${fmtDate(info.nextStart, lang)} 来潮（还有 ${diffDays(today, info.nextStart)} 天）` : `Your next period is expected on ${fmtDate(info.nextStart, lang)}.`,
    );
  }
  if (info.ovulation >= today) {
    add(
      "ovulation",
      info.ovulation,
      zh ? "排卵日" : "Ovulation day",
      zh ? `今天是预测的排卵日，易孕期 ${fmtDate(info.fertileStart, lang)}–${fmtDate(info.fertileEnd, lang)}` : `Today is your predicted ovulation day. Fertile window: ${fmtDate(info.fertileStart, lang)} – ${fmtDate(info.fertileEnd, lang)}.`,
    );
  }
  if (info.fertileStart >= today && info.fertileStart !== info.ovulation) {
    add(
      "fertile",
      info.fertileStart,
      zh ? "易孕期开始" : "Fertile window starts",
      zh ? `易孕期从今天开始，预计排卵日 ${fmtDate(info.ovulation, lang)}` : `Your fertile window starts today; predicted ovulation on ${fmtDate(info.ovulation, lang)}.`,
    );
  }
  return out;
}

/** 把提醒重排成当前的样子：排着的和要的不一样才写。 */
export async function syncReminders(): Promise<void> {
  try {
    if (!nt.context.can.notify) return;
    const state = await loadState();
    const today = todayStr();
    const info = analyzeCycle(state.periods, state.settings, today);
    const lang: Lang = nt.context.language === "zh" ? "zh" : "en";
    const planned = state.settings.mode === "pregnant" ? [] : planReminders(state.settings, info, today, lang);
    const existing = await nt.notify.list();
    const have = new Map(existing.map((n) => [n.id, n]));
    const want = new Map(planned.map((p) => [p.id, p]));
    for (const id of REMINDER_IDS) {
      const on = have.get(id);
      const to = want.get(id);
      if (to) {
        if (!on || on.at !== to.at || on.title !== to.title || on.body !== to.body) {
          await nt.notify.schedule({ id, at: to.at, title: to.title, body: to.body });
        }
      } else if (on) {
        await nt.notify.cancel(id);
      }
    }
  } catch {
    // 提醒排不上不打扰用户：页面照常用
  }
}
