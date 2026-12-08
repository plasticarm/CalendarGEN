import { LayoutPresetId, MonthLayout } from '../types/calendar';

export type FlexSplitDirection = 'top' | 'bottom' | 'left' | 'right';

export interface FlexSplitState {
  direction: FlexSplitDirection;
  /** Percentage of total sheet space allocated to the artwork pane (12 - 78) */
  photoPct: number;
  /** Percentage of the calendar pane height allocated to the header (6 - 30) */
  headerPct: number;
  photoVisible: boolean;
  headerVisible: boolean;
}

export const PRIMARY_GUTTER_PCT = 2.4;
export const HEADER_GUTTER_PCT = 1.6;
export const MIN_PHOTO_PCT = 12;
export const MAX_PHOTO_PCT = 78;
export const MIN_HEADER_PCT = 6;
export const MAX_HEADER_PCT = 32;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function clampPhotoPct(pct: number): number {
  return round1(Math.max(MIN_PHOTO_PCT, Math.min(MAX_PHOTO_PCT, pct)));
}

export function clampHeaderPct(pct: number): number {
  return round1(Math.max(MIN_HEADER_PCT, Math.min(MAX_HEADER_PCT, pct)));
}

/**
 * Infers a clean FlexSplitState from any existing MonthLayout's block coordinates,
 * preserving full backward compatibility with saved drafts and Firestore projects.
 */
export function inferFlexSplitState(month: MonthLayout): FlexSplitState {
  const { photoBlock, headerBlock, gridBlock } = month;
  const photoVisible = Boolean(photoBlock.visible);
  const headerVisible = Boolean(headerBlock.visible);

  // Determine split direction from relative block centers
  const photoCx = photoBlock.x + photoBlock.w / 2;
  const photoCy = photoBlock.y + photoBlock.h / 2;
  const calCx = gridBlock.x + gridBlock.w / 2;
  const calCy = gridBlock.y + gridBlock.h / 2;

  let direction: FlexSplitDirection = 'top';
  if (!photoVisible) {
    if (month.layoutPreset === 'split-left' || month.layoutPreset === 'sheet-4x3') {
      direction = 'left';
    } else if (month.layoutPreset === 'split-right') {
      direction = 'right';
    } else {
      direction = 'top';
    }
  } else {
    const isHorizontalSplit =
      Math.abs(photoCx - calCx) > Math.abs(photoCy - calCy) && photoBlock.w < 82;
    if (isHorizontalSplit) {
      direction = photoCx <= calCx ? 'left' : 'right';
    } else {
      direction = photoCy <= calCy ? 'top' : 'bottom';
    }
  }

  const rawPhotoPct =
    direction === 'left' || direction === 'right' ? photoBlock.w : photoBlock.h;
  const photoPct = clampPhotoPct(rawPhotoPct || 42);

  // Calendar pane total height (100% for left/right or no-photo, else remaining vertical space)
  const calPaneH =
    !photoVisible || direction === 'left' || direction === 'right'
      ? 100
      : Math.max(20, 100 - photoPct - PRIMARY_GUTTER_PCT);

  const rawHeaderPct = headerVisible ? (headerBlock.h / calPaneH) * 100 : 12;
  const headerPct = clampHeaderPct(rawHeaderPct || 12);

  return {
    direction,
    photoPct,
    headerPct,
    photoVisible,
    headerVisible,
  };
}

/**
 * Computes exact non-overlapping photoBlock, headerBlock, and gridBlock percentages
 * for a given FlexSplitState so calendar and artwork always fit the sheet cleanly.
 */
