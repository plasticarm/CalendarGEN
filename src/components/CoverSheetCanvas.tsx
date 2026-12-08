import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BorderOrnament,
  CalendarProject,
  CoverElement,
  MonthLayout,
  PAGE_BACK_COVER,
  SelectedElement,
  ThemeStyle,
} from '../types/calendar';
import {
  buildMonthGrid,
  getHolidaysForMonth,
  getOrientedPaperDimensions,
  getWeekdayLabels,
  MONTH_NAMES,
  MONTH_SHORT_NAMES,
} from '../utils/calendarMath';
import { buildCssFilterString } from '../utils/imageProcessor';
import { loadGoogleFont } from '../data/presets';
import { RotateCw } from 'lucide-react';

interface CoverSheetCanvasProps {
  project: CalendarProject;
  page: MonthLayout;
  effectiveStyle: ThemeStyle;
  zoom: number;
  showGuides: boolean;
  selected: SelectedElement;
  onSelect: (sel: SelectedElement) => void;
  onUpdatePage: (updater: (prev: MonthLayout) => MonthLayout, commit?: boolean) => void;
}

type CoverDragAction =
  | {
      kind: 'move-el';
      id: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'resize-el';
      id: string;
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'move-thumbs';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'resize-thumbs';
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'move-ornament';
      id: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
    }
  | {
      kind: 'resize-ornament';
      id: string;
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'rotate-ornament';
      id: string;
      centerX: number;
      centerY: number;
    };

