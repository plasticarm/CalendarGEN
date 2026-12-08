import { HolidayItem, HolidayRegion, Orientation, PaperSizeId, WeekStart, WeekdayFormat } from '../types/calendar';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export interface CalendarDayCell {
  date: Date;
  day: number;
  month: number;
  year: number;
  isCurrentMonth: boolean;
  isWeekend: boolean;
  weekNumber: number;
}

export interface PaperDimensions {
  widthMm: number;
  heightMm: number;
  label: string;
}

export const PAPER_SIZES: Record<PaperSizeId, { widthMm: number; heightMm: number; label: string }> = {
  letter: { widthMm: 215.9, heightMm: 279.4, label: 'US Letter (8.5 × 11 in)' },
  a4: { widthMm: 210, heightMm: 297, label: 'ISO A4 (210 × 297 mm)' },
  tabloid: { widthMm: 279.4, heightMm: 431.8, label: 'Tabloid (11 × 17 in)' },
  a3: { widthMm: 297, heightMm: 420, label: 'ISO A3 (297 × 420 mm)' },
  'square-12': { widthMm: 304.8, heightMm: 304.8, label: 'Square Wall (12 × 12 in)' },
  custom: { widthMm: 220, heightMm: 280, label: 'Custom Size' },
};

export function getOrientedPaperDimensions(
  paperSize: PaperSizeId,
  orientation: Orientation,
  customWidthMm: number,
  customHeightMm: number
): PaperDimensions {
  const base =
    paperSize === 'custom'
      ? { widthMm: Math.max(50, Math.min(1000, customWidthMm)), heightMm: Math.max(50, Math.min(1000, customHeightMm)), label: 'Custom' }
      : PAPER_SIZES[paperSize];

  if (paperSize === 'custom') {
    const isCurrentlyWide = base.widthMm > base.heightMm;
    if ((orientation === 'horizontal' && !isCurrentlyWide) || (orientation === 'vertical' && isCurrentlyWide)) {
      return { widthMm: base.heightMm, heightMm: base.widthMm, label: 'Custom' };
    }
    return base;
  }

  const shortSide = Math.min(base.widthMm, base.heightMm);
  const longSide = Math.max(base.widthMm, base.heightMm);
  if (orientation === 'horizontal') {
    return { widthMm: longSide, heightMm: shortSide, label: base.label };
  }
  return { widthMm: shortSide, heightMm: longSide, label: base.label };
}

export function getWeekdayLabels(weekStart: WeekStart, format: WeekdayFormat): string[] {
  const sundayFirst = {
    full: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    short: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    narrow: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  }[format];

  if (weekStart === 'monday') {
    return [...sundayFirst.slice(1), sundayFirst[0]];
  }
  return sundayFirst;
}

export function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

/**
 * Generates a 5-row or 6-row grid (35 or 42 cells) for any year and month.
 */
export function buildMonthGrid(
  year: number,
  monthIndex: number,
  weekStart: WeekStart
): CalendarDayCell[][] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const startDow = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const offset = weekStart === 'monday' ? (startDow === 0 ? 6 : startDow - 1) : startDow;

  const totalCells = offset + daysInMonth > 35 ? 42 : 35;
  const cells: CalendarDayCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - offset;
    const cellDate = new Date(year, monthIndex, 1 + dayOffset);
    const dow = cellDate.getDay();
    cells.push({
      date: cellDate,
      day: cellDate.getDate(),
      month: cellDate.getMonth(),
      year: cellDate.getFullYear(),
      isCurrentMonth: cellDate.getMonth() === monthIndex && cellDate.getFullYear() === year,
      isWeekend: dow === 0 || dow === 6,
      weekNumber: getISOWeekNumber(cellDate),
    });
  }

  const weeks: CalendarDayCell[][] = [];
  for (let r = 0; r < cells.length; r += 7) {
    weeks.push(cells.slice(r, r + 7));
  }
  return weeks;
}