export function applyFlexSplitToMonth(
  month: MonthLayout,
  next: Partial<FlexSplitState>
): MonthLayout {
  const curr = inferFlexSplitState(month);
  const direction = next.direction ?? curr.direction;
  const photoVisible = next.photoVisible ?? curr.photoVisible;
  const headerVisible = next.headerVisible ?? curr.headerVisible;
  const photoPct = clampPhotoPct(next.photoPct ?? curr.photoPct);
  const headerPct = clampHeaderPct(next.headerPct ?? curr.headerPct);

  let photoRect = { x: 0, y: 0, w: 100, h: photoPct };
  let calRect = { x: 0, y: 0, w: 100, h: 100 };

  if (!photoVisible) {
    calRect = { x: 0, y: 0, w: 100, h: 100 };
    if (direction === 'left' || direction === 'right') {
      photoRect = {
        x: direction === 'left' ? 0 : round1(100 - photoPct),
        y: 0,
        w: photoPct,
        h: 100,
      };
    } else {
      photoRect = {
        x: 0,
        y: direction === 'top' ? 0 : round1(100 - photoPct),
        w: 100,
        h: photoPct,
      };
    }
  } else if (direction === 'top') {
    const calY = round1(photoPct + PRIMARY_GUTTER_PCT);
    photoRect = { x: 0, y: 0, w: 100, h: photoPct };
    calRect = { x: 0, y: calY, w: 100, h: round1(100 - calY) };
  } else if (direction === 'bottom') {
    const calH = round1(100 - photoPct - PRIMARY_GUTTER_PCT);
    calRect = { x: 0, y: 0, w: 100, h: calH };
    photoRect = { x: 0, y: round1(calH + PRIMARY_GUTTER_PCT), w: 100, h: photoPct };
  } else if (direction === 'left') {
    const calX = round1(photoPct + PRIMARY_GUTTER_PCT);
    photoRect = { x: 0, y: 0, w: photoPct, h: 100 };
    calRect = { x: calX, y: 0, w: round1(100 - calX), h: 100 };
  } else {
    // right
    const calW = round1(100 - photoPct - PRIMARY_GUTTER_PCT);
    calRect = { x: 0, y: 0, w: calW, h: 100 };
    photoRect = { x: round1(calW + PRIMARY_GUTTER_PCT), y: 0, w: photoPct, h: 100 };
  }

  let headerRect = {
    x: calRect.x,
    y: calRect.y,
    w: calRect.w,
    h: round1((calRect.h * headerPct) / 100),
  };
  let gridRect = { ...calRect };

  if (headerVisible) {
    const hGap = Math.min(HEADER_GUTTER_PCT, calRect.h * 0.04);
    const headerH = round1(Math.max(4, (calRect.h * headerPct) / 100));
    const gridY = round1(calRect.y + headerH + hGap);
    const gridH = round1(Math.max(12, calRect.y + calRect.h - gridY));
    headerRect = {
      x: calRect.x,
      y: calRect.y,
      w: calRect.w,
      h: headerH,
    };
    gridRect = {
      x: calRect.x,
      y: gridY,
      w: calRect.w,
      h: gridH,
    };
  }

  const presetId: LayoutPresetId =
    month.monthIndex === 12
      ? !photoVisible
        ? 'sheet-banner'
        : direction === 'left' || direction === 'right'
        ? 'sheet-4x3'
        : 'sheet-3x4'
      : !photoVisible
      ? 'minimal-type'
      : direction === 'left'
      ? 'split-left'
      : direction === 'right'
      ? 'split-right'
      : 'editorial-top';

  return {
    ...month,
    layoutPreset: presetId,
    photoBlock: {
      ...month.photoBlock,
      visible: photoVisible,
      x: photoRect.x,
      y: photoRect.y,
      w: photoRect.w,
      h: photoRect.h,
    },
    headerBlock: {
      ...month.headerBlock,
      visible: headerVisible,
      x: headerRect.x,
      y: headerRect.y,
      w: headerRect.w,
      h: headerRect.h,
    },
    gridBlock: {
      ...month.gridBlock,
      x: gridRect.x,
      y: gridRect.y,
      w: gridRect.w,
      h: gridRect.h,
    },
  };
}

/**
 * Automatically selects the best 12-month grid arrangement (6x2, 4x3, 3x4, or 2x6)
 * for Single-Sheet calendars based on the live aspect ratio of the calendar grid pane.
 * Shared identically between CalendarCanvas and pdfExporter for 1:1 print fidelity.
 */
export function computeBestSingleSheetGrid(
  gridWidth: number,
  gridHeight: number
): { cols: number; rows: number } {
  const safeW = Math.max(1, gridWidth);
  const safeH = Math.max(1, gridHeight);
  const containerAspect = safeW / safeH;

  const candidates: Array<{ cols: number; rows: number }> = [
    { cols: 6, rows: 2 },
    { cols: 4, rows: 3 },
    { cols: 3, rows: 4 },
    { cols: 2, rows: 6 },
  ];

  // Ideal aspect ratio for a mini-month card (7 cols x ~8 rows including title & weekdays)
  const targetCardAspect = 1.08;
  let best = candidates[1];
  let bestScore = Infinity;

  for (const cand of candidates) {
    const cardAspect = containerAspect * (cand.rows / cand.cols);
    const score = Math.abs(Math.log(Math.max(0.05, cardAspect) / targetCardAspect));
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}
