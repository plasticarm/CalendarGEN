import { jsPDF } from 'jspdf';
import {
  BorderOrnament,
  CalendarProject,
  CoverElement,
  DuplexFlipEdge,
  MonthLayout,
  PAGE_BACK_COVER,
  PAGE_FRONT_COVER,
  PAGE_SINGLE_SHEET,
  ThemeStyle,
} from '../types/calendar';
import {
  buildMonthGrid,
  getHolidaysForMonth,
  getOrientedPaperDimensions,
  getWeekdayLabels,
  MONTH_NAMES,
  MONTH_SHORT_NAMES,
} from './calendarMath';
import { loadImageElement, renderProcessedPhotoCanvas } from './imageProcessor';
import { loadGoogleFont } from '../data/presets';
import { computeBestSingleSheetGrid } from './flexLayout';

export interface PdfExportOptions {
  scope: 'current' | 'all';
  activeMonthIndex: number;
  marginMm: number;
  bleedMm: number;
  showCropMarks: boolean;
  includeRegistrationMarks: boolean;
  includeSpiralGuides: boolean;
  includeCovers?: boolean;
  duplexFlipEdge?: DuplexFlipEdge;
  dpi: 150 | 220 | 300;
  onProgress?: (current: number, total: number, label: string) => void;
}

const PT_TO_MM = 0.352778;

type SpiralEdge = 'none' | 'top' | 'bottom' | 'left';

interface PdfRenderJob {
  kind: 'front-cover' | 'back-cover' | 'photo-leaf' | 'dates-leaf' | 'single-leaf' | 'single-sheet';
  monthIndex: number;
  label: string;
  isBackSide: boolean;
  spiralEdge: SpiralEdge;
  showHangHole: boolean;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function getEffectiveStyle(project: CalendarProject, month: MonthLayout): ThemeStyle {
  return month.useGlobalStyle ? project.globalTheme : month.style;
}

function rotateCanvas180(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (!ctx) return src;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate(Math.PI);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return out;
}

/**
 * Draws pure vector corner crop marks and optional registration targets outside the bleed zone.
 */
function drawPrepressMarks(
  doc: jsPDF,
  trimX: number,
  trimY: number,
  trimW: number,
  trimH: number,
  bleedMm: number,
  includeRegistration: boolean
) {
  const offset = Math.max(2.5, bleedMm + 1.5);
  const markLen = 6;
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.25 * PT_TO_MM);

  // Top-left
  doc.line(trimX - offset - markLen, trimY, trimX - offset, trimY);
  doc.line(trimX, trimY - offset - markLen, trimX, trimY - offset);
  // Top-right
  doc.line(trimX + trimW + offset, trimY, trimX + trimW + offset + markLen, trimY);
  doc.line(trimX + trimW, trimY - offset - markLen, trimX + trimW, trimY - offset);
  // Bottom-left
  doc.line(trimX - offset - markLen, trimY + trimH, trimX - offset, trimY + trimH);
  doc.line(trimX, trimY + trimH + offset, trimX, trimY + trimH + offset + markLen);
  // Bottom-right
  doc.line(trimX + trimW + offset, trimY + trimH, trimX + trimW + offset + markLen, trimY + trimH);
  doc.line(trimX + trimW, trimY + trimH + offset, trimX + trimW, trimY + trimH + offset + markLen);

  if (includeRegistration) {
    const drawTarget = (cx: number, cy: number) => {
      const r = 1.8;
      doc.circle(cx, cy, r, 'S');
      doc.line(cx - r - 1.2, cy, cx + r + 1.2, cy);
      doc.line(cx, cy - r - 1.2, cx, cy + r + 1.2);
    };
    const midOffset = offset + 3.2;
    drawTarget(trimX + trimW / 2, trimY - midOffset);
    drawTarget(trimX + trimW / 2, trimY + trimH + midOffset);
    drawTarget(trimX - midOffset, trimY + trimH / 2);
    drawTarget(trimX + trimW + midOffset, trimY + trimH / 2);
  }
}

/**
 * Draws pure vector Wire-O spiral punch hole guides along top, bottom, or left edge.
 */
function drawSpiralPunchGuides(
  doc: jsPDF,
  trimX: number,
  trimY: number,
  trimW: number,
  trimH: number,
  edge: SpiralEdge
) {
  if (edge === 'none') return;
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.35 * PT_TO_MM);
  const punchOffset = 7; // 7mm from edge
  const holeRadius = 2.1;
  const pitch = 12.7; // 2:1 Wire-O pitch (0.5 in)

  if (edge === 'top' || edge === 'bottom') {
    const span = trimW - 28;
    const count = Math.max(6, Math.floor(span / pitch));
    const startX = trimX + (trimW - (count - 1) * pitch) / 2;
    const cy = edge === 'top' ? trimY + punchOffset : trimY + trimH - punchOffset;
    for (let i = 0; i < count; i++) {
      doc.circle(startX + i * pitch, cy, holeRadius, 'S');
    }
  } else {
    const span = trimH - 28;
    const count = Math.max(6, Math.floor(span / pitch));
    const startY = trimY + (trimH - (count - 1) * pitch) / 2;
    for (let i = 0; i < count; i++) {
      doc.circle(trimX + punchOffset, startY + i * pitch, holeRadius, 'S');
    }
  }
}

/**
 * Draws wall calendar hang hole punch guide (top center, or bottom center if rotated 180 deg).
 */
function drawHangHoleGuide(
  doc: jsPDF,
  trimX: number,
  trimY: number,
  trimW: number,
  trimH: number,
  atBottom: boolean
) {
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.35 * PT_TO_MM);
  const cx = trimX + trimW / 2;
  const cy = atBottom ? trimY + trimH - 6.5 : trimY + 6.5;
  doc.circle(cx, cy, 2.5, 'S');
}

/**
 * Draws text with optional letter spacing onto a 2D canvas.
 */
function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacingPx: number,
  align: CanvasTextAlign
) {
  if (!letterSpacingPx || Math.abs(letterSpacingPx) < 0.1) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    return;
  }
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * letterSpacingPx;

  let cursorX = x;
  if (align === 'center') cursorX = x - totalWidth / 2;
  else if (align === 'right' || align === 'end') cursorX = x - totalWidth;

  ctx.textAlign = 'left';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, cursorX, y);
    cursorX += widths[idx] + letterSpacingPx;
  });
}

/**
 * Word-wraps multi-line text for free-form cover text fields.
 */
function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacingPx: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  const measure = (str: string) =>
    ctx.measureText(str).width + Math.max(0, str.length - 1) * Math.max(0, letterSpacingPx);

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && measure(candidate) > maxWidth) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Renders Front Cover or Back Cover content (free-form text fields, images, and Back Cover
 * 12-month live thumbnail grid with optional miniature calendar date grids).
 */