/** Anonymous Gregorian Computus algorithm for Easter Sunday for any year */
function getEasterDate(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1; // 0-indexed
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

/** Nth weekday of month (weekday: 0=Sun..6=Sat, n: 1..5 or -1 for last) */
function getNthWeekday(year: number, month: number, weekday: number, n: number): number {
  if (n > 0) {
    const firstDow = new Date(year, month, 1).getDay();
    const diff = (weekday - firstDow + 7) % 7;
    return 1 + diff + (n - 1) * 7;
  }
  const lastDay = new Date(year, month + 1, 0).getDate();
  const lastDow = new Date(year, month, lastDay).getDay();
  const diff = (lastDow - weekday + 7) % 7;
  return lastDay - diff;
}

/**
 * Computes accurate fixed and floating holidays for any year (1900-2200).
 */
export function getHolidaysForMonth(
  year: number,
  monthIndex: number,
  region: HolidayRegion
): HolidayItem[] {
  if (region === 'NONE') return [];

  const list: HolidayItem[] = [];
  const add = (m: number, day: number, name: string) => {
    if (m === monthIndex) list.push({ day, name });
  };

  const easter = getEasterDate(year);
  const easterDate = new Date(year, easter.month, easter.day);
  const goodFriday = new Date(easterDate.getTime() - 2 * 86400000);
  const easterMonday = new Date(easterDate.getTime() + 86400000);

  // Common universal observances
  add(0, 1, "New Year's Day");
  add(1, 14, "Valentine's Day");
  add(easter.month, easter.day, 'Easter Sunday');
  add(9, 31, 'Halloween');
  add(11, 25, 'Christmas Day');
  add(11, 31, "New Year's Eve");

  if (region === 'US') {
    add(0, getNthWeekday(year, 0, 1, 3), 'MLK Jr. Day');
    add(1, getNthWeekday(year, 1, 1, 3), "Presidents' Day");
    add(2, 17, "St. Patrick's Day");
    add(3, 22, 'Earth Day');
    add(4, getNthWeekday(year, 4, 0, 2), "Mother's Day");
    add(4, getNthWeekday(year, 4, 1, -1), 'Memorial Day');
    add(5, 19, 'Juneteenth');
    add(5, getNthWeekday(year, 5, 0, 3), "Father's Day");
    add(6, 4, 'Independence Day');
    add(8, getNthWeekday(year, 8, 1, 1), 'Labor Day');
    add(9, getNthWeekday(year, 9, 1, 2), 'Indigenous Peoples Day');
    add(10, 11, 'Veterans Day');
    add(10, getNthWeekday(year, 10, 4, 4), 'Thanksgiving');
    add(11, 24, 'Christmas Eve');
  } else if (region === 'UK') {
    add(goodFriday.getMonth(), goodFriday.getDate(), 'Good Friday');
    add(easterMonday.getMonth(), easterMonday.getDate(), 'Easter Monday');
    add(4, getNthWeekday(year, 4, 1, 1), 'Early May Bank Holiday');
    add(4, getNthWeekday(year, 4, 1, -1), 'Spring Bank Holiday');
    add(7, getNthWeekday(year, 7, 1, -1), 'Summer Bank Holiday');
    add(10, 5, 'Guy Fawkes Night');
    add(10, 11, 'Remembrance Day');
    add(11, 26, 'Boxing Day');
  } else if (region === 'CA') {
    add(1, getNthWeekday(year, 1, 1, 3), 'Family Day');
    add(goodFriday.getMonth(), goodFriday.getDate(), 'Good Friday');
    add(4, getNthWeekday(year, 4, 0, 2), "Mother's Day");
    // Victoria Day: Monday preceding May 25
    const may24Dow = new Date(year, 4, 24).getDay();
    const victoriaDay = 24 - ((may24Dow + 6) % 7);
    add(4, victoriaDay, 'Victoria Day');
    add(6, 1, 'Canada Day');
    add(8, getNthWeekday(year, 8, 1, 1), 'Labour Day');
    add(8, 30, 'Truth & Reconciliation');
    add(9, getNthWeekday(year, 9, 1, 2), 'Thanksgiving');
    add(10, 11, 'Remembrance Day');
    add(11, 26, 'Boxing Day');
  } else if (region === 'AU') {
    add(0, 26, 'Australia Day');
    add(goodFriday.getMonth(), goodFriday.getDate(), 'Good Friday');
    add(easterMonday.getMonth(), easterMonday.getDate(), 'Easter Monday');
    add(3, 25, 'ANZAC Day');
    add(5, getNthWeekday(year, 5, 1, 2), "King's Birthday");
    add(11, 26, 'Boxing Day');
  } else if (region === 'INTL') {
    add(2, 8, "Int'l Women's Day");
    add(2, 20, 'March Equinox');
    add(3, 22, 'Earth Day');
    add(4, 1, "Int'l Workers' Day");
    add(5, 21, 'June Solstice');
    add(8, 22, 'September Equinox');
    add(9, 24, 'United Nations Day');
    add(11, 21, 'December Solstice');
  }

  // Deduplicate by day+name and sort by day
  const seen = new Set<string>();
  return list
    .filter((item) => {
      const k = `${item.day}-${item.name}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.day - b.day);
}
