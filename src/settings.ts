import "./settings.css";
import { DEFAULT_SETTINGS, LIMITS, loadState, saveLogs, savePeriods, savePregnancy, saveSettings, syncReminders, type Settings } from "./model";
import { t, uiLang } from "./i18n";

type NumKey = "cycleLength" | "periodLength" | "remindDays";

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

let settings: Settings = { ...DEFAULT_SETTINGS };

async function apply(): Promise<void> {
  await saveSettings(settings);
  void syncReminders();
}

function stepperRow(key: NumKey, label: string, sub: string): HTMLElement {
  const row = document.createElement("nt-row");
  const subEl = document.createElement("span");
  subEl.slot = "sub";
  subEl.textContent = sub;
  const end = document.createElement("label");
  end.slot = "end";
  const stepper = document.createElement("nt-stepper") as HTMLElement & { value: number };
  stepper.setAttribute("min", String(LIMITS[key].min));
  stepper.setAttribute("max", String(LIMITS[key].max));
  stepper.setAttribute("step", "1");
  stepper.setAttribute("value", String(settings[key]));
  stepper.setAttribute("aria-label", label);
  stepper.addEventListener("change", () => {
    settings = { ...settings, [key]: stepper.value };
    void apply();
  });
  const unit = document.createElement("span");
  unit.textContent = t(uiLang(), "st_days");
  end.append(stepper, unit);
  row.append(label, subEl, end);
  return row;
}

function switchRow(label: string, sub: string): HTMLElement {
  const row = document.createElement("nt-row");
  const subEl = document.createElement("span");
  subEl.slot = "sub";
  subEl.textContent = sub;
  const sw = document.createElement("nt-switch") as HTMLElement & { checked: boolean };
  sw.slot = "end";
  sw.checked = settings.remind;
  sw.setAttribute("aria-label", label);
  sw.addEventListener("change", () => {
    settings = { ...settings, remind: sw.checked };
    void apply();
  });
  row.append(label, subEl, sw);
  return row;
}

async function clearAll(): Promise<void> {
  const lang = uiLang();
  if (!(await nt.ui.confirm(t(lang, "st_clear_confirm")))) return;
  await Promise.all([savePeriods([]), saveLogs({}), savePregnancy(null)]);
  settings = { ...settings, mode: "cycle" };
  await saveSettings(settings);
  void syncReminders();
  void nt.ui.toast(t(lang, "st_cleared"));
}

function draw(): void {
  const lang = uiLang();
  $("#h-cycle").textContent = t(lang, "st_cycle");
  $("#g-cycle").replaceChildren(
    stepperRow("cycleLength", t(lang, "st_cycle_len"), t(lang, "st_cycle_len_sub")),
    stepperRow("periodLength", t(lang, "st_period_len"), t(lang, "st_period_len_sub")),
  );
  $("#h-remind").textContent = t(lang, "st_remind");
  $("#g-remind").replaceChildren(
    switchRow(t(lang, "st_remind_on"), t(lang, "st_remind_on_sub")),
    stepperRow("remindDays", t(lang, "st_remind_days"), t(lang, "st_remind_days_sub")),
  );
  $("#h-data").textContent = t(lang, "st_data");
  const clearBtn = document.createElement("nt-button");
  clearBtn.setAttribute("variant", "text");
  clearBtn.textContent = t(lang, "st_clear");
  clearBtn.addEventListener("click", () => void clearAll());
  const row = document.createElement("nt-row");
  row.append(clearBtn);
  $("#g-data").replaceChildren(row);
  $("#note").textContent = t(lang, "st_note");
}

async function load(): Promise<void> {
  const state = await loadState();
  settings = state.settings;
  draw();
}

nt.on("data", () => void load());
nt.on("context", () => draw());
void load();