async function renderCoverContentCanvas(
  project: CalendarProject,
  page: MonthLayout,
  style: ThemeStyle,
  contentWmm: number,
  contentHmm: number,
  pxPerMm: number,
  isBackCover: boolean
): Promise<HTMLCanvasElement> {
  loadGoogleFont(style.headingFont);
  loadGoogleFont(style.bodyFont);
  loadGoogleFont(style.notesFont);
  const elements = page.coverElements ?? [];
  elements.forEach((el) => {
    if (el.kind === 'text' && el.fontFamily) {
      loadGoogleFont(el.fontFamily);
    }
  });
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(contentWmm * pxPerMm));
  canvas.height = Math.max(1, Math.round(contentHmm * pxPerMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const px = (mm: number) => mm * pxPerMm;
  const ptToPx = (pt: number) => pt * PT_TO_MM * pxPerMm;

  // 1. Back Cover 12-Month Thumbnail Grid
  if (isBackCover && page.thumbnailGrid?.visible) {
    const tg = page.thumbnailGrid;
    const gx = (tg.x / 100) * contentWmm;
    const gy = (tg.y / 100) * contentHmm;
    const gw = (tg.w / 100) * contentWmm;
    const gh = (tg.h / 100) * contentHmm;

    const cols = tg.columns;
    const rows = cols === 4 ? 3 : 4;
    const padMm = 1.2;
    const gapMm = 2.4;
    const innerX = gx + padMm;
    const innerY = gy + padMm;
    const innerW = Math.max(10, gw - padMm * 2);
    const innerH = Math.max(10, gh - padMm * 2);
    const cardW = (innerW - gapMm * (cols - 1)) / cols;
    const cardH = (innerH - gapMm * (rows - 1)) / rows;
    const miniWeekdays = tg.showMiniDates ? getWeekdayLabels(project.weekStart, 'narrow') : [];

    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const m = project.months[mIdx];
      const col = mIdx % cols;
      const row = Math.floor(mIdx / cols);
      const cxMm = innerX + col * (cardW + gapMm);
      const cyMm = innerY + row * (cardH + gapMm);

      // Card subtle background & hairline border
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(px(cxMm), px(cyMm), px(cardW), px(cardH));
      ctx.strokeStyle = 'rgba(22, 22, 21, 0.14)';
      ctx.lineWidth = Math.max(0.6, px(0.18));
      ctx.strokeRect(px(cxMm), px(cyMm), px(cardW), px(cardH));

      const photoFrac = tg.showMiniDates ? 0.48 : tg.showMonthNames ? 0.82 : 1.0;
      const photoHmm = cardH * photoFrac;

      // Month Photo Thumbnail
      if (m?.photoBlock.src) {
        try {
          const thumbCanvas = await renderProcessedPhotoCanvas(
            m.photoBlock.src,
            Math.max(40, Math.min(700, px(cardW))),
            Math.max(30, Math.min(700, px(photoHmm))),
            m.photoBlock.cropX,
            m.photoBlock.cropY,
            m.photoBlock.zoom,
            m.photoBlock.effects,
            0
          );
          ctx.drawImage(thumbCanvas, px(cxMm), px(cyMm), px(cardW), px(photoHmm));
        } catch {
          ctx.fillStyle = '#E5E1D8';
          ctx.fillRect(px(cxMm), px(cyMm), px(cardW), px(photoHmm));
        }
      } else {
        ctx.fillStyle = '#E5E1D8';
        ctx.fillRect(px(cxMm), px(cyMm), px(cardW), px(photoHmm));
      }

      let cursorYmm = cyMm + photoHmm;

      // Month Short Name
      if (tg.showMonthNames) {
        const nameH = tg.showMiniDates ? cardH * 0.12 : cardH - photoHmm;
        const nameSize = Math.min(px(nameH * 0.72), ptToPx(6.8));
        ctx.font = `600 ${nameSize}px "${style.headingFont}", Georgia, serif`;
        ctx.fillStyle = style.textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(MONTH_SHORT_NAMES[mIdx], px(cxMm + cardW / 2), px(cursorYmm + nameH / 2), px(cardW - 1.5));
        cursorYmm += nameH;
      }

      // Optional Miniature Calendar Dates Grid Below Thumbnail
      if (tg.showMiniDates) {
        const remH = Math.max(2, cyMm + cardH - cursorYmm - 0.6);
        const wdRowH = remH * 0.16;
        const datesTop = cursorYmm + wdRowH;
        const datesRowH = (remH - wdRowH) / 6;
        const cellW = (cardW - 1.6) / 7;
        const startX = cxMm + 0.8;

        // Narrow Weekday Header
        const wdSize = Math.min(px(wdRowH * 0.78), ptToPx(4.6));
        ctx.font = `600 ${wdSize}px "${style.bodyFont}", sans-serif`;
        ctx.fillStyle = style.mutedTextColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        miniWeekdays.forEach((wd, i) => {
          ctx.fillText(wd, px(startX + i * cellW + cellW / 2), px(cursorYmm + wdRowH / 2));
        });

        // 6-Week Mini Days
        const miniWeeks = buildMonthGrid(project.year, mIdx, project.weekStart);
        const miniHolidays = new Set(
          getHolidaysForMonth(project.year, mIdx, project.holidayRegion).map((h) => h.day)
        );
        const daySize = Math.min(px(datesRowH * 0.74), ptToPx(4.8));
        miniWeeks.forEach((week, wIdx) => {
          week.forEach((dc, dIdx) => {
            if (!dc.isCurrentMonth) return;
            const isHol = miniHolidays.has(dc.day);
            ctx.font = `${isHol ? '700' : '400'} ${daySize}px "${style.bodyFont}", sans-serif`;
            ctx.fillStyle = isHol ? style.accentColor : style.textColor;
            ctx.fillText(
              String(dc.day),
              px(startX + dIdx * cellW + cellW / 2),
              px(datesTop + wIdx * datesRowH + datesRowH / 2)
            );
          });
        });
      }

      ctx.restore();
    }
  }

  // 2. Free-Form Cover Elements (Images & Text Fields)
  const sortedElements = [...elements].sort((a, b) => a.zIndex - b.zIndex);
  for (const el of sortedElements) {
    const ex = px((el.x / 100) * contentWmm);
    const ey = px((el.y / 100) * contentHmm);
    const ew = px((el.w / 100) * contentWmm);
    const eh = px((el.h / 100) * contentHmm);

    ctx.save();
    if (el.backgroundColor && el.backgroundColor !== 'transparent') {
      ctx.fillStyle = el.backgroundColor;
      ctx.fillRect(ex, ey, ew, eh);
    }

    if (el.kind === 'image' && el.src) {
      try {
        const img = await loadImageElement(el.src);
        ctx.globalAlpha = el.opacity ?? 1;
        const radius = px(el.borderRadiusMm ?? 0);
        ctx.beginPath();
        if (radius > 0 && typeof ctx.roundRect === 'function') {
          ctx.roundRect(ex, ey, ew, eh, radius);
        } else {
          ctx.rect(ex, ey, ew, eh);
        }
        ctx.clip();

        const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
        const cr = ew / Math.max(1, eh);
        let dw = ew;
        let dh = eh;
        if (el.objectFit === 'contain') {
          if (ir > cr) {
            dw = ew;
            dh = dw / ir;
          } else {
            dh = eh;
            dw = dh * ir;
          }
        } else {
          if (ir > cr) {
            dh = eh;
            dw = dh * ir;
          } else {
            dw = ew;
            dh = dw / ir;
          }
        }
        ctx.drawImage(img, ex + (ew - dw) / 2, ey + (eh - dh) / 2, dw, dh);
      } catch {
        // Skip broken cover image gracefully
      }
    } else if (el.kind === 'text') {
      const text = el.text ?? '';
      if (text.trim()) {
        const fontSizePx = Math.max(6, ptToPx(el.fontSizePt ?? 14));
        const fontWeight = el.fontWeight ?? 500;
        const fontFamily = el.fontFamily || style.headingFont;
        const letterSpacingPx = (el.letterSpacingEm ?? 0) * fontSizePx;
        const lineHeightPx = fontSizePx * (el.lineHeight ?? 1.25);
        const padX = px(1.5);
        const align: CanvasTextAlign =
          el.textAlign === 'right' ? 'right' : el.textAlign === 'left' ? 'left' : 'center';

        ctx.beginPath();
        ctx.rect(ex, ey, ew, eh);
        ctx.clip();

        ctx.font = `${fontWeight} ${fontSizePx}px "${fontFamily}", Georgia, serif`;
        ctx.fillStyle = el.color || style.textColor;
        ctx.textBaseline = 'middle';

        const lines = wrapTextLines(ctx, text, Math.max(10, ew - padX * 2), letterSpacingPx);
        const totalTextH = lines.length * lineHeightPx;

        let startY = ey + (eh - totalTextH) / 2 + lineHeightPx / 2;
        if (el.verticalAlign === 'top') {
          startY = ey + lineHeightPx / 2 + px(0.5);
        } else if (el.verticalAlign === 'bottom') {
          startY = ey + eh - totalTextH + lineHeightPx / 2 - px(0.5);
        }

        const anchorX =
          align === 'left' ? ex + padX : align === 'right' ? ex + ew - padX : ex + ew / 2;

        lines.forEach((line, i) => {
          drawTrackedText(ctx, line, anchorX, startY + i * lineHeightPx, letterSpacingPx, align);
        });
      }
    }
    ctx.restore();
  }

  return canvas;
}

