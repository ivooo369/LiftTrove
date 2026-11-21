export interface WeekDayMeta {
  short: string;
  full: string;
}

export const WEEK_DAYS_ORDER: readonly WeekDayMeta[] = [
  { short: 'Mon', full: 'Monday' },
  { short: 'Tue', full: 'Tuesday' },
  { short: 'Wed', full: 'Wednesday' },
  { short: 'Thu', full: 'Thursday' },
  { short: 'Fri', full: 'Friday' },
  { short: 'Sat', full: 'Saturday' },
  { short: 'Sun', full: 'Sunday' },
];

export const STANDARD_SCHEDULE_DISTRIBUTIONS: Record<number, string[]> = {
  1: ['Wednesday'],
  2: ['Monday', 'Thursday'],
  3: ['Monday', 'Wednesday', 'Friday'],
  4: ['Monday', 'Tuesday', 'Thursday', 'Friday'],
  5: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  6: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  7: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
};

export const DAY_NORMALIZE_MAP: Record<string, string> = {
  mon: 'Monday',
  monday: 'Monday',
  tue: 'Tuesday',
  tuesday: 'Tuesday',
  wed: 'Wednesday',
  wednesday: 'Wednesday',
  thu: 'Thursday',
  thursday: 'Thursday',
  fri: 'Friday',
  friday: 'Friday',
  sat: 'Saturday',
  saturday: 'Saturday',
  sun: 'Sunday',
  sunday: 'Sunday',
};

/**
 * Strips leading weekday prefixes from day titles (e.g., "Monday: Chest + Triceps" -> "Chest + Triceps")
 */
export function cleanDayName(name: string): string {
  if (!name) return '';
  return name
    .replace(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)[\s:\-]+/i, '')
    .trim();
}

/**
 * Detects or assigns appropriate weekdays (Monday..Sunday) for each training day in a routine.
 */
export function assignWeekdaysToDays(dayNames: string[], preferredDays?: string[]): string[] {
  const count = dayNames.length;
  if (count === 0) return [];

  // 1. Check if day names have an explicit weekday prefix
  const prefixedDays = dayNames.map((name) => {
    const match = (name || '').match(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)[\s:\-]+/i);
    if (match) {
      return DAY_NORMALIZE_MAP[match[1].toLowerCase()] ?? null;
    }
    return null;
  });

  if (prefixedDays.every((d) => d !== null)) {
    return prefixedDays as string[];
  }

  // 2. Check preferred / configured schedule days
  if (preferredDays && preferredDays.length >= count) {
    const normalized = preferredDays.slice(0, count).map((d) => DAY_NORMALIZE_MAP[d.toLowerCase()] ?? d);
    if (normalized.length === count) {
      return normalized;
    }
  }

  // 3. Evidence-based standard distribution fallback
  const clamped = Math.min(7, Math.max(1, count));
  return STANDARD_SCHEDULE_DISTRIBUTIONS[clamped] || STANDARD_SCHEDULE_DISTRIBUTIONS[3];
}

export interface WeekDaySlot<T = any> {
  dayShort: string;
  dayFull: string;
  isWorkout: boolean;
  workoutDayIndex?: number;
  workoutDayName?: string;
  day?: T;
}

export interface DetailedScheduleItem<T = any> {
  type: 'workout' | 'rest';
  weekdayFull: string;
  weekdayShort: string;
  workoutDayIndex?: number;
  cleanTitle?: string;
  day?: T;
}

/**
 * Checks whether a day is an active training day (has exercises and is not a rest/off placeholder).
 */
export function isTrainingDay(day: any): boolean {
  if (!day) return false;
  const name = String(day.day_name || day.name || '').trim().toLowerCase();
  if (
    name === 'rest' ||
    name === 'rest day' ||
    name === 'off' ||
    name === 'recovery' ||
    name === 'active recovery'
  ) {
    return false;
  }
  if (Array.isArray(day.exercises) && day.exercises.length === 0) {
    return false;
  }
  return true;
}

/**
 * Builds the 7-day strip (Mon through Sun) with workout vs rest day slots
 */
export function buildWeeklySlots<T>(
  days: T[],
  getDayName: (d: T) => string,
  preferredDays?: string[]
): WeekDaySlot<T>[] {
  const activeDays = (days || []).filter(isTrainingDay);
  if (activeDays.length === 0) return [];

  const dayNames = activeDays.map(getDayName);
  const assigned = assignWeekdaysToDays(dayNames, preferredDays);
  const map = new Map<string, { index: number; day: T }>();

  activeDays.forEach((day, index) => {
    const weekday = assigned[index];
    if (weekday && !map.has(weekday)) {
      map.set(weekday, { index, day });
    }
  });

  return WEEK_DAYS_ORDER.map((wd) => {
    const match = map.get(wd.full);
    if (match) {
      return {
        dayShort: wd.short,
        dayFull: wd.full,
        isWorkout: true,
        workoutDayIndex: match.index,
        workoutDayName: cleanDayName(getDayName(match.day)) || `Day ${match.index + 1}`,
        day: match.day,
      };
    }
    return {
      dayShort: wd.short,
      dayFull: wd.full,
      isWorkout: false,
    };
  });
}

/**
 * Builds the full 7-day chronological workout & rest schedule
 */
export function buildDetailedSchedule<T>(
  days: T[],
  getDayName: (d: T) => string,
  preferredDays?: string[]
): DetailedScheduleItem<T>[] {
  const activeDays = (days || []).filter(isTrainingDay);
  if (activeDays.length === 0) return [];

  const slots = buildWeeklySlots(activeDays, getDayName, preferredDays);
  const result: DetailedScheduleItem<T>[] = [];
  const includedIndices = new Set<number>();

  for (const slot of slots) {
    if (slot.isWorkout && slot.workoutDayIndex !== undefined) {
      const day = activeDays[slot.workoutDayIndex];
      if (day) {
        result.push({
          type: 'workout',
          weekdayFull: slot.dayFull,
          weekdayShort: slot.dayShort,
          workoutDayIndex: slot.workoutDayIndex,
          cleanTitle: cleanDayName(getDayName(day)) || `Day ${slot.workoutDayIndex + 1}`,
          day,
        });
        includedIndices.add(slot.workoutDayIndex);
      }
    } else {
      result.push({
        type: 'rest',
        weekdayFull: slot.dayFull,
        weekdayShort: slot.dayShort,
      });
    }
  }

  // Append any extra days that weren't assigned to Mon-Sun (e.g. if > 7 days)
  activeDays.forEach((day, index) => {
    if (!includedIndices.has(index)) {
      result.push({
        type: 'workout',
        weekdayFull: `Day ${index + 1}`,
        weekdayShort: `D${index + 1}`,
        workoutDayIndex: index,
        cleanTitle: cleanDayName(getDayName(day)) || `Day ${index + 1}`,
        day,
      });
    }
  });

  return result;
}
