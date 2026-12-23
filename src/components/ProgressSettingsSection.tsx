import React from 'react';
import { Minus, Plus, Target } from 'lucide-react';
import type { NotificationSettings } from '../types';
import { DEFAULT_FOCUS_GOAL_MINUTES, focusGoalMinutes } from '../lib/progressScore';
import { availableMinutesByWeekday } from '../lib/dailyPlan';
import { SettingIcon, SettingsGroup } from './ui/SettingsList';

interface ProgressSettingsSectionProps {
  settings: NotificationSettings;
  onUpdateSettings: (next: NotificationSettings) => void;
}

const FOCUS_CHOICES = [0, 25, 50, 75, 100, 150, 200];
const MAX_DAY_MINUTES = 12 * 60;
const DAY_STEP_MINUTES = 30;
const DAYS = [
  { short: 'Sun', name: 'Sunday' },
  { short: 'Mon', name: 'Monday' },
  { short: 'Tue', name: 'Tuesday' },
  { short: 'Wed', name: 'Wednesday' },
  { short: 'Thu', name: 'Thursday' },
  { short: 'Fri', name: 'Friday' },
  { short: 'Sat', name: 'Saturday' },
];

const stepButton = 'grid size-11 place-items-center rounded-lg text-indigo-700 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-35 disabled:hover:bg-transparent dark:text-indigo-300 dark:hover:bg-slate-800';

function hoursLabel(minutes: number): string {
  return `${Number((minutes / 60).toFixed(1))}h`;
}

/** One line for the Settings list: "50 min focus, 28h a week". */
export function planningSummary(settings: NotificationSettings): string {
  const goal = focusGoalMinutes(settings);
  const week = availableMinutesByWeekday(settings).reduce((sum, minutes) => sum + minutes, 0);
  return `${goal === 0 ? 'No focus goal' : `${goal} min focus`}, ${hoursLabel(week)} a week`;
}

/** Settings for the Daily Progress Score and planning. */
export const ProgressSettingsSection: React.FC<ProgressSettingsSectionProps> = ({ settings, onUpdateSettings }) => {
  const goal = focusGoalMinutes(settings);
  const hours = availableMinutesByWeekday(settings);

  const setDay = (day: number, minutes: number) => {
    const next = [...hours];
    next[day] = Math.min(MAX_DAY_MINUTES, Math.max(0, minutes));
    onUpdateSettings({ ...settings, availableMinutesByWeekday: next });
  };

  return (
    <>
      <SettingsGroup title="Focus">
        <label className="flex min-h-15 items-center gap-3 px-3.5 py-2.5">
          <SettingIcon icon={Target} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] leading-5 font-medium">Daily focus goal</span>
            <span className="mt-0.5 block text-[13px] leading-[1.125rem] text-slate-600 dark:text-slate-400">Focus Room minutes</span>
          </span>
          <select
            value={FOCUS_CHOICES.includes(goal) ? goal : DEFAULT_FOCUS_GOAL_MINUTES}
            onChange={(event) => onUpdateSettings({ ...settings, dailyFocusGoalMinutes: Number(event.target.value) })}
            className="min-h-11 shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {FOCUS_CHOICES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0 ? 'Off' : `${minutes} min`}
              </option>
            ))}
          </select>
        </label>
      </SettingsGroup>

      <SettingsGroup title="Time for tasks" note="The morning plan keeps your picks within these hours.">
        {DAYS.map(({ short, name }, day) => (
          <div key={short} role="group" aria-label={name} className="flex min-h-12 items-center gap-3 pr-1.5 pl-3.5">
            <span aria-hidden="true" className="w-9 text-[15px] font-medium">{short}</span>
            <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <span
                className="block h-full rounded-full bg-indigo-600 transition-[width] motion-reduce:transition-none dark:bg-indigo-400"
                style={{ width: `${(hours[day] / MAX_DAY_MINUTES) * 100}%` }}
              />
            </span>
            <span className="flex items-center">
              <button type="button" aria-label={`Less time on ${name}`} disabled={hours[day] <= 0} onClick={() => setDay(day, hours[day] - DAY_STEP_MINUTES)} className={stepButton}>
                <Minus aria-hidden="true" className="size-4" />
              </button>
              <span aria-live="polite" className="w-11 text-center text-sm font-semibold tabular-nums">{hoursLabel(hours[day])}</span>
              <button type="button" aria-label={`More time on ${name}`} disabled={hours[day] >= MAX_DAY_MINUTES} onClick={() => setDay(day, hours[day] + DAY_STEP_MINUTES)} className={stepButton}>
                <Plus aria-hidden="true" className="size-4" />
              </button>
            </span>
          </div>
        ))}
        <p className="flex min-h-11 items-center justify-between px-3.5 text-sm font-semibold">
          <span>Whole week</span>
          <span className="tabular-nums">{hoursLabel(hours.reduce((sum, minutes) => sum + minutes, 0))}</span>
        </p>
      </SettingsGroup>
    </>
  );
};