/**
 * Renders photo caption onto a transparent canvas for flip-wall photo-only leaves.
 */
async function renderPhotoCaptionCanvas(
  month: MonthLayout,
  style: ThemeStyle,
  contentWmm: number,
  contentHmm: number,
  pxPerMm: number
): Promise<HTMLCanvasElement | null> {
  if (!month.photoBlock.visible || !month.photoBlock.caption) return null;
  loadGoogleFont(style.notesFont);
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(contentWmm * pxPerMm));
  canvas.height = Math.max(1, Math.round(contentHmm * pxPerMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const px = (mm: number) => mm * pxPerMm;
  const ptToPx = (pt: number) => pt * PT_TO_MM * pxPerMm;
  const pxX = px((month.photoBlock.x / 100) * contentWmm);
  const pxY = px((month.photoBlock.y / 100) * contentHmm);
  const pxW = px((month.photoBlock.w / 100) * contentWmm);
  const pxH = px((month.photoBlock.h / 100) * contentHmm);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `400 ${ptToPx(7.5)}px "${style.notesFont}", sans-serif`;
  ctx.fillStyle = style.mutedTextColor;
  ctx.fillText(month.photoBlock.caption, pxX + pxW, pxY + pxH + px(1.2), pxW);
  return canvas;
}

/**
 * Renders high-DPI typography, date cell photos/events, and holidays onto a transparent canvas
 * so any Google Font renders with 100% typographic fidelity over the vector PDF lines.
 */
async function renderTypographyOverlayCanvas(
  project: CalendarProject,
  month: MonthLayout,
  style: ThemeStyle,
  contentWmm: number,
  contentHmm: number,
  pxPerMm: number,
  isSingleSheet: boolean,
  includePhotoCaption: boolean
): Promise<HTMLCanvasElement> {
  loadGoogleFont(style.headingFont);
  loadGoogleFont(style.bodyFont);
  loadGoogleFont(style.notesFont);
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(contentWmm * pxPerMm));
  canvas.height = Math.max(1, Math.round(contentHmm * pxPerMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const px = (mm: number) => mm * pxPerMm;
  const ptToPx = (pt: number) => pt * PT_TO_MM * pxPerMm;

  // 1. Header block typography
  if (month.headerBlock.visible) {
    const hx = px((month.headerBlock.x / 100) * contentWmm);
    const hy = px((month.headerBlock.y / 100) * contentHmm);
    const hw = px((month.headerBlock.w / 100) * contentWmm);
    const hh = px((month.headerBlock.h / 100) * contentHmm);

    const align = style.headerAlign;
    const anchorX = align === 'center' ? hx + hw / 2 : align === 'right' ? hx + hw : hx;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    const titleText = isSingleSheet ? `${project.title}` : MONTH_NAMES[month.monthIndex];

    const titleSize = Math.min(hh * 0.56, ptToPx(28 * style.headingScale));
    ctx.font = `600 ${titleSize}px "${style.headingFont}", Georgia, serif`;
    ctx.fillStyle = style.textColor;

    const mainTitle =
      !isSingleSheet && month.headerBlock.showYear
        ? `${titleText}  ${project.year}`
        : isSingleSheet && month.headerBlock.showYear && !titleText.includes(String(project.year))
        ? `${titleText} · ${project.year}`
        : titleText;

    ctx.fillText(mainTitle, anchorX, hy + hh * 0.42, hw);

    if (month.headerBlock.subtitle) {
      const subSize = Math.min(hh * 0.24, ptToPx(10));
      ctx.font = `400 ${subSize}px "${style.notesFont}", sans-serif`;
      ctx.fillStyle = style.mutedTextColor;
      ctx.fillText(month.headerBlock.subtitle, anchorX, hy + hh * 0.78, hw);
    }
  }

  // 2. Photo caption if rendered on the same leaf
  if (includePhotoCaption && month.photoBlock.visible && month.photoBlock.caption) {
    const pxX = px((month.photoBlock.x / 100) * contentWmm);
    const pxY = px((month.photoBlock.y / 100) * contentHmm);
    const pxW = px((month.photoBlock.w / 100) * contentWmm);
    const pxH = px((month.photoBlock.h / 100) * contentHmm);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = `400 ${ptToPx(7.5)}px "${style.notesFont}", sans-serif`;
    ctx.fillStyle = style.mutedTextColor;
    ctx.fillText(month.photoBlock.caption, pxX + pxW, pxY + pxH + px(1.2), pxW);
  }

  // 3. Calendar Grid text & cell entries
  const gxMm = (month.gridBlock.x / 100) * contentWmm;
  const gyMm = (month.gridBlock.y / 100) * contentHmm;
  const gwMm = (month.gridBlock.w / 100) * contentWmm;
  const ghMm = (month.gridBlock.h / 100) * contentHmm;

  if (isSingleSheet) {
    const { cols, rows } = computeBestSingleSheetGrid(gwMm, ghMm);
    const gapMm = Math.min(4, gwMm * 0.015, ghMm * 0.015);
    const cellWmm = (gwMm - gapMm * (cols - 1)) / cols;
    const cellHmm = (ghMm - gapMm * (rows - 1)) / rows;
    const weekdays = getWeekdayLabels(project.weekStart, 'narrow');

    for (let m = 0; m < 12; m++) {
      const c = m % cols;
      const r = Math.floor(m / cols);
      const bx = gxMm + c * (cellWmm + gapMm);
      const by = gyMm + r * (cellHmm + gapMm);

      // Mini month title
      ctx.textAlign = style.headerAlign;
      ctx.textBaseline = 'top';
      const titleX =
        style.headerAlign === 'center'
          ? px(bx + cellWmm / 2)
          : style.headerAlign === 'right'
          ? px(bx + cellWmm)
          : px(bx);
      const mTitleSize = Math.min(
        px(cellHmm * 0.14),
        px(cellWmm * 0.12),
        ptToPx(10.5 * style.headingScale)
      );
      ctx.font = `600 ${mTitleSize}px "${style.headingFont}", Georgia, serif`;
      ctx.fillStyle = style.accentColor;
      ctx.fillText(MONTH_NAMES[m], titleX, px(by + 0.5), px(cellWmm));

      // Weekday header row
      const headerTop = by + cellHmm * 0.18;
      const colW = cellWmm / 7;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const wdSize = Math.min(px(cellHmm * 0.085), px(colW * 0.54), ptToPx(6.8));
      ctx.font = `600 ${wdSize}px "${style.bodyFont}", sans-serif`;
      ctx.fillStyle = style.mutedTextColor;
      weekdays.forEach((wd, idx) => {
        ctx.fillText(wd, px(bx + idx * colW + colW / 2), px(headerTop + cellHmm * 0.05));
      });

      // Days
      const weeks = buildMonthGrid(project.year, m, project.weekStart);
      const bodyTop = by + cellHmm * 0.28;
      const rowH = (cellHmm - cellHmm * 0.3) / 6;
      const holidays = month.gridBlock.showHolidays
        ? getHolidaysForMonth(project.year, m, project.holidayRegion)
        : [];
      const holidayDays = new Set(holidays.map((h) => h.day));
      const daySize = Math.min(px(rowH * 0.62), px(colW * 0.58), ptToPx(7.5));

      weeks.forEach((week, wIdx) => {
        week.forEach((dayCell, dIdx) => {
          if (!dayCell.isCurrentMonth) return;
          const cx = px(bx + dIdx * colW + colW / 2);
          const cy = px(bodyTop + wIdx * rowH + rowH / 2);
          const isHol = holidayDays.has(dayCell.day);
          ctx.font = `${isHol ? '700' : '500'} ${daySize}px "${style.bodyFont}", sans-serif`;
          ctx.fillStyle = isHol
            ? style.accentColor
            : dayCell.isWeekend
            ? style.mutedTextColor
            : style.textColor;
          ctx.fillText(String(dayCell.day), cx, cy);
        });
      });
    }
  } else {
    // Monthly Calendar Grid
    const weeks = buildMonthGrid(project.year, month.monthIndex, project.weekStart);
    const weekdays = getWeekdayLabels(project.weekStart, month.gridBlock.weekdayFormat);
    const weekNumColW = month.gridBlock.showWeekNumbers ? Math.min(10, gwMm * 0.06) : 0;
    const headerRowH = Math.min(10, ghMm * 0.11);
    const colW = (gwMm - weekNumColW) / 7;
    const rowH = (ghMm - headerRowH) / weeks.length;

    const holidays = month.gridBlock.showHolidays
      ? getHolidaysForMonth(project.year, month.monthIndex, project.holidayRegion)
      : [];
    const customHols = month.customHolidays || [];

    // Weekday headings
    ctx.textAlign = style.dateAlignH;
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.min(px(headerRowH * 0.48), ptToPx(8.5))}px "${style.bodyFont}", sans-serif`;
    ctx.fillStyle = style.mutedTextColor;

    weekdays.forEach((wd, i) => {
      const cellX = gxMm + weekNumColW + i * colW;
      const pad = 1.8;
      const tx =
        style.dateAlignH === 'center'
          ? cellX + colW / 2
          : style.dateAlignH === 'right'
          ? cellX + colW - pad
          : cellX + pad;
      ctx.fillText(wd, px(tx), px(gyMm + headerRowH / 2));
    });

    // Cell contents
    for (let r = 0; r < weeks.length; r++) {
      const week = weeks[r];
      const cellY = gyMm + headerRowH + r * rowH;

      if (month.gridBlock.showWeekNumbers) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `500 ${ptToPx(7)}px "${style.notesFont}", sans-serif`;
        ctx.fillStyle = style.mutedTextColor;
        ctx.fillText(`W${week[0].weekNumber}`, px(gxMm + weekNumColW / 2), px(cellY + rowH / 2));
      }

      for (let c = 0; c < 7; c++) {
        const dayCell = week[c];
        if (!dayCell.isCurrentMonth && !month.gridBlock.showAdjacentDays) continue;
        const cellX = gxMm + weekNumColW + c * colW;
        const entry = dayCell.isCurrentMonth ? month.cellEntries[String(dayCell.day)] : undefined;

        // Cell custom image if present
        if (entry?.imageSrc) {
          try {
            const cellImg = await loadImageElement(entry.imageSrc);
            ctx.save();
            ctx.globalAlpha = entry.imageOpacity ?? 0.9;
            if (entry.imageFit === 'cover') {
              ctx.beginPath();
              ctx.rect(px(cellX + 0.4), px(cellY + 0.4), px(colW - 0.8), px(rowH - 0.8));
              ctx.clip();
              const ir = cellImg.naturalWidth / cellImg.naturalHeight;
              const cr = colW / rowH;
              let dw = px(colW);
              let dh = px(rowH);
              if (ir > cr) {
                dh = px(rowH);
                dw = dh * ir;
              } else {
                dw = px(colW);
                dh = dw / ir;
              }
              ctx.drawImage(
                cellImg,
                px(cellX) + (px(colW) - dw) / 2,
                px(cellY) + (px(rowH) - dh) / 2,
                dw,
                dh
              );
            } else {
              const badgeSize = Math.min(px(colW), px(rowH)) * 0.56 * (entry.imageScale ?? 0.85);
              const bx = px(cellX + colW / 2) - badgeSize / 2;
              const by = px(cellY + rowH * 0.6) - badgeSize / 2;
              ctx.drawImage(cellImg, bx, by, badgeSize, badgeSize);
            }
            ctx.restore();
          } catch {
            // Skip broken cell image gracefully
          }
        }

        // Gather stacked custom events + holiday lines
        const stackedLines: { text: string; color: string }[] = [];
        if (dayCell.isCurrentMonth) {
          if (entry?.label) {
            stackedLines.push({
              text: entry.label,
              color: entry.accentColor || style.accentColor,
            });
          }
          if (entry?.events && entry.events.length > 0) {
            entry.events.forEach((ev) => {
              if (ev.title.trim()) {
                stackedLines.push({
                  text: ev.title,
                  color: ev.color || entry.accentColor || style.accentColor,
                });
              }
            });
          }
          customHols
            .filter((h) => h.day === dayCell.day)
            .forEach((ch) => stackedLines.push({ text: ch.name, color: style.accentColor }));
          holidays
            .filter((h) => h.day === dayCell.day)
            .forEach((ah) => stackedLines.push({ text: ah.name, color: style.accentColor }));
        }

        // Date number with 9-point alignment
        const padX = 2.0;
        const padY = 1.8;
        const numSize = Math.min(px(rowH * 0.42), ptToPx(style.dateFontSizePt));
        ctx.font = `${dayCell.isCurrentMonth ? '600' : '400'} ${numSize}px "${style.bodyFont}", sans-serif`;

        ctx.fillStyle = !dayCell.isCurrentMonth
          ? style.gridLineColor
          : entry?.accentColor || (stackedLines.length > 0 ? style.accentColor : style.textColor);

        ctx.textAlign = style.dateAlignH;
        ctx.textBaseline =
          style.dateAlignV === 'top' ? 'top' : style.dateAlignV === 'bottom' ? 'bottom' : 'middle';

        const nx =
          style.dateAlignH === 'center'
            ? cellX + colW / 2
            : style.dateAlignH === 'right'
            ? cellX + colW - padX
            : cellX + padX;
        const ny =
          style.dateAlignV === 'top'
            ? cellY + padY
            : style.dateAlignV === 'bottom'
            ? cellY + rowH - padY
            : cellY + rowH / 2;

        ctx.fillText(String(dayCell.day), px(nx), px(ny));

        // Render up to 3 stacked custom events & holidays per date cell
        if (dayCell.isCurrentMonth && stackedLines.length > 0) {
          const visibleLines = stackedLines.slice(0, 3);
          const noteSize = Math.min(px(rowH * 0.16), ptToPx(6.5));
          const lineStep = noteSize * 1.18;
          ctx.font = `500 ${noteSize}px "${style.notesFont}", sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';

          const bottomBasePx = px(cellY + rowH - 1.3);
          for (let i = 0; i < visibleLines.length; i++) {
            const line = visibleLines[i];
            const yOffset = (visibleLines.length - 1 - i) * lineStep;
            ctx.fillStyle = line.color;
            ctx.fillText(line.text, px(cellX + 1.5), bottomBasePx - yOffset, px(colW - 3.0));
          }
        }
      }
    }
  }

  return canvas;
}