export const CoverSheetCanvas: React.FC<CoverSheetCanvasProps> = ({
  project,
  page,
  effectiveStyle,
  zoom,
  showGuides,
  selected,
  onSelect,
  onUpdatePage,
}) => {
  const paperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<CoverDragAction | null>(null);
  const [snapGuide, setSnapGuide] = useState<{ x?: number; y?: number }>({});

  const isBackCover = page.monthIndex === PAGE_BACK_COVER;
  const elements = page.coverElements ?? [];
  const thumbGrid = page.thumbnailGrid;

  // Load any custom fonts used by cover text elements
  useEffect(() => {
    elements.forEach((el) => {
      if (el.kind === 'text' && el.fontFamily) {
        loadGoogleFont(el.fontFamily);
      }
    });
  }, [elements]);

  const { widthMm: trimW, heightMm: trimH } = useMemo(
    () =>
      getOrientedPaperDimensions(
        project.paperSize,
        project.orientation,
        project.customWidthMm,
        project.customHeightMm
      ),
    [project.paperSize, project.orientation, project.customWidthMm, project.customHeightMm]
  );

  const basePxPerMm = useMemo(() => {
    const maxDim = Math.max(trimW, trimH);
    return (650 / maxDim) * zoom;
  }, [trimW, trimH, zoom]);

  const paperPxW = Math.round(trimW * basePxPerMm);
  const paperPxH = Math.round(trimH * basePxPerMm);
  const bleedPx = Math.round(project.bleedMm * basePxPerMm);
  const marginPx = Math.round(project.marginMm * basePxPerMm);
  const slugPadPx = project.showCropMarks ? 28 : 16;

  const showSpiral = project.format !== 'single-sheet' && project.showSpiralHoles;
  // On a center-ring flip calendar, Front Cover has rings on TOP, Back Cover has rings on BOTTOM (when closed back faces out) or TOP
  const spiralTopPadPx = showSpiral && !isBackCover ? Math.round(10 * basePxPerMm) : 0;
  const spiralBottomPadPx = showSpiral && isBackCover ? Math.round(10 * basePxPerMm) : 0;

  const contentLeftPx = marginPx;
  const contentTopPx = marginPx + spiralTopPadPx;
  const contentWidthPx = Math.max(80, paperPxW - marginPx * 2);
  const contentHeightPx = Math.max(80, paperPxH - marginPx * 2 - spiralTopPadPx - spiralBottomPadPx);

  const ptToPx = (pt: number) => Math.max(0.5, pt * 0.352778 * basePxPerMm);
  const outerBorderPx =
    effectiveStyle.outerBorderWidthPt <= 0 ? 0 : Math.max(0.8, ptToPx(effectiveStyle.outerBorderWidthPt));

  const spiralHoleCount = useMemo(() => {
    const spanMm = trimW - 24;
    return Math.max(8, Math.min(28, Math.floor(spanMm / 12.7)));
  }, [trimW]);

  useEffect(() => {
    if (!drag) return;

    const handlePointerMove = (e: PointerEvent) => {
      const contentEl = contentRef.current;
      const paperEl = paperRef.current;
      if (!contentEl || !paperEl) return;
      const cRect = contentEl.getBoundingClientRect();
      const pRect = paperEl.getBoundingClientRect();

      if (drag.kind === 'move-el' || drag.kind === 'move-thumbs') {
        const dxPct = ((e.clientX - drag.startX) / cRect.width) * 100;
        const dyPct = ((e.clientY - drag.startY) / cRect.height) * 100;
        let nx = Math.max(0, Math.min(100 - drag.origW, drag.origX + dxPct));
        let ny = Math.max(0, Math.min(100 - drag.origH, drag.origY + dyPct));

        const guide: { x?: number; y?: number } = {};
        if (Math.abs(nx + drag.origW / 2 - 50) < 1.8) {
          nx = 50 - drag.origW / 2;
          guide.x = 50;
        } else if (nx < 1.2) {
          nx = 0;
          guide.x = 0;
        } else if (Math.abs(nx + drag.origW - 100) < 1.2) {
          nx = 100 - drag.origW;
          guide.x = 100;
        }

        if (Math.abs(ny + drag.origH / 2 - 50) < 1.8) {
          ny = 50 - drag.origH / 2;
          guide.y = 50;
        } else if (ny < 1.2) {
          ny = 0;
          guide.y = 0;
        } else if (Math.abs(ny + drag.origH - 100) < 1.2) {
          ny = 100 - drag.origH;
          guide.y = 100;
        }
        setSnapGuide(guide);

        const rx = Math.round(nx * 10) / 10;
        const ry = Math.round(ny * 10) / 10;
        if (drag.kind === 'move-el') {
          onUpdatePage(
            (prev) => ({
              ...prev,
              coverElements: (prev.coverElements ?? []).map((el) =>
                el.id === drag.id ? { ...el, x: rx, y: ry } : el
              ),
            }),
            false
          );
        } else {
          onUpdatePage(
            (prev) =>
              prev.thumbnailGrid
                ? { ...prev, thumbnailGrid: { ...prev.thumbnailGrid, x: rx, y: ry } }
                : prev,
            false
          );
        }
      } else if (drag.kind === 'resize-el' || drag.kind === 'resize-thumbs') {
        const dxPct = ((e.clientX - drag.startX) / cRect.width) * 100;
        const dyPct = ((e.clientY - drag.startY) / cRect.height) * 100;
        let nx = drag.origX;
        let ny = drag.origY;
        let nw = drag.origW;
        let nh = drag.origH;

        if (drag.corner.includes('e')) nw = Math.max(8, Math.min(100 - drag.origX, drag.origW + dxPct));
        if (drag.corner.includes('s')) nh = Math.max(4, Math.min(100 - drag.origY, drag.origH + dyPct));
        if (drag.corner.includes('w')) {
          const clampedDx = Math.max(-drag.origX, Math.min(drag.origW - 8, dxPct));
          nx = drag.origX + clampedDx;
          nw = drag.origW - clampedDx;
        }
        if (drag.corner.includes('n')) {
          const clampedDy = Math.max(-drag.origY, Math.min(drag.origH - 4, dyPct));
          ny = drag.origY + clampedDy;
          nh = drag.origH - clampedDy;
        }

        const rx = Math.round(nx * 10) / 10;
        const ry = Math.round(ny * 10) / 10;
        const rw = Math.round(nw * 10) / 10;
        const rh = Math.round(nh * 10) / 10;
        if (drag.kind === 'resize-el') {
          onUpdatePage(
            (prev) => ({
              ...prev,
              coverElements: (prev.coverElements ?? []).map((el) =>
                el.id === drag.id ? { ...el, x: rx, y: ry, w: rw, h: rh } : el
              ),
            }),
            false
          );
        } else {
          onUpdatePage(
            (prev) =>
              prev.thumbnailGrid
                ? { ...prev, thumbnailGrid: { ...prev.thumbnailGrid, x: rx, y: ry, w: rw, h: rh } }
                : prev,
            false
          );
        }
      } else if (drag.kind === 'move-ornament') {
        const dxPct = ((e.clientX - drag.startX) / pRect.width) * 100;
        const dyPct = ((e.clientY - drag.startY) / pRect.height) * 100;
        const nx = Math.max(0, Math.min(100, drag.origX + dxPct));
        const ny = Math.max(0, Math.min(100, drag.origY + dyPct));
        onUpdatePage(
          (prev) => ({
            ...prev,
            ornaments: prev.ornaments.map((o) =>
              o.id === drag.id
                ? { ...o, x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10 }
                : o
            ),
          }),
          false
        );
      } else if (drag.kind === 'resize-ornament') {
        const dxPct = ((e.clientX - drag.startX) / pRect.width) * 100;
        const dyPct = ((e.clientY - drag.startY) / pRect.height) * 100;
        const signX = drag.corner.includes('w') ? -1 : 1;
        const signY = drag.corner.includes('n') ? -1 : 1;
        const delta = Math.abs(dxPct) > Math.abs(dyPct) ? dxPct * signX : dyPct * signY;
        const ratio = drag.origH / Math.max(1, drag.origW);
        const nw = Math.max(4, Math.min(80, drag.origW + delta * 1.4));
        const nh = Math.max(4, Math.min(80, nw * ratio));
        onUpdatePage(
          (prev) => ({
            ...prev,
            ornaments: prev.ornaments.map((o) =>
              o.id === drag.id
                ? { ...o, width: Math.round(nw * 10) / 10, height: Math.round(nh * 10) / 10 }
                : o
            ),
          }),
          false
        );
      } else if (drag.kind === 'rotate-ornament') {
        const angleRad = Math.atan2(e.clientY - drag.centerY, e.clientX - drag.centerX);
        let deg = Math.round((angleRad * 180) / Math.PI + 90);
        if (deg > 180) deg -= 360;
        if (deg < -180) deg += 360;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        onUpdatePage(
          (prev) => ({
            ...prev,
            ornaments: prev.ornaments.map((o) => (o.id === drag.id ? { ...o, rotation: deg } : o)),
          }),
          false
        );
      }
    };

    const handlePointerUp = () => {
      setDrag(null);
      setSnapGuide({});
      onUpdatePage((prev) => ({ ...prev }), true);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [drag, onUpdatePage]);

  const renderResizeHandles = (
    onStartResize: (corner: 'nw' | 'ne' | 'sw' | 'se', e: React.PointerEvent) => void
  ) => (
    <>
      {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
        const pos =
          corner === 'nw'
            ? '-top-1.5 -left-1.5 cursor-nwse-resize'
            : corner === 'ne'
            ? '-top-1.5 -right-1.5 cursor-nesw-resize'
            : corner === 'sw'
            ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
            : '-bottom-1.5 -right-1.5 cursor-nwse-resize';
        return (
          <div
            key={corner}
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartResize(corner, e);
            }}
            className={`absolute ${pos} w-3 h-3 bg-white border-2 border-ui-accent rounded-xs z-30 shadow-xs`}
          />
        );
      })}
    </>
  );

  return (
    <div
      onPointerDown={() => onSelect({ type: 'none' })}
      className="flex-1 h-full overflow-auto studio-desk-surface studio-scroll flex flex-col items-center justify-center p-10 select-none relative"
    >
      <div className="mb-2 text-[11px] font-studio-mono text-ui-desk-text">
        {isBackCover
          ? 'Back Cover · Sheet 13 Reverse (Outer Back)'
          : 'Front Cover · Sheet 1 Front (Outer Front)'}
      </div>

      <div
        className="relative shrink-0"
        style={{
          width: paperPxW + (bleedPx + slugPadPx) * 2,
          height: paperPxH + (bleedPx + slugPadPx) * 2,
        }}
      >
        {/* Crop Marks */}
        {project.showCropMarks && (
          <svg
            className="absolute inset-0 pointer-events-none z-20"
            width={paperPxW + (bleedPx + slugPadPx) * 2}
            height={paperPxH + (bleedPx + slugPadPx) * 2}
          >
            {(() => {
              const tx = bleedPx + slugPadPx;
              const ty = bleedPx + slugPadPx;
              const off = Math.max(6, bleedPx + 4);
              const len = 14;
              return (
                <g stroke="var(--ui-desk-text)" strokeWidth="0.9">
                  <line x1={tx - off - len} y1={ty} x2={tx - off} y2={ty} />
                  <line x1={tx} y1={ty - off - len} x2={tx} y2={ty - off} />
                  <line x1={tx + paperPxW + off} y1={ty} x2={tx + paperPxW + off + len} y2={ty} />
                  <line x1={tx + paperPxW} y1={ty - off - len} x2={tx + paperPxW} y2={ty - off} />
                  <line x1={tx - off - len} y1={ty + paperPxH} x2={tx - off} y2={ty + paperPxH} />
                  <line x1={tx} y1={ty + paperPxH + off} x2={tx} y2={ty + paperPxH + off + len} />
                  <line x1={tx + paperPxW + off} y1={ty + paperPxH} x2={tx + paperPxW + off + len} y2={ty + paperPxH} />
                  <line x1={tx + paperPxW} y1={ty + paperPxH + off} x2={tx + paperPxW} y2={ty + paperPxH + off + len} />
                </g>
              );
            })()}
          </svg>
        )}

        {/* Paper Sheet */}
        <div
          ref={paperRef}
          className="absolute shadow-[0_14px_42px_rgba(20,18,14,0.16),0_2px_8px_rgba(20,18,14,0.08)] overflow-hidden"
          style={{
            left: bleedPx + slugPadPx,
            top: bleedPx + slugPadPx,
            width: paperPxW,
            height: paperPxH,
            backgroundColor: effectiveStyle.backgroundColor,
          }}
        >
          {/* Decorative Outer Border */}
          {outerBorderPx > 0 && (
            <div
              className="absolute pointer-events-none z-10"
              style={{
                left: Math.max(6, Math.round(marginPx * 0.55)),
                top: Math.max(6, Math.round(marginPx * 0.55)) + Math.round(spiralTopPadPx * 0.6),
                right: Math.max(6, Math.round(marginPx * 0.55)),
                bottom: Math.max(6, Math.round(marginPx * 0.55)) + Math.round(spiralBottomPadPx * 0.6),
                border: `${outerBorderPx}px solid ${effectiveStyle.outerBorderColor}`,
              }}
            />
          )}

          {/* Printable Content Area */}
          <div
            ref={contentRef}
            className="absolute"
            style={{
              left: contentLeftPx,
              top: contentTopPx,
              width: contentWidthPx,
              height: contentHeightPx,
            }}
          >
            {showGuides && (
              <div className="absolute inset-0 border border-dashed border-ui-accent/30 pointer-events-none z-20" />
            )}
            {snapGuide.x !== undefined && (
              <div
                className="absolute top-0 bottom-0 w-px bg-ui-accent pointer-events-none z-40"
                style={{ left: `${snapGuide.x}%` }}
              />
            )}
            {snapGuide.y !== undefined && (
              <div
                className="absolute left-0 right-0 h-px bg-ui-accent pointer-events-none z-40"
                style={{ top: `${snapGuide.y}%` }}
              />
            )}

            {/* Back Cover 12-Month Thumbnail Grid Block */}
            {isBackCover && thumbGrid && thumbGrid.visible && (
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelect({ type: 'back-thumbs' });
                  setDrag({
                    kind: 'move-thumbs',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: thumbGrid.x,
                    origY: thumbGrid.y,
                    origW: thumbGrid.w,
                    origH: thumbGrid.h,
                  });
                }}
                className={`absolute cursor-move p-1.5 ${
                  selected.type === 'back-thumbs'
                    ? 'ring-2 ring-ui-accent ring-offset-1 z-20'
                    : 'hover:ring-1 hover:ring-ui-accent/45 z-10'
                }`}
                style={{
                  left: `${thumbGrid.x}%`,
                  top: `${thumbGrid.y}%`,
                  width: `${thumbGrid.w}%`,
                  height: `${thumbGrid.h}%`,
                }}
              >
                <div
                  className="w-full h-full grid gap-2"
                  style={{
                    gridTemplateColumns: `repeat(${thumbGrid.columns}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${thumbGrid.columns === 4 ? 3 : 4}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: 12 }, (_, mIdx) => {
                    const m = project.months[mIdx];
                    const miniWeeks = thumbGrid.showMiniDates
                      ? buildMonthGrid(project.year, mIdx, project.weekStart)
                      : [];
                    const miniWeekdays = thumbGrid.showMiniDates
                      ? getWeekdayLabels(project.weekStart, 'narrow')
                      : [];
                    const miniHolidays = thumbGrid.showMiniDates
                      ? new Set(
                          getHolidaysForMonth(project.year, mIdx, project.holidayRegion).map(
                            (h) => h.day
                          )
                        )
                      : new Set<number>();

                    return (
                      <div
                        key={mIdx}
                        className="flex flex-col overflow-hidden border border-black/10 bg-white/40 rounded-[1px]"
                      >
                        <div
                          className="w-full overflow-hidden bg-[#E5E1D8] relative"
                          style={{ height: thumbGrid.showMiniDates ? '48%' : thumbGrid.showMonthNames ? '82%' : '100%' }}
                        >
                          {m?.photoBlock.src ? (
                            <img
                              src={m.photoBlock.src}
                              alt={MONTH_NAMES[mIdx]}
                              referrerPolicy="no-referrer"
                              draggable={false}
                              className="w-full h-full object-cover pointer-events-none"
                              style={{
                                objectPosition: `${m.photoBlock.cropX}% ${m.photoBlock.cropY}%`,
                                filter: buildCssFilterString(m.photoBlock.effects),
                              }}
                            />
                          ) : null}
                        </div>

                        {thumbGrid.showMonthNames && (
                          <div
                            className="px-1 py-0.5 truncate font-semibold leading-none shrink-0"
                            style={{
                              fontFamily: `"${effectiveStyle.headingFont}", Georgia, serif`,
                              fontSize: `${Math.max(6, ptToPx(6.5))}px`,
                              color: effectiveStyle.textColor,
                              textAlign: 'center',
                            }}
                          >
                            {MONTH_SHORT_NAMES[mIdx]}
                          </div>
                        )}

                        {thumbGrid.showMiniDates && (
                          <div className="flex-1 px-1 pb-0.5 flex flex-col justify-center overflow-hidden">
                            <div className="grid grid-cols-7 text-center">
                              {miniWeekdays.map((wd, i) => (
                                <span
                                  key={i}
                                  className="font-semibold leading-none"
                                  style={{
                                    fontFamily: `"${effectiveStyle.bodyFont}", sans-serif`,
                                    fontSize: `${Math.max(4.5, ptToPx(4.5))}px`,
                                    color: effectiveStyle.mutedTextColor,
                                  }}
                                >
                                  {wd}
                                </span>
                              ))}
                            </div>
                            <div className="flex-1 grid grid-rows-6">
                              {miniWeeks.map((week, rIdx) => (
                                <div key={rIdx} className="grid grid-cols-7 items-center text-center">
                                  {week.map((dc, cIdx) => (
                                    <span
                                      key={cIdx}
                                      className="tabular-nums leading-none"
                                      style={{
                                        fontFamily: `"${effectiveStyle.bodyFont}", sans-serif`,
                                        fontSize: `${Math.max(4.5, ptToPx(4.6))}px`,
                                        fontWeight: dc.isCurrentMonth && miniHolidays.has(dc.day) ? 700 : 400,
                                        color: !dc.isCurrentMonth
                                          ? 'transparent'
                                          : miniHolidays.has(dc.day)
                                          ? effectiveStyle.accentColor
                                          : effectiveStyle.textColor,
                                      }}
                                    >
                                      {dc.isCurrentMonth ? dc.day : ''}
                                    </span>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {selected.type === 'back-thumbs' &&
                  renderResizeHandles((corner, e) =>
                    setDrag({
                      kind: 'resize-thumbs',
                      corner,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: thumbGrid.x,
                      origY: thumbGrid.y,
                      origW: thumbGrid.w,
                      origH: thumbGrid.h,
                    })
                  )}
              </div>
            )}

            {/* Free-Form Cover Elements (Text & Images) */}
            {[...elements]
              .sort((a, b) => a.zIndex - b.zIndex)
              .map((el: CoverElement) => {
                const isSelected = selected.type === 'cover-element' && selected.id === el.id;
                const alignItems =
                  el.verticalAlign === 'bottom'
                    ? 'items-end'
                    : el.verticalAlign === 'top'
                    ? 'items-start'
                    : 'items-center';
                const justifyContent =
                  el.textAlign === 'right'
                    ? 'justify-end text-right'
                    : el.textAlign === 'left'
                    ? 'justify-start text-left'
                    : 'justify-center text-center';

                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelect({ type: 'cover-element', id: el.id });
                      setDrag({
                        kind: 'move-el',
                        id: el.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: el.x,
                        origY: el.y,
                        origW: el.w,
                        origH: el.h,
                      });
                    }}
                    className={`absolute cursor-move ${
                      isSelected
                        ? 'ring-2 ring-ui-accent ring-offset-1 z-30'
                        : 'hover:ring-1 hover:ring-ui-accent/45 z-15'
                    }`}
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${el.w}%`,
                      height: `${el.h}%`,
                      backgroundColor: el.backgroundColor || 'transparent',
                    }}
                  >
                    {el.kind === 'text' ? (
                      <div
                        className={`w-full h-full flex ${alignItems} ${justifyContent} px-1.5 overflow-hidden whitespace-pre-wrap break-words`}
                        style={{
                          fontFamily: `"${el.fontFamily || effectiveStyle.headingFont}", Georgia, serif`,
                          fontSize: `${Math.max(7, ptToPx(el.fontSizePt ?? 14))}px`,
                          fontWeight: el.fontWeight ?? 500,
                          color: el.color || effectiveStyle.textColor,
                          letterSpacing: `${el.letterSpacingEm ?? 0}em`,
                          lineHeight: el.lineHeight ?? 1.25,
                        }}
                      >
                        <span className="w-full">{el.text || el.label}</span>
                      </div>
                    ) : (
                      <div
                        className="w-full h-full overflow-hidden bg-[#E5E1D8]"
                        style={{
                          borderRadius: `${(el.borderRadiusMm ?? 0) * basePxPerMm}px`,
                          opacity: el.opacity ?? 1,
                        }}
                      >
                        {el.src ? (
                          <img
                            src={el.src}
                            alt={el.label}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            className={`w-full h-full pointer-events-none ${
                              el.objectFit === 'contain' ? 'object-contain' : 'object-cover'
                            }`}
                          />
                        ) : null}
                      </div>
                    )}

                    {isSelected &&
                      renderResizeHandles((corner, e) =>
                        setDrag({
                          kind: 'resize-el',
                          id: el.id,
                          corner,
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: el.x,
                          origY: el.y,
                          origW: el.w,
                          origH: el.h,
                        })
                      )}
                  </div>
                );
              })}
          </div>

          {/* Transparent PNG / Vector Border Ornaments */}
          {[...page.ornaments]
            .sort((a, b) => a.zIndex - b.zIndex)
            .map((orn: BorderOrnament) => {
              const isSelected = selected.type === 'ornament' && selected.id === orn.id;
              return (
                <div
                  key={orn.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelect({ type: 'ornament', id: orn.id });
                    setDrag({
                      kind: 'move-ornament',
                      id: orn.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: orn.x,
                      origY: orn.y,
                    });
                  }}
                  className={`absolute cursor-move ${
                    isSelected ? 'ring-1.5 ring-ui-accent z-30' : 'hover:ring-1 hover:ring-ui-accent/50 z-20'
                  }`}
                  style={{
                    left: `${orn.x}%`,
                    top: `${orn.y}%`,
                    width: `${orn.width}%`,
                    height: `${orn.height}%`,
                    transform: `translate(-50%, -50%) rotate(${orn.rotation}deg)`,
                  }}
                >
                  <img
                    src={orn.src}
                    alt={orn.name}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none"
                    style={{
                      opacity: orn.opacity,
                      transform: `scale(${orn.flipX ? -1 : 1}, ${orn.flipY ? -1 : 1})`,
                    }}
                  />
                  {isSelected && (
                    <>
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const parent = paperRef.current;
                          if (!parent) return;
                          const pr = parent.getBoundingClientRect();
                          setDrag({
                            kind: 'rotate-ornament',
                            id: orn.id,
                            centerX: pr.left + (orn.x / 100) * pr.width,
                            centerY: pr.top + (orn.y / 100) * pr.height,
                          });
                        }}
                        className="absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab z-30"
                      >
                        <div className="w-5 h-5 rounded-full bg-ui-accent text-ui-accent-fg flex items-center justify-center shadow-xs">
                          <RotateCw className="w-3 h-3" />
                        </div>
                        <div className="w-px h-2 bg-ui-accent" />
                      </div>
                      {renderResizeHandles((corner, e) =>
                        setDrag({
                          kind: 'resize-ornament',
                          id: orn.id,
                          corner,
                          startX: e.clientX,
                          startY: e.clientY,
                          origW: orn.width,
                          origH: orn.height,
                        })
                      )}
                    </>
                  )}
                </div>
              );
            })}

          {/* Spiral Binding Edge on Front / Back Cover */}
          {showSpiral && (
            <svg
              className="absolute inset-0 pointer-events-none z-30"
              width={paperPxW}
              height={paperPxH}
            >
              {Array.from({ length: spiralHoleCount }).map((_, idx) => {
                const pad = Math.round(14 * basePxPerMm);
                const step = (paperPxW - pad * 2) / Math.max(1, spiralHoleCount - 1);
                const cx = pad + idx * step;
                const cy = isBackCover
                  ? paperPxH - Math.round(6.5 * basePxPerMm)
                  : Math.round(6.5 * basePxPerMm);
                const r = Math.max(2.2, Math.round(2 * basePxPerMm));
                return (
                  <g key={idx}>
                    <circle cx={cx} cy={cy} r={r} fill="#44423E" fillOpacity="0.22" stroke="#5A5852" strokeWidth="0.7" />
                    <rect
                      x={cx - r * 0.45}
                      y={isBackCover ? cy - r * 0.3 : 0}
                      width={r * 0.9}
                      height={Math.round(6.5 * basePxPerMm) + r * 0.3}
                      rx={r * 0.4}
                      fill="#2D2E30"
                    />
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
};