/**
 * Draws pure vector calendar grid lines & weekend shading directly onto the PDF.
 */
function drawVectorCalendarGrid(
  doc: jsPDF,
  project: CalendarProject,
  month: MonthLayout,
  style: ThemeStyle,
  contentX: number,
  contentY: number,
  contentW: number,
  contentH: number,
  isSingleSheet: boolean
) {
  const gx = contentX + (month.gridBlock.x / 100) * contentW;
  const gy = contentY + (month.gridBlock.y / 100) * contentH;
  const gw = (month.gridBlock.w / 100) * contentW;
  const gh = (month.gridBlock.h / 100) * contentH;

  const lineWmm = Math.max(0.05, style.gridLineWidthPt * PT_TO_MM);
  const [lr, lg, lb] = hexToRgb(style.gridLineColor);
  const [wr, wg, wb] = hexToRgb(style.weekendBgColor);

  if (isSingleSheet) {
    const { cols, rows } = computeBestSingleSheetGrid(gw, gh);
    const gap = Math.min(4, gw * 0.015, gh * 0.015);
    const cellW = (gw - gap * (cols - 1)) / cols;
    const cellH = (gh - gap * (rows - 1)) / rows;

    if (style.gridLineWidthPt > 0 && style.gridStyle !== 'minimal') {
      doc.setDrawColor(lr, lg, lb);
      doc.setLineWidth(lineWmm);
      for (let m = 0; m < 12; m++) {
        const c = m % cols;
        const r = Math.floor(m / cols);
        const bx = gx + c * (cellW + gap);
        const by = gy + r * (cellH + gap);
        if (style.gridStyle === 'boxed-cells' || style.gridStyle === 'full-grid') {
          doc.rect(bx, by, cellW, cellH, 'S');
        }
        doc.line(bx, by + cellH * 0.26, bx + cellW, by + cellH * 0.26);
      }
    }
    return;
  }

  const weeks = buildMonthGrid(project.year, month.monthIndex, project.weekStart);
  const weekNumColW = month.gridBlock.showWeekNumbers ? Math.min(10, gw * 0.06) : 0;
  const headerRowH = Math.min(10, gh * 0.11);
  const colW = (gw - weekNumColW) / 7;
  const rowH = (gh - headerRowH) / weeks.length;

  // Weekend subtle fills
  doc.setFillColor(wr, wg, wb);
  weeks.forEach((week, r) => {
    week.forEach((dayCell, c) => {
      if (dayCell.isWeekend && dayCell.isCurrentMonth) {
        doc.rect(gx + weekNumColW + c * colW, gy + headerRowH + r * rowH, colW, rowH, 'F');
      }
    });
  });

  if (style.gridLineWidthPt <= 0 || style.gridStyle === 'minimal') {
    doc.setDrawColor(lr, lg, lb);
    doc.setLineWidth(Math.max(0.1, lineWmm));
    doc.line(gx, gy + headerRowH, gx + gw, gy + headerRowH);
    return;
  }

  doc.setDrawColor(lr, lg, lb);
  doc.setLineWidth(lineWmm);

  if (style.gridStyle === 'full-grid') {
    doc.rect(gx, gy, gw, gh, 'S');
    doc.line(gx, gy + headerRowH, gx + gw, gy + headerRowH);
    for (let r = 1; r < weeks.length; r++) {
      const y = gy + headerRowH + r * rowH;
      doc.line(gx, y, gx + gw, y);
    }
    if (weekNumColW > 0) {
      doc.line(gx + weekNumColW, gy, gx + weekNumColW, gy + gh);
    }
    for (let c = 1; c < 7; c++) {
      const x = gx + weekNumColW + c * colW;
      doc.line(x, gy + headerRowH, x, gy + gh);
    }
  } else if (style.gridStyle === 'horizontal-lines') {
    doc.line(gx, gy + headerRowH, gx + gw, gy + headerRowH);
    for (let r = 1; r <= weeks.length; r++) {
      const y = gy + headerRowH + r * rowH;
      doc.line(gx, y, gx + gw, y);
    }
  } else if (style.gridStyle === 'boxed-cells') {
    const pad = 0.8;
    for (let r = 0; r < weeks.length; r++) {
      for (let c = 0; c < 7; c++) {
        doc.rect(
          gx + weekNumColW + c * colW + pad,
          gy + headerRowH + r * rowH + pad,
          colW - pad * 2,
          rowH - pad * 2,
          'S'
        );
      }
    }
  }
}

/**
 * Renders transparent PNG / SVG border ornaments onto a full-page transparent canvas
 * so rotation, flip, and alpha opacity composite faithfully into PDF.
 */
async function renderOrnamentsCanvas(
  ornaments: BorderOrnament[],
  trimWmm: number,
  trimHmm: number,
  pxPerMm: number
): Promise<HTMLCanvasElement | null> {
  if (!ornaments || ornaments.length === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(trimWmm * pxPerMm));
  canvas.height = Math.max(1, Math.round(trimHmm * pxPerMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const sorted = [...ornaments].sort((a, b) => a.zIndex - b.zIndex);
  for (const orn of sorted) {
    try {
      const img = await loadImageElement(orn.src);
      const cx = (orn.x / 100) * canvas.width;
      const cy = (orn.y / 100) * canvas.height;
      const ow = (orn.width / 100) * canvas.width;
      const oh = (orn.height / 100) * canvas.height;
      ctx.save();
      ctx.globalAlpha = orn.opacity;
      ctx.translate(cx, cy);
      ctx.rotate((orn.rotation * Math.PI) / 180);
      ctx.scale(orn.flipX ? -1 : 1, orn.flipY ? -1 : 1);
      ctx.drawImage(img, -ow / 2, -oh / 2, ow, oh);
      ctx.restore();
    } catch {
      // Skip invalid ornament gracefully
    }
  }

  return canvas;
}

/**
 * Builds the exact ordered sequence of PDF pages, implementing 2-sided duplex imposition
 * for center-ring flip spiral wall calendars.
 */
function buildPdfRenderQueue(
  project: CalendarProject,
  options: PdfExportOptions
): PdfRenderJob[] {
  const includeCovers = options.includeCovers ?? true;

  if (project.format === 'single-sheet') {
    return [
      {
        kind: 'single-sheet',
        monthIndex: PAGE_SINGLE_SHEET,
        label: `Single-Sheet ${project.year}`,
        isBackSide: false,
        spiralEdge: 'none',
        showHangHole: false,
      },
    ];
  }

  if (project.format === 'spiral-wall') {
    const spiralTop: SpiralEdge = options.includeSpiralGuides ? 'top' : 'none';
    const spiralBottom: SpiralEdge = options.includeSpiralGuides ? 'bottom' : 'none';

    if (options.scope === 'current') {
      if (options.activeMonthIndex === PAGE_FRONT_COVER) {
        return [
          {
            kind: 'front-cover',
            monthIndex: PAGE_FRONT_COVER,
            label: 'Front Cover (Sheet 1 Front)',
            isBackSide: false,
            spiralEdge: spiralTop,
            showHangHole: false,
          },
        ];
      }
      if (options.activeMonthIndex === PAGE_BACK_COVER) {
        return [
          {
            kind: 'back-cover',
            monthIndex: PAGE_BACK_COVER,
            label: 'Back Cover (Sheet 13 Back)',
            isBackSide: true,
            spiralEdge: spiralBottom,
            showHangHole: false,
          },
        ];
      }
      const m = Math.max(0, Math.min(11, options.activeMonthIndex));
      return [
        {
          kind: 'dates-leaf',
          monthIndex: m,
          label: `${MONTH_NAMES[m]} Dates (Front)`,
          isBackSide: false,
          spiralEdge: spiralTop,
          showHangHole: false,
        },
        {
          kind: 'photo-leaf',
          monthIndex: m,
          label: `${MONTH_NAMES[m]} Artwork (Back)`,
          isBackSide: true,
          spiralEdge: spiralBottom,
          showHangHole: true,
        },
      ];
    }

    // Full 2-sided duplex imposition:
    // Sheet 1: Front Cover (front) / Jan Artwork (back)
    // Sheet 2: Jan Dates (front) / Feb Artwork (back)
    // ...
    // Sheet 12: Nov Dates (front) / Dec Artwork (back)
    // Sheet 13: Dec Dates (front) / Back Cover (back)
    const jobs: PdfRenderJob[] = [];
    if (includeCovers) {
      jobs.push({
        kind: 'front-cover',
        monthIndex: PAGE_FRONT_COVER,
        label: 'Sheet 1 Front · Front Cover',
        isBackSide: false,
        spiralEdge: spiralTop,
        showHangHole: false,
      });
      jobs.push({
        kind: 'photo-leaf',
        monthIndex: 0,
        label: 'Sheet 1 Back · January Artwork',
        isBackSide: true,
        spiralEdge: spiralBottom,
        showHangHole: true,
      });

      for (let m = 0; m < 11; m++) {
        jobs.push({
          kind: 'dates-leaf',
          monthIndex: m,
          label: `Sheet ${m + 2} Front · ${MONTH_NAMES[m]} Dates`,
          isBackSide: false,
          spiralEdge: spiralTop,
          showHangHole: false,
        });
        jobs.push({
          kind: 'photo-leaf',
          monthIndex: m + 1,
          label: `Sheet ${m + 2} Back · ${MONTH_NAMES[m + 1]} Artwork`,
          isBackSide: true,
          spiralEdge: spiralBottom,
          showHangHole: true,
        });
      }

      jobs.push({
        kind: 'dates-leaf',
        monthIndex: 11,
        label: 'Sheet 13 Front · December Dates',
        isBackSide: false,
        spiralEdge: spiralTop,
        showHangHole: false,
      });
      jobs.push({
        kind: 'back-cover',
        monthIndex: PAGE_BACK_COVER,
        label: 'Sheet 13 Back · Back Cover',
        isBackSide: true,
        spiralEdge: spiralBottom,
        showHangHole: false,
      });
    } else {
      for (let m = 0; m < 12; m++) {
        jobs.push({
          kind: 'dates-leaf',
          monthIndex: m,
          label: `Sheet ${m + 1} Front · ${MONTH_NAMES[m]} Dates`,
          isBackSide: false,
          spiralEdge: spiralTop,
          showHangHole: false,
        });
        jobs.push({
          kind: 'photo-leaf',
          monthIndex: m,
          label: `Sheet ${m + 1} Back · ${MONTH_NAMES[m]} Artwork`,
          isBackSide: true,
          spiralEdge: spiralBottom,
          showHangHole: true,
        });
      }
    }
    return jobs;
  }

  // Spiral Desk (single-leaf per month, plus optional Front & Back Covers)
  const deskEdge: SpiralEdge = !options.includeSpiralGuides
    ? 'none'
    : project.orientation === 'horizontal'
    ? 'left'
    : 'top';

  if (options.scope === 'current') {
    if (options.activeMonthIndex === PAGE_FRONT_COVER) {
      return [
        {
          kind: 'front-cover',
          monthIndex: PAGE_FRONT_COVER,
          label: 'Front Cover',
          isBackSide: false,
          spiralEdge: options.includeSpiralGuides ? 'top' : 'none',
          showHangHole: false,
        },
      ];
    }
    if (options.activeMonthIndex === PAGE_BACK_COVER) {
      return [
        {
          kind: 'back-cover',
          monthIndex: PAGE_BACK_COVER,
          label: 'Back Cover',
          isBackSide: false,
          spiralEdge: options.includeSpiralGuides ? 'bottom' : 'none',
          showHangHole: false,
        },
      ];
    }
    const m = Math.max(0, Math.min(11, options.activeMonthIndex));
    return [
      {
        kind: 'single-leaf',
        monthIndex: m,
        label: `${MONTH_NAMES[m]} ${project.year}`,
        isBackSide: false,
        spiralEdge: deskEdge,
        showHangHole: false,
      },
    ];
  }

  const jobs: PdfRenderJob[] = [];
  if (includeCovers) {
    jobs.push({
      kind: 'front-cover',
      monthIndex: PAGE_FRONT_COVER,
      label: 'Front Cover',
      isBackSide: false,
      spiralEdge: options.includeSpiralGuides ? 'top' : 'none',
      showHangHole: false,
    });
  }
  for (let m = 0; m < 12; m++) {
    jobs.push({
      kind: 'single-leaf',
      monthIndex: m,
      label: `${MONTH_NAMES[m]} ${project.year}`,
      isBackSide: false,
      spiralEdge: deskEdge,
      showHangHole: false,
    });
  }
  if (includeCovers) {
    jobs.push({
      kind: 'back-cover',
      monthIndex: PAGE_BACK_COVER,
      label: 'Back Cover',
      isBackSide: false,
      spiralEdge: options.includeSpiralGuides ? 'bottom' : 'none',
      showHangHole: false,
    });
  }
  return jobs;
}

export async function exportCalendarToPdf(
  project: CalendarProject,
  options: PdfExportOptions
): Promise<void> {
  const { widthMm: trimW, heightMm: trimH } = getOrientedPaperDimensions(
    project.paperSize,
    project.orientation,
    project.customWidthMm,
    project.customHeightMm
  );

  const bleed = Math.max(0, options.bleedMm);
  const slug = options.showCropMarks ? 10 : 0;
  const sheetW = trimW + (bleed + slug) * 2;
  const sheetH = trimH + (bleed + slug) * 2;
  const trimX = bleed + slug;
  const trimY = bleed + slug;

  const jobs = buildPdfRenderQueue(project, options);
  const duplexFlipEdge: DuplexFlipEdge = options.duplexFlipEdge ?? 'short-edge';

  const doc = new jsPDF({
    orientation: sheetW >= sheetH ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [sheetW, sheetH],
    compress: true,
  });

  const pxPerMm = options.dpi / 25.4;

  // Helper to place a canvas either upright or rotated 180 deg around the trim box center
  const placeCanvasOnTrim = (
    canvas: HTMLCanvasElement,
    format: 'PNG' | 'JPEG',
    xMm: number,
    yMm: number,
    wMm: number,
    hMm: number,
    rotate180: boolean
  ) => {
    const outCanvas = rotate180 ? rotateCanvas180(canvas) : canvas;
    const finalX = rotate180 ? trimX + trimW - (xMm - trimX + wMm) : xMm;
    const finalY = rotate180 ? trimY + trimH - (yMm - trimY + hMm) : yMm;
    const dataUrl =
      format === 'JPEG' ? outCanvas.toDataURL('image/jpeg', 0.92) : outCanvas.toDataURL('image/png');
    doc.addImage(dataUrl, format, finalX, finalY, wMm, hMm, undefined, 'FAST');
  };

  for (let idx = 0; idx < jobs.length; idx++) {
    const job = jobs[idx];
    const month = project.months[job.monthIndex];
    if (!month) continue;

    options.onProgress?.(idx + 1, jobs.length, job.label);

    if (idx > 0) {
      doc.addPage([sheetW, sheetH], sheetW >= sheetH ? 'landscape' : 'portrait');
    }

    const style = getEffectiveStyle(project, month);
    const rotate180 =
      project.format === 'spiral-wall' && duplexFlipEdge === 'long-edge' && job.isBackSide;

    // 1. Background fill covering trim + bleed (symmetric under 180°)
    const [br, bg, bb] = hexToRgb(style.backgroundColor);
    doc.setFillColor(br, bg, bb);
    doc.rect(trimX - bleed, trimY - bleed, trimW + bleed * 2, trimH + bleed * 2, 'F');

    // Compute un-rotated safe content margins
    const margin = Math.max(0, options.marginMm);
    const spiralTopPad = job.spiralEdge === 'top' ? 10 : 0;
    const spiralBottomPad = job.spiralEdge === 'bottom' ? 10 : 0;
    const spiralLeftPad = job.spiralEdge === 'left' ? 10 : 0;
    const hangTopPad = job.showHangHole ? 8 : 0;

    const contentX = trimX + margin + spiralLeftPad;
    const contentY = trimY + margin + spiralTopPad + hangTopPad;
    const contentW = Math.max(20, trimW - margin * 2 - spiralLeftPad);
    const contentH = Math.max(20, trimH - margin * 2 - spiralTopPad - spiralBottomPad - hangTopPad);

    // 2. Outer Decorative Vector Border (mirrored vertically if rotated 180°)
    if (style.outerBorderWidthPt > 0) {
      const [or, og, ob] = hexToRgb(style.outerBorderColor);
      doc.setDrawColor(or, og, ob);
      doc.setLineWidth(style.outerBorderWidthPt * PT_TO_MM);
      const borderInset = Math.max(3, margin * 0.55);
      const topPad = (spiralTopPad + hangTopPad * 0.6) * 0.6;
      const bottomPad = spiralBottomPad * 0.6;
      const leftPad = spiralLeftPad * 0.6;
      const bx = rotate180
        ? trimX + borderInset
        : trimX + borderInset + leftPad;
      const by = rotate180
        ? trimY + borderInset + bottomPad
        : trimY + borderInset + topPad;
      const bw = trimW - borderInset * 2 - leftPad;
      const bh = trimH - borderInset * 2 - topPad - bottomPad;
      doc.rect(bx, by, bw, bh, 'S');
    }

    // 3. Page Content by Job Type
    if (job.kind === 'front-cover' || job.kind === 'back-cover') {
      const coverCanvas = await renderCoverContentCanvas(
        project,
        month,
        style,
        contentW,
        contentH,
        Math.min(pxPerMm, 10),
        job.kind === 'back-cover'
      );
      placeCanvasOnTrim(coverCanvas, 'PNG', contentX, contentY, contentW, contentH, rotate180);
    } else if (job.kind === 'photo-leaf') {
      // Spiral wall top artwork leaf (printed on reverse side of sheet)
      if (month.photoBlock.visible && month.photoBlock.src) {
        const pxX = contentX + (month.photoBlock.x / 100) * contentW;
        const pxY = contentY + (month.photoBlock.y / 100) * contentH;
        const pxW = (month.photoBlock.w / 100) * contentW;
        const pxH = (month.photoBlock.h / 100) * contentH;
        try {
          const photoCanvas = await renderProcessedPhotoCanvas(
            month.photoBlock.src,
            Math.min(2400, pxW * pxPerMm),
            Math.min(2400, pxH * pxPerMm),
            month.photoBlock.cropX,
            month.photoBlock.cropY,
            month.photoBlock.zoom,
            month.photoBlock.effects,
            month.photoBlock.borderRadiusMm * pxPerMm
          );
          placeCanvasOnTrim(photoCanvas, 'JPEG', pxX, pxY, pxW, pxH, rotate180);
        } catch {
          // Graceful fallback if image fails
        }
      }

      const captionCanvas = await renderPhotoCaptionCanvas(
        month,
        style,
        contentW,
        contentH,
        Math.min(pxPerMm, 10)
      );
      if (captionCanvas) {
        placeCanvasOnTrim(captionCanvas, 'PNG', contentX, contentY, contentW, contentH, rotate180);
      }
    } else {
      // 'dates-leaf' (spiral-wall bottom dates side), 'single-leaf' (desk), or 'single-sheet'
      const isSheet = job.kind === 'single-sheet';
      const renderPhotoOnThisLeaf = job.kind !== 'dates-leaf';

      if (renderPhotoOnThisLeaf && month.photoBlock.visible && month.photoBlock.src) {
        const pxX = contentX + (month.photoBlock.x / 100) * contentW;
        const pxY = contentY + (month.photoBlock.y / 100) * contentH;
        const pxW = (month.photoBlock.w / 100) * contentW;
        const pxH = (month.photoBlock.h / 100) * contentH;
        try {
          const photoCanvas = await renderProcessedPhotoCanvas(
            month.photoBlock.src,
            Math.min(2400, pxW * pxPerMm),
            Math.min(2400, pxH * pxPerMm),
            month.photoBlock.cropX,
            month.photoBlock.cropY,
            month.photoBlock.zoom,
            month.photoBlock.effects,
            month.photoBlock.borderRadiusMm * pxPerMm
          );
          doc.addImage(
            photoCanvas.toDataURL('image/jpeg', 0.92),
            'JPEG',
            pxX,
            pxY,
            pxW,
            pxH,
            undefined,
            'FAST'
          );
        } catch {
          // Graceful fallback
        }
      }

      // Pure Vector Calendar Grid & Weekend Shading (always Front side -> infinite DPI vector!)
      drawVectorCalendarGrid(doc, project, month, style, contentX, contentY, contentW, contentH, isSheet);

      // High-DPI Google Font Typography & Stacked Cell Events Overlay
      const typoCanvas = await renderTypographyOverlayCanvas(
        project,
        month,
        style,
        contentW,
        contentH,
        Math.min(pxPerMm, 10),
        isSheet,
        renderPhotoOnThisLeaf
      );
      doc.addImage(
        typoCanvas.toDataURL('image/png'),
        'PNG',
        contentX,
        contentY,
        contentW,
        contentH,
        undefined,
        'FAST'
      );
    }

    // 4. Transparent PNG / Vector Border Ornaments (filtered by side in spiral-wall mode)
    const sideOrnaments = month.ornaments.filter((o) => {
      if (job.kind === 'photo-leaf') return (o.side || 'dates') === 'photo';
      if (job.kind === 'dates-leaf') return (o.side || 'dates') === 'dates';
      return true;
    });
    const ornCanvas = await renderOrnamentsCanvas(
      sideOrnaments,
      trimW,
      trimH,
      Math.min(pxPerMm, 10)
    );
    if (ornCanvas) {
      placeCanvasOnTrim(ornCanvas, 'PNG', trimX, trimY, trimW, trimH, rotate180);
    }

    // 5. Optional Pure Vector Spiral Punch Guides & Wall Hang Hole
    if (options.includeSpiralGuides && job.spiralEdge !== 'none') {
      const effectiveEdge: SpiralEdge = rotate180
        ? job.spiralEdge === 'bottom'
          ? 'top'
          : job.spiralEdge === 'top'
          ? 'bottom'
          : job.spiralEdge
        : job.spiralEdge;
      drawSpiralPunchGuides(doc, trimX, trimY, trimW, trimH, effectiveEdge);
    }

    if (job.showHangHole && options.includeSpiralGuides) {
      drawHangHoleGuide(doc, trimX, trimY, trimW, trimH, rotate180);
    }

    // 6. Pure Vector Corner Crop & Registration Marks
    if (options.showCropMarks) {
      drawPrepressMarks(doc, trimX, trimY, trimW, trimH, bleed, options.includeRegistrationMarks);
    }
  }

  const slugName = project.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const currentPageSlug =
    options.activeMonthIndex === PAGE_FRONT_COVER
      ? 'front-cover'
      : options.activeMonthIndex === PAGE_BACK_COVER
      ? 'back-cover'
      : options.activeMonthIndex === PAGE_SINGLE_SHEET
      ? 'single-sheet'
      : (MONTH_SHORT_NAMES[options.activeMonthIndex] || 'month').toLowerCase();

  const suffix =
    project.format === 'single-sheet'
      ? 'single-sheet'
      : options.scope === 'current'
      ? currentPageSlug
      : project.format === 'spiral-wall'
      ? `duplex-flip-${duplexFlipEdge}`
      : 'full-calendar';

  doc.save(`${slugName || 'foliopress-calendar'}-${project.year}-${suffix}.pdf`);
}
