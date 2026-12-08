import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BorderOrnament,
  CalendarProject,
  MonthLayout,
  PAGE_BACK_COVER,
  PAGE_FRONT_COVER,
  SelectedElement,
  SpiralWallViewMode,
  ThemeStyle,
} from '../types/calendar';
import {
  buildMonthGrid,
  getHolidaysForMonth,
  getOrientedPaperDimensions,
  getWeekdayLabels,
  MONTH_NAMES,
} from '../utils/calendarMath';
import { buildCssFilterString, processUploadedImage } from '../utils/imageProcessor';
import {
  applyFlexSplitToMonth,
  clampHeaderPct,
  clampPhotoPct,
  computeBestSingleSheetGrid,
  FlexSplitDirection,
  HEADER_GUTTER_PCT,
  inferFlexSplitState,
  PRIMARY_GUTTER_PCT,
} from '../utils/flexLayout';
import { CoverSheetCanvas } from './CoverSheetCanvas';
import {
  Crop,
  EyeOff,
  GripHorizontal,
  GripVertical,
  Move,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  RotateCw,
  Upload,
} from 'lucide-react';

interface CalendarCanvasProps {
  project: CalendarProject;
  month: MonthLayout;
  effectiveStyle: ThemeStyle;
  zoom: number;
  showGuides: boolean;
  spiralViewMode: SpiralWallViewMode;
  onChangeSpiralViewMode: (mode: SpiralWallViewMode) => void;
  selected: SelectedElement;
  onSelect: (sel: SelectedElement) => void;
  onUpdateMonth: (updater: (prev: MonthLayout) => MonthLayout, commitHistory?: boolean) => void;
}

type DragAction =
  | {
      kind: 'move-block';
      block: 'photo' | 'header' | 'grid';
      container: 'photo' | 'dates';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'resize-block';
      block: 'photo' | 'header' | 'grid';
      container: 'photo' | 'dates';
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'pan-photo';
      startX: number;
      startY: number;
      origCropX: number;
      origCropY: number;
    }
  | {
      kind: 'move-ornament';
      id: string;
      side: 'photo' | 'dates';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
    }
  | {
      kind: 'resize-ornament';
      id: string;
      side: 'photo' | 'dates';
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
    }
  | {
      kind: 'flex-primary-divider';
      direction: FlexSplitDirection;
    }
  | {
      kind: 'flex-header-divider';
    };

export const CalendarCanvas: React.FC<CalendarCanvasProps> = ({
  project,
  month,
  effectiveStyle,
  zoom,
  showGuides,
  spiralViewMode,
  onChangeSpiralViewMode,
  selected,
  onSelect,
  onUpdateMonth,
}) => {
  const photoPaperRef = useRef<HTMLDivElement>(null);
  const datesPaperRef = useRef<HTMLDivElement>(null);
  const photoContentRef = useRef<HTMLDivElement>(null);
  const datesContentRef = useRef<HTMLDivElement>(null);
  const calPaneRef = useRef<HTMLDivElement>(null);

  const [drag, setDrag] = useState<DragAction | null>(null);
  const [cropPanMode, setCropPanMode] = useState(false);
  const [snapGuide, setSnapGuide] = useState<{ x?: number; y?: number; side?: 'photo' | 'dates' }>({});
  const [photoLoadError, setPhotoLoadError] = useState(false);
  const [isFileDragOver, setIsFileDragOver] = useState(false);

  const isCoverPage = month.monthIndex === PAGE_FRONT_COVER || month.monthIndex === PAGE_BACK_COVER;
  const isSingleSheet = project.format === 'single-sheet';
  const isFlipWall = project.format === 'spiral-wall' && !isSingleSheet && !isCoverPage;
  const isFlexLayout = !isFlipWall && !isCoverPage;

  useEffect(() => {
    setPhotoLoadError(false);
  }, [month.photoBlock.src]);

  useEffect(() => {
    if (selected.type !== 'photo') {
      setCropPanMode(false);
    }
  }, [selected]);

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

  // In full open flip-calendar spread mode, scale slightly so both top & bottom sheets are easy to see together
  const basePxPerMm = useMemo(() => {
    const maxDim = Math.max(trimW, trimH);
    const targetSpan = isFlipWall && spiralViewMode === 'spread' ? 430 : 650;
    return (targetSpan / maxDim) * zoom;
  }, [trimW, trimH, zoom, isFlipWall, spiralViewMode]);

  const paperPxW = Math.round(trimW * basePxPerMm);
  const paperPxH = Math.round(trimH * basePxPerMm);
  const bleedPx = Math.round(project.bleedMm * basePxPerMm);
  const marginPx = Math.round(project.marginMm * basePxPerMm);

  const showSpiral = !isSingleSheet && project.showSpiralHoles;
  const ringPadPx = showSpiral ? Math.round(10 * basePxPerMm) : 0;

  // Content safe-area metrics for single-leaf (desk/sheet) vs flip-wall top photo leaf & bottom dates leaf
  const photoLeafTopPad = isFlipWall ? marginPx + Math.round(8 * basePxPerMm) : marginPx + (showSpiral && project.orientation === 'vertical' ? ringPadPx : 0);
  const photoLeafBottomPad = isFlipWall ? marginPx + ringPadPx : marginPx;
  const datesLeafTopPad = isFlipWall ? marginPx + ringPadPx : marginPx + (showSpiral && project.orientation === 'vertical' ? ringPadPx : 0);
  const datesLeafLeftPad = !isFlipWall && showSpiral && project.orientation === 'horizontal' ? marginPx + ringPadPx : marginPx;

  const photoContentW = Math.max(80, paperPxW - marginPx * 2);
  const photoContentH = Math.max(80, paperPxH - photoLeafTopPad - photoLeafBottomPad);
  const datesContentW = Math.max(80, paperPxW - datesLeafLeftPad - marginPx);
  const datesContentH = Math.max(80, paperPxH - datesLeafTopPad - marginPx);

  const ptToPx = (pt: number) => Math.max(0.5, pt * 0.352778 * basePxPerMm);

  // Pointer drag / resize / rotate handlers
  useEffect(() => {
    if (!drag) return;

    const handlePointerMove = (e: PointerEvent) => {
      const contentEl =
        drag.kind === 'move-block' || drag.kind === 'resize-block'
          ? drag.container === 'photo'
            ? photoContentRef.current
            : datesContentRef.current
          : datesContentRef.current;

      const paperEl =
        drag.kind === 'move-ornament' || drag.kind === 'resize-ornament'
          ? drag.side === 'photo'
            ? photoPaperRef.current
            : datesPaperRef.current
          : datesPaperRef.current;

      if (drag.kind === 'move-block' && contentEl) {
        const cRect = contentEl.getBoundingClientRect();
        const dxPct = ((e.clientX - drag.startX) / cRect.width) * 100;
        const dyPct = ((e.clientY - drag.startY) / cRect.height) * 100;
        let nx = Math.max(0, Math.min(100 - drag.origW, drag.origX + dxPct));
        let ny = Math.max(0, Math.min(100 - drag.origH, drag.origY + dyPct));

        const guide: { x?: number; y?: number; side?: 'photo' | 'dates' } = { side: drag.container };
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
        onUpdateMonth((prev) => {
          if (drag.block === 'photo') return { ...prev, photoBlock: { ...prev.photoBlock, x: rx, y: ry } };
          if (drag.block === 'header') return { ...prev, headerBlock: { ...prev.headerBlock, x: rx, y: ry } };
          return { ...prev, gridBlock: { ...prev.gridBlock, x: rx, y: ry } };
        }, false);
      } else if (drag.kind === 'resize-block' && contentEl) {
        const cRect = contentEl.getBoundingClientRect();
        const dxPct = ((e.clientX - drag.startX) / cRect.width) * 100;
        const dyPct = ((e.clientY - drag.startY) / cRect.height) * 100;
        let nx = drag.origX;
        let ny = drag.origY;
        let nw = drag.origW;
        let nh = drag.origH;

        if (drag.corner.includes('e')) nw = Math.max(12, Math.min(100 - drag.origX, drag.origW + dxPct));
        if (drag.corner.includes('s')) nh = Math.max(6, Math.min(100 - drag.origY, drag.origH + dyPct));
        if (drag.corner.includes('w')) {
          const clampedDx = Math.max(-drag.origX, Math.min(drag.origW - 12, dxPct));
          nx = drag.origX + clampedDx;
          nw = drag.origW - clampedDx;
        }
        if (drag.corner.includes('n')) {
          const clampedDy = Math.max(-drag.origY, Math.min(drag.origH - 6, dyPct));
          ny = drag.origY + clampedDy;
          nh = drag.origH - clampedDy;
        }

        const rx = Math.round(nx * 10) / 10;
        const ry = Math.round(ny * 10) / 10;
        const rw = Math.round(nw * 10) / 10;
        const rh = Math.round(nh * 10) / 10;
        onUpdateMonth((prev) => {
          if (drag.block === 'photo') {
            return { ...prev, photoBlock: { ...prev.photoBlock, x: rx, y: ry, w: rw, h: rh } };
          }
          if (drag.block === 'header') {
            return { ...prev, headerBlock: { ...prev.headerBlock, x: rx, y: ry, w: rw, h: rh } };
          }
          return { ...prev, gridBlock: { ...prev.gridBlock, x: rx, y: ry, w: rw, h: rh } };
        }, false);
      } else if (drag.kind === 'pan-photo') {
        const dx = (e.clientX - drag.startX) / 2.2;
        const dy = (e.clientY - drag.startY) / 2.2;
        const cx = Math.max(0, Math.min(100, Math.round(drag.origCropX - dx)));
        const cy = Math.max(0, Math.min(100, Math.round(drag.origCropY - dy)));
        onUpdateMonth(
          (prev) => ({ ...prev, photoBlock: { ...prev.photoBlock, cropX: cx, cropY: cy } }),
          false
        );
      } else if (drag.kind === 'move-ornament' && paperEl) {
        const pRect = paperEl.getBoundingClientRect();
        const dxPct = ((e.clientX - drag.startX) / pRect.width) * 100;
        const dyPct = ((e.clientY - drag.startY) / pRect.height) * 100;
        let nx = Math.max(0, Math.min(100, drag.origX + dxPct));
        let ny = Math.max(0, Math.min(100, drag.origY + dyPct));

        const guide: { x?: number; y?: number; side?: 'photo' | 'dates' } = { side: drag.side };
        if (Math.abs(nx - 50) < 1.5) {
          nx = 50;
          guide.x = 50;
        }
        if (Math.abs(ny - 50) < 1.5) {
          ny = 50;
          guide.y = 50;
        }
        setSnapGuide(guide);

        onUpdateMonth(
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
      } else if (drag.kind === 'resize-ornament' && paperEl) {
        const pRect = paperEl.getBoundingClientRect();
        const dxPct = ((e.clientX - drag.startX) / pRect.width) * 100;
        const dyPct = ((e.clientY - drag.startY) / pRect.height) * 100;
        const signX = drag.corner.includes('w') ? -1 : 1;
        const signY = drag.corner.includes('n') ? -1 : 1;
        const delta = Math.abs(dxPct) > Math.abs(dyPct) ? dxPct * signX : dyPct * signY;
        const ratio = drag.origH / Math.max(1, drag.origW);
        const nw = Math.max(4, Math.min(80, drag.origW + delta * 1.4));
        const nh = Math.max(4, Math.min(80, nw * ratio));
        onUpdateMonth(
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
        onUpdateMonth(
          (prev) => ({
            ...prev,
            ornaments: prev.ornaments.map((o) => (o.id === drag.id ? { ...o, rotation: deg } : o)),
          }),
          false
        );
      } else if (drag.kind === 'flex-primary-divider') {
        const contentEl = datesContentRef.current;
        if (!contentEl) return;
        const cRect = contentEl.getBoundingClientRect();
        let rawPct = 50;
        if (drag.direction === 'top') {
          rawPct = ((e.clientY - cRect.top) / Math.max(1, cRect.height)) * 100 - PRIMARY_GUTTER_PCT / 2;
        } else if (drag.direction === 'bottom') {
          rawPct = ((cRect.bottom - e.clientY) / Math.max(1, cRect.height)) * 100 - PRIMARY_GUTTER_PCT / 2;
        } else if (drag.direction === 'left') {
          rawPct = ((e.clientX - cRect.left) / Math.max(1, cRect.width)) * 100 - PRIMARY_GUTTER_PCT / 2;
        } else {
          rawPct = ((cRect.right - e.clientX) / Math.max(1, cRect.width)) * 100 - PRIMARY_GUTTER_PCT / 2;
        }

        // Subtle magnetic snaps at classic editorial ratios (hold Shift to bypass)
        if (!e.shiftKey) {
          const snapStops = [25, 33.3, 40, 50, 60, 66.7];
          for (const stop of snapStops) {
            if (Math.abs(rawPct - stop) < 1.4) {
              rawPct = stop;
              break;
            }
          }
        }

        const photoPct = clampPhotoPct(rawPct);
        onUpdateMonth(
          (prev) => applyFlexSplitToMonth(prev, { direction: drag.direction, photoPct, photoVisible: true }),
          false
        );
      } else if (drag.kind === 'flex-header-divider') {
        const calEl = calPaneRef.current;
        if (!calEl) return;
        const r = calEl.getBoundingClientRect();
        const rawPct = ((e.clientY - r.top) / Math.max(1, r.height)) * 100 - HEADER_GUTTER_PCT / 2;
        const headerPct = clampHeaderPct(rawPct);
        onUpdateMonth(
          (prev) => applyFlexSplitToMonth(prev, { headerPct, headerVisible: true }),
          false
        );
      }
    };

    const handlePointerUp = () => {
      setDrag(null);
      setSnapGuide({});
      onUpdateMonth((prev) => ({ ...prev }), true);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [drag, onUpdateMonth]);

  const handlePhotoDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setIsFileDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (!file || !file.type.startsWith('image/')) return;
      try {
        const isPng = file.type === 'image/png';
        const dataUrl = await processUploadedImage(file, {
          maxDim: 1200,
          preserveAlpha: isPng,
          quality: 0.85,
        });
        onUpdateMonth((prev) => ({
          ...prev,
          photoBlock: { ...prev.photoBlock, src: dataUrl, visible: true },
        }));
        onSelect({ type: 'photo' });
      } catch {
        // ignore invalid drop
      }
    },
    [onSelect, onUpdateMonth]
  );

  const weeks = useMemo(
    () =>
      isSingleSheet || isCoverPage
        ? []
        : buildMonthGrid(project.year, month.monthIndex, project.weekStart),
    [isSingleSheet, isCoverPage, project.year, month.monthIndex, project.weekStart]
  );
  const weekdayLabels = useMemo(
    () => getWeekdayLabels(project.weekStart, month.gridBlock.weekdayFormat),
    [project.weekStart, month.gridBlock.weekdayFormat]
  );
  const holidays = useMemo(
    () =>
      isSingleSheet || isCoverPage || !month.gridBlock.showHolidays
        ? []
        : getHolidaysForMonth(project.year, month.monthIndex, project.holidayRegion),
    [
      isSingleSheet,
      isCoverPage,
      month.gridBlock.showHolidays,
      project.year,
      month.monthIndex,
      project.holidayRegion,
    ]
  );

  const spiralHoleCount = useMemo(() => {
    const spanMm = (isFlipWall || project.orientation === 'vertical' ? trimW : trimH) - 24;
    return Math.max(8, Math.min(28, Math.floor(spanMm / 12.7)));
  }, [isFlipWall, project.orientation, trimW, trimH]);

  const flexState = useMemo(() => inferFlexSplitState(month), [month]);

  const liveGridPxW = Math.max(40, (month.gridBlock.w / 100) * datesContentW);
  const liveGridPxH = Math.max(40, (month.gridBlock.h / 100) * datesContentH);

  const singleSheetGrid = useMemo(
    () => computeBestSingleSheetGrid(liveGridPxW, liveGridPxH),
    [liveGridPxW, liveGridPxH]
  );

  // Delegate Front & Back Cover pages cleanly to CoverSheetCanvas (after all hooks)
  if (isCoverPage) {
    return (
      <CoverSheetCanvas
        project={project}
        page={month}
        effectiveStyle={effectiveStyle}
        zoom={zoom}
        showGuides={showGuides}
        selected={selected}
        onSelect={onSelect}
        onUpdatePage={onUpdateMonth}
      />
    );
  }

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

  const dateFlexJustify =
    effectiveStyle.dateAlignH === 'center'
      ? 'justify-center text-center'
      : effectiveStyle.dateAlignH === 'right'
      ? 'justify-end text-right'
      : 'justify-start text-left';

  const dateFlexItems =
    effectiveStyle.dateAlignV === 'middle'
      ? 'items-center'
      : effectiveStyle.dateAlignV === 'bottom'
      ? 'items-end'
      : 'items-start';

  const headerTextAlign =
    effectiveStyle.headerAlign === 'center'
      ? 'text-center items-center'
      : effectiveStyle.headerAlign === 'right'
      ? 'text-right items-end'
      : 'text-left items-start';

  const gridLinePx =
    effectiveStyle.gridLineWidthPt <= 0 ? 0 : Math.max(0.6, ptToPx(effectiveStyle.gridLineWidthPt));
  const outerBorderPx =
    effectiveStyle.outerBorderWidthPt <= 0 ? 0 : Math.max(0.8, ptToPx(effectiveStyle.outerBorderWidthPt));

  const slugPadPx = project.showCropMarks ? 22 : 12;

  const renderPhotoBlock = (container: 'photo' | 'dates', flexMode = false) =>
    month.photoBlock.visible ? (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsFileDragOver(true);
        }}
        onDragLeave={() => setIsFileDragOver(false)}
        onDrop={handlePhotoDrop}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect({ type: 'photo' });
          if (cropPanMode || flexMode) {
            setDrag({
              kind: 'pan-photo',
              startX: e.clientX,
              startY: e.clientY,
              origCropX: month.photoBlock.cropX,
              origCropY: month.photoBlock.cropY,
            });
          } else {
            setDrag({
              kind: 'move-block',
              block: 'photo',
              container,
              startX: e.clientX,
              startY: e.clientY,
              origX: month.photoBlock.x,
              origY: month.photoBlock.y,
              origW: month.photoBlock.w,
              origH: month.photoBlock.h,
            });
          }
        }}
        className={`${flexMode ? 'relative w-full h-full flex flex-col' : 'absolute'} group ${
          cropPanMode || flexMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-move'
        } ${
          selected.type === 'photo'
            ? 'ring-2 ring-ui-accent ring-offset-1 z-20'
            : 'hover:ring-1 hover:ring-ui-accent/45 z-10'
        }`}
        style={
          flexMode
            ? undefined
            : {
                left: `${month.photoBlock.x}%`,
                top: `${month.photoBlock.y}%`,
                width: `${month.photoBlock.w}%`,
                height: `${month.photoBlock.h}%`,
              }
        }
      >
        <div
          className={`${flexMode ? 'flex-1 min-h-0' : 'h-full'} w-full overflow-hidden relative bg-[#E6E2DA]`}
          style={{ borderRadius: `${month.photoBlock.borderRadiusMm * basePxPerMm}px` }}
        >
          {month.photoBlock.src && !photoLoadError ? (
            <img
              src={month.photoBlock.src}
              alt={month.photoBlock.caption || `${MONTH_NAMES[month.monthIndex] ?? 'Calendar'} artwork`}
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setPhotoLoadError(true)}
              className="w-full h-full object-cover pointer-events-none"
              style={{
                objectPosition: `${month.photoBlock.cropX}% ${month.photoBlock.cropY}%`,
                transform: `scale(${month.photoBlock.zoom})`,
                transformOrigin: `${month.photoBlock.cropX}% ${month.photoBlock.cropY}%`,
                filter: buildCssFilterString(month.photoBlock.effects),
              }}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-[#68655E] gap-1.5 bg-gradient-to-br from-[#EAE6DE] to-[#DDD8CE] p-4 text-center">
              <Upload className="w-5 h-5 opacity-70" />
              <span className="text-xs font-medium">Drop or upload month artwork</span>
            </div>
          )}

          {isFileDragOver && (
            <div className="absolute inset-0 bg-ui-accent/75 flex items-center justify-center text-white text-xs font-medium">
              Drop image to replace artwork
            </div>
          )}
        </div>

        {month.photoBlock.caption && (
          <div
            className="w-full text-right truncate pointer-events-none mt-0.5 shrink-0"
            style={{
              fontFamily: `"${effectiveStyle.notesFont}", sans-serif`,
              fontSize: `${Math.max(7, ptToPx(7.5))}px`,
              color: effectiveStyle.mutedTextColor,
            }}
          >
            {month.photoBlock.caption}
          </div>
        )}

        {selected.type === 'photo' && !flexMode && (
          <>
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-2 left-2 flex items-center gap-1 bg-[#161615]/88 text-white rounded px-1.5 py-1 text-[11px] z-30 shadow-sm"
            >
              <button
                type="button"
                onClick={() => setCropPanMode(false)}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors ${
                  !cropPanMode ? 'bg-white text-[#161615] font-medium' : 'text-white/80 hover:text-white'
                }`}
              >
                <Move className="w-3 h-3" />
                <span>Move</span>
              </button>
              <button
                type="button"
                onClick={() => setCropPanMode(true)}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors ${
                  cropPanMode ? 'bg-white text-[#161615] font-medium' : 'text-white/80 hover:text-white'
                }`}
              >
                <Crop className="w-3 h-3" />
                <span>Pan Crop</span>
              </button>
            </div>
            {renderResizeHandles((corner, e) =>
              setDrag({
                kind: 'resize-block',
                block: 'photo',
                container,
                corner,
                startX: e.clientX,
                startY: e.clientY,
                origX: month.photoBlock.x,
                origY: month.photoBlock.y,
                origW: month.photoBlock.w,
                origH: month.photoBlock.h,
              })
            )}
          </>
        )}

        {selected.type === 'photo' && flexMode && (
          <div className="absolute top-2 left-2 bg-[#161615]/80 text-white rounded px-2 py-0.5 text-[10px] pointer-events-none z-30">
            Drag image to pan crop · Drag divider to resize
          </div>
        )}
      </div>
    ) : null;

  const renderHeaderBlock = (flexMode = false) =>
    month.headerBlock.visible ? (
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelect({ type: 'header' });
          if (!flexMode) {
            setDrag({
              kind: 'move-block',
              block: 'header',
              container: 'dates',
              startX: e.clientX,
              startY: e.clientY,
              origX: month.headerBlock.x,
              origY: month.headerBlock.y,
              origW: month.headerBlock.w,
              origH: month.headerBlock.h,
            });
          }
        }}
        className={`${flexMode ? 'relative w-full h-full cursor-pointer' : 'absolute cursor-move'} flex flex-col justify-center overflow-hidden ${headerTextAlign} ${
          selected.type === 'header'
            ? 'ring-2 ring-ui-accent ring-offset-1 z-20'
            : 'hover:ring-1 hover:ring-ui-accent/45 z-10'
        }`}
        style={
          flexMode
            ? undefined
            : {
                left: `${month.headerBlock.x}%`,
                top: `${month.headerBlock.y}%`,
                width: `${month.headerBlock.w}%`,
                height: `${month.headerBlock.h}%`,
              }
        }
      >
        <div
          className="w-full leading-tight truncate font-semibold"
          style={{
            fontFamily: `"${effectiveStyle.headingFont}", Georgia, serif`,
            fontSize: `${Math.max(12, Math.min(datesContentH * (month.headerBlock.h / 100) * 0.56, ptToPx(28 * effectiveStyle.headingScale)))}px`,
            color: effectiveStyle.textColor,
          }}
        >
          {isSingleSheet ? (
            <>
              <span>{project.title}</span>
              {month.headerBlock.showYear && !project.title.includes(String(project.year)) && (
                <span className="ml-2 font-normal" style={{ color: effectiveStyle.accentColor }}>
                  {project.year}
                </span>
              )}
            </>
          ) : (
            <>
              <span>{MONTH_NAMES[month.monthIndex]}</span>
              {month.headerBlock.showYear && (
                <span className="ml-2.5 font-normal tabular-nums" style={{ color: effectiveStyle.accentColor }}>
                  {project.year}
                </span>
              )}
            </>
          )}
        </div>

        {month.headerBlock.subtitle && (
          <div
            className="w-full truncate mt-0.5"
            style={{
              fontFamily: `"${effectiveStyle.notesFont}", sans-serif`,
              fontSize: `${Math.max(8, ptToPx(9.5))}px`,
              color: effectiveStyle.mutedTextColor,
            }}
          >
            {month.headerBlock.subtitle}
          </div>
        )}

        {selected.type === 'header' &&
          !flexMode &&
          renderResizeHandles((corner, e) =>
            setDrag({
              kind: 'resize-block',
              block: 'header',
              container: 'dates',
              corner,
              startX: e.clientX,
              startY: e.clientY,
              origX: month.headerBlock.x,
              origY: month.headerBlock.y,
              origW: month.headerBlock.w,
              origH: month.headerBlock.h,
            })
          )}
      </div>
    ) : null;

  const renderGridBlock = (flexMode = false) => {
    // Auto-fitted typography scale for responsive flex resizing
    const liveMonthRowH = weeks.length > 0 ? (liveGridPxH * 0.88) / weeks.length : 40;
    const liveMonthColW = liveGridPxW / 7;
    const responsiveDatePx = Math.max(
      6.5,
      Math.min(ptToPx(effectiveStyle.dateFontSizePt), liveMonthRowH * 0.44, liveMonthColW * 0.42)
    );
    const responsiveWeekdayPx = Math.max(
      6,
      Math.min(ptToPx(8.5), liveMonthRowH * 0.34, liveMonthColW * 0.28)
    );
    const responsiveNotePx = Math.max(5.5, Math.min(ptToPx(6.5), liveMonthRowH * 0.19));

    const miniCardW = liveGridPxW / singleSheetGrid.cols;
    const miniCardH = liveGridPxH / singleSheetGrid.rows;
    const miniTitlePx = Math.max(
      6.5,
      Math.min(ptToPx(10 * effectiveStyle.headingScale), miniCardH * 0.15, miniCardW * 0.14)
    );
    const miniWdPx = Math.max(4.5, Math.min(ptToPx(6.2), miniCardH * 0.085, miniCardW * 0.095));
    const miniDayPx = Math.max(5, Math.min(ptToPx(7.2), miniCardH * 0.092, miniCardW * 0.1));

    return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect({ type: 'grid' });
        if (!flexMode) {
          setDrag({
            kind: 'move-block',
            block: 'grid',
            container: 'dates',
            startX: e.clientX,
            startY: e.clientY,
            origX: month.gridBlock.x,
            origY: month.gridBlock.y,
            origW: month.gridBlock.w,
            origH: month.gridBlock.h,
          });
        }
      }}
      className={`${flexMode ? 'relative w-full h-full cursor-pointer' : 'absolute cursor-move'} ${
        selected.type === 'grid'
          ? 'ring-2 ring-ui-accent ring-offset-1 z-20'
          : 'hover:ring-1 hover:ring-ui-accent/40 z-10'
      }`}
      style={
        flexMode
          ? undefined
          : {
              left: `${month.gridBlock.x}%`,
              top: `${month.gridBlock.y}%`,
              width: `${month.gridBlock.w}%`,
              height: `${month.gridBlock.h}%`,
            }
      }
    >
      {isSingleSheet ? (
        <div
          className="w-full h-full grid"
          style={{
            gridTemplateColumns: `repeat(${singleSheetGrid.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${singleSheetGrid.rows}, minmax(0, 1fr))`,
            gap: `${Math.max(3, Math.min(10, Math.round(Math.min(miniCardW, miniCardH) * 0.06)))}px`,
          }}
        >
          {MONTH_NAMES.map((mName, mIdx) => {
            const miniWeeks = buildMonthGrid(project.year, mIdx, project.weekStart);
            const miniWeekdays = getWeekdayLabels(project.weekStart, 'narrow');
            const miniHolidays = month.gridBlock.showHolidays
              ? new Set(getHolidaysForMonth(project.year, mIdx, project.holidayRegion).map((h) => h.day))
              : new Set<number>();

            return (
              <div
                key={mName}
                className="flex flex-col overflow-hidden p-1"
                style={{
                  border:
                    effectiveStyle.gridStyle === 'boxed-cells' || effectiveStyle.gridStyle === 'full-grid'
                      ? `${gridLinePx}px solid ${effectiveStyle.gridLineColor}`
                      : 'none',
                }}
              >
                <div
                  className="font-semibold leading-tight mb-0.5 truncate shrink-0"
                  style={{
                    fontFamily: `"${effectiveStyle.headingFont}", Georgia, serif`,
                    fontSize: `${miniTitlePx}px`,
                    color: effectiveStyle.accentColor,
                    textAlign: effectiveStyle.headerAlign,
                    borderBottom:
                      gridLinePx > 0 ? `${Math.max(0.5, gridLinePx * 0.8)}px solid ${effectiveStyle.gridLineColor}` : 'none',
                    paddingBottom: '1px',
                  }}
                >
                  {mName}
                </div>
                <div className="grid grid-cols-7 text-center mb-0.5 shrink-0">
                  {miniWeekdays.map((wd, i) => (
                    <span
                      key={`${mIdx}-${i}`}
                      style={{
                        fontFamily: `"${effectiveStyle.bodyFont}", sans-serif`,
                        fontSize: `${miniWdPx}px`,
                        color: effectiveStyle.mutedTextColor,
                      }}
                      className="font-semibold leading-none"
                    >
                      {wd}
                    </span>
                  ))}
                </div>
                <div className="flex-1 min-h-0 grid grid-rows-6">
                  {miniWeeks.map((week, rIdx) => (
                    <div key={rIdx} className="grid grid-cols-7 items-center text-center">
                      {week.map((dayCell, cIdx) => (
                        <span
                          key={cIdx}
                          className="tabular-nums leading-none"
                          style={{
                            fontFamily: `"${effectiveStyle.bodyFont}", sans-serif`,
                            fontSize: `${miniDayPx}px`,
                            fontWeight: dayCell.isCurrentMonth && miniHolidays.has(dayCell.day) ? 700 : 500,
                            color: !dayCell.isCurrentMonth
                              ? 'transparent'
                              : miniHolidays.has(dayCell.day)
                              ? effectiveStyle.accentColor
                              : dayCell.isWeekend
                              ? effectiveStyle.mutedTextColor
                              : effectiveStyle.textColor,
                          }}
                        >
                          {dayCell.isCurrentMonth ? dayCell.day : ''}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="w-full h-full flex flex-col"
          style={{
            border:
              effectiveStyle.gridStyle === 'full-grid' && gridLinePx > 0
                ? `${gridLinePx}px solid ${effectiveStyle.gridLineColor}`
                : 'none',
          }}
        >
          {/* Weekday header row */}
          <div
            className="grid shrink-0"
            style={{
              gridTemplateColumns: month.gridBlock.showWeekNumbers
                ? '24px repeat(7, minmax(0, 1fr))'
                : 'repeat(7, minmax(0, 1fr))',
              borderBottom: `${Math.max(0.6, gridLinePx)}px solid ${effectiveStyle.gridLineColor}`,
            }}
          >
            {month.gridBlock.showWeekNumbers && (
              <div
                className="flex items-center justify-center py-1"
                style={{
                  fontFamily: `"${effectiveStyle.notesFont}", sans-serif`,
                  fontSize: `${Math.max(7, ptToPx(7))}px`,
                  color: effectiveStyle.mutedTextColor,
                }}
              >
                Wk
              </div>
            )}
            {weekdayLabels.map((wd, idx) => (
              <div
                key={`${wd}-${idx}`}
                className={`px-1 py-0.5 flex items-center ${dateFlexJustify} font-semibold truncate`}
                style={{
                  fontFamily: `"${effectiveStyle.bodyFont}", sans-serif`,
                  fontSize: `${responsiveWeekdayPx}px`,
                  color: effectiveStyle.mutedTextColor,
                }}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Weeks rows */}
          <div
            className="flex-1 grid"
            style={{
              gridTemplateRows: `repeat(${weeks.length}, minmax(0, 1fr))`,
            }}
          >
            {weeks.map((week, rIdx) => (
              <div
                key={rIdx}
                className="grid"
                style={{
                  gridTemplateColumns: month.gridBlock.showWeekNumbers
                    ? '24px repeat(7, minmax(0, 1fr))'
                    : 'repeat(7, minmax(0, 1fr))',
                  borderBottom:
                    (effectiveStyle.gridStyle === 'full-grid' ||
                      effectiveStyle.gridStyle === 'horizontal-lines') &&
                    gridLinePx > 0 &&
                    (rIdx < weeks.length - 1 || effectiveStyle.gridStyle === 'horizontal-lines')
                      ? `${gridLinePx}px solid ${effectiveStyle.gridLineColor}`
                      : 'none',
                }}
              >
                {month.gridBlock.showWeekNumbers && (
                  <div
                    className="flex items-center justify-center tabular-nums"
                    style={{
                      fontFamily: `"${effectiveStyle.notesFont}", sans-serif`,
                      fontSize: `${Math.max(7, ptToPx(7))}px`,
                      color: effectiveStyle.mutedTextColor,
                      borderRight:
                        effectiveStyle.gridStyle === 'full-grid' && gridLinePx > 0
                          ? `${gridLinePx}px solid ${effectiveStyle.gridLineColor}`
                          : 'none',
                    }}
                  >
                    {week[0].weekNumber}
                  </div>
                )}
                {week.map((dayCell, cIdx) => {
                  const entry = dayCell.isCurrentMonth
                    ? month.cellEntries[String(dayCell.day)]
                    : undefined;
                  const autoHols = dayCell.isCurrentMonth
                    ? holidays.filter((h) => h.day === dayCell.day)
                    : [];
                  const customHols = dayCell.isCurrentMonth
                    ? month.customHolidays.filter((h) => h.day === dayCell.day)
                    : [];

                  // Combine all stacked date cell event/holiday lines
                  const stackedLines: { text: string; color: string }[] = [];
                  if (entry?.label) {
                    stackedLines.push({
                      text: entry.label,
                      color: entry.accentColor || effectiveStyle.accentColor,
                    });
                  }
                  if (entry?.events && entry.events.length > 0) {
                    entry.events.forEach((ev) => {
                      if (ev.title.trim()) {
                        stackedLines.push({
                          text: ev.title,
                          color: ev.color || entry.accentColor || effectiveStyle.accentColor,
                        });
                      }
                    });
                  }
                  customHols.forEach((ch) => {
                    stackedLines.push({ text: ch.name, color: effectiveStyle.accentColor });
                  });
                  autoHols.forEach((ah) => {
                    stackedLines.push({ text: ah.name, color: effectiveStyle.accentColor });
                  });

                  const isCellSelected =
                    selected.type === 'cell' &&
                    selected.day === dayCell.day &&
                    dayCell.isCurrentMonth;

                  const cellBorderRight =
                    effectiveStyle.gridStyle === 'full-grid' && gridLinePx > 0 && cIdx < 6
                      ? `${gridLinePx}px solid ${effectiveStyle.gridLineColor}`
                      : 'none';

                  return (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      onPointerDown={(e) => {
                        if (!dayCell.isCurrentMonth) return;
                        e.stopPropagation();
                        onSelect({
                          type: 'cell',
                          day: dayCell.day,
                          monthIndex: month.monthIndex,
                        });
                      }}
                      className={`relative overflow-hidden transition-shadow ${
                        dayCell.isCurrentMonth
                          ? 'cursor-pointer hover:ring-1 hover:ring-inset hover:ring-ui-accent/50'
                          : ''
                      } ${isCellSelected ? 'ring-2 ring-inset ring-ui-accent z-10' : ''}`}
                      style={{
                        backgroundColor:
                          dayCell.isCurrentMonth && dayCell.isWeekend
                            ? effectiveStyle.weekendBgColor
                            : 'transparent',
                        borderRight: cellBorderRight,
                        margin: effectiveStyle.gridStyle === 'boxed-cells' ? '1.5px' : '0',
                        border:
                          effectiveStyle.gridStyle === 'boxed-cells' && gridLinePx > 0
                            ? `${gridLinePx}px solid ${effectiveStyle.gridLineColor}`
                            : undefined,
                      }}
                    >
                      {entry?.imageSrc && entry.imageFit === 'cover' && (
                        <img
                          src={entry.imageSrc}
                          alt={entry.label || `Day ${dayCell.day}`}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                          style={{ opacity: entry.imageOpacity ?? 0.85 }}
                        />
                      )}

                      {entry?.imageSrc && entry.imageFit === 'badge' && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none pt-2">
                          <img
                            src={entry.imageSrc}
                            alt={entry.label || `Day ${dayCell.day}`}
                            referrerPolicy="no-referrer"
                            className="object-contain"
                            style={{
                              width: `${Math.round(58 * (entry.imageScale ?? 0.85))}%`,
                              height: `${Math.round(58 * (entry.imageScale ?? 0.85))}%`,
                              opacity: entry.imageOpacity ?? 0.95,
                            }}
                          />
                        </div>
                      )}

                      {(dayCell.isCurrentMonth || month.gridBlock.showAdjacentDays) && (
                        <div
                          className={`relative z-10 w-full h-full flex ${dateFlexJustify} ${dateFlexItems} px-1.5 py-1`}
                        >
                          <span
                            className="tabular-nums leading-none"
                            style={{
                              fontFamily: `"${effectiveStyle.bodyFont}", sans-serif`,
                              fontSize: `${responsiveDatePx}px`,
                              fontWeight: dayCell.isCurrentMonth ? 600 : 400,
                              color: !dayCell.isCurrentMonth
                                ? effectiveStyle.gridLineColor
                                : entry?.accentColor ||
                                  (stackedLines.length > 0 ? effectiveStyle.accentColor : effectiveStyle.textColor),
                              textShadow:
                                entry?.imageSrc && entry.imageFit === 'cover'
                                  ? '0 1px 2px rgba(255,255,255,0.85)'
                                  : undefined,
                            }}
                          >
                            {dayCell.day}
                          </span>
                        </div>
                      )}

                      {/* Stacked Custom Events & Holidays */}
                      {dayCell.isCurrentMonth && stackedLines.length > 0 && (
                        <div className="absolute bottom-0.5 left-1 right-1 z-10 pointer-events-none flex flex-col gap-px">
                          {stackedLines.slice(0, 3).map((line, lIdx) => (
                            <div
                              key={lIdx}
                              className="truncate leading-tight"
                              style={{
                                fontFamily: `"${effectiveStyle.notesFont}", sans-serif`,
                                fontSize: `${responsiveNotePx}px`,
                                color: line.color,
                                fontWeight: 500,
                              }}
                            >
                              {line.text}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {selected.type === 'grid' &&
        !flexMode &&
        renderResizeHandles((corner, e) =>
          setDrag({
            kind: 'resize-block',
            block: 'grid',
            container: 'dates',
            corner,
            startX: e.clientX,
            startY: e.clientY,
            origX: month.gridBlock.x,
            origY: month.gridBlock.y,
            origW: month.gridBlock.w,
            origH: month.gridBlock.h,
          })
        )}
    </div>
    );
  };

  const renderOrnamentsForSide = (side: 'photo' | 'dates') => {
    const filtered = month.ornaments.filter((o) => {
      if (!isFlipWall) return true;
      return (o.side || 'dates') === side;
    });

    return [...filtered]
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
                side,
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
                    const parent = side === 'photo' ? photoPaperRef.current : datesPaperRef.current;
                    if (!parent) return;
                    const pr = parent.getBoundingClientRect();
                    setDrag({
                      kind: 'rotate-ornament',
                      id: orn.id,
                      centerX: pr.left + (orn.x / 100) * pr.width,
                      centerY: pr.top + (orn.y / 100) * pr.height,
                    });
                  }}
                  title="Drag to rotate (Hold Shift for 15° snap)"
                  className="absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing z-30"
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
                    side,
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
      });
  };

  const renderCropMarksSvg = () =>
    project.showCropMarks ? (
      <svg
        className="absolute inset-0 pointer-events-none z-20"
        width={paperPxW + (bleedPx + slugPadPx) * 2}
        height={paperPxH + (bleedPx + slugPadPx) * 2}
      >
        {(() => {
          const tx = bleedPx + slugPadPx;
          const ty = bleedPx + slugPadPx;
          const off = Math.max(5, bleedPx + 3);
          const len = 12;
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
    ) : null;

  // ================= SPIRAL WALL OPEN FLIP-CALENDAR SPREAD (CENTER RINGS) =================
  if (isFlipWall) {
    const showTopLeaf = spiralViewMode === 'spread' || spiralViewMode === 'photo-side';
    const showBottomLeaf = spiralViewMode === 'spread' || spiralViewMode === 'dates-side';
    const prevSheetOwner = month.monthIndex === 0 ? 'Front Cover' : `${MONTH_NAMES[month.monthIndex - 1]} Dates`;

    return (
      <div
        onPointerDown={() => onSelect({ type: 'none' })}
        className="flex-1 h-full overflow-auto studio-desk-surface studio-scroll flex flex-col items-center py-6 px-8 select-none relative"
      >
        {/* Flip Spread View Mode Switcher */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="mb-4 flex items-center gap-1 p-1 bg-ui-surface border border-ui-border-strong rounded-md shadow-2xs shrink-0"
        >
          {(
            [
              { id: 'spread', label: 'Open Flip Spread (Center Rings)' },
              { id: 'photo-side', label: 'Top Artwork Side' },
              { id: 'dates-side', label: 'Bottom Dates Side' },
            ] as { id: SpiralWallViewMode; label: string }[]
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChangeSpiralViewMode(mode.id)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                spiralViewMode === mode.id
                  ? 'bg-ui-accent text-ui-accent-fg'
                  : 'text-ui-muted hover:text-ui-text'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center shrink-0">
          {/* TOP LEAF: MONTH ARTWORK (Printed on Back of Previous Sheet) */}
          {showTopLeaf && (
            <div className="flex flex-col items-center">
              <div className="mb-1 text-[11px] font-studio-mono text-ui-desk-text">
                {MONTH_NAMES[month.monthIndex]} Artwork · Duplex Reverse of {prevSheetOwner} (Sheet {month.monthIndex + 1} Back)
              </div>
              <div
                className="relative shrink-0"
                style={{
                  width: paperPxW + (bleedPx + slugPadPx) * 2,
                  height: paperPxH + (bleedPx + slugPadPx) * 2,
                }}
              >
                {renderCropMarksSvg()}
                <div
                  ref={photoPaperRef}
                  className="absolute shadow-[0_10px_28px_rgba(20,18,14,0.14)] overflow-hidden"
                  style={{
                    left: bleedPx + slugPadPx,
                    top: bleedPx + slugPadPx,
                    width: paperPxW,
                    height: paperPxH,
                    backgroundColor: effectiveStyle.backgroundColor,
                  }}
                >
                  {/* Top Center Wall-Hang Punch Hole */}
                  {showSpiral && (
                    <div
                      className="absolute left-1/2 -translate-x-1/2 rounded-full border border-[#5A5852]/60 bg-[#5A5852]/18 pointer-events-none z-20"
                      style={{
                        top: Math.max(6, Math.round(5 * basePxPerMm)),
                        width: Math.max(7, Math.round(4.5 * basePxPerMm)),
                        height: Math.max(7, Math.round(4.5 * basePxPerMm)),
                      }}
                    />
                  )}

                  {outerBorderPx > 0 && (
                    <div
                      className="absolute pointer-events-none z-10"
                      style={{
                        left: Math.max(6, Math.round(marginPx * 0.55)),
                        top: Math.max(6, Math.round(marginPx * 0.55)) + Math.round(5 * basePxPerMm),
                        right: Math.max(6, Math.round(marginPx * 0.55)),
                        bottom: Math.max(6, Math.round(marginPx * 0.55)) + Math.round(ringPadPx * 0.6),
                        border: `${outerBorderPx}px solid ${effectiveStyle.outerBorderColor}`,
                      }}
                    />
                  )}

                  <div
                    ref={photoContentRef}
                    className="absolute"
                    style={{
                      left: marginPx,
                      top: photoLeafTopPad,
                      width: photoContentW,
                      height: photoContentH,
                    }}
                  >
                    {showGuides && (
                      <div className="absolute inset-0 border border-dashed border-ui-accent/30 pointer-events-none z-20" />
                    )}
                    {snapGuide.side === 'photo' && snapGuide.x !== undefined && (
                      <div className="absolute top-0 bottom-0 w-px bg-ui-accent pointer-events-none z-40" style={{ left: `${snapGuide.x}%` }} />
                    )}
                    {snapGuide.side === 'photo' && snapGuide.y !== undefined && (
                      <div className="absolute left-0 right-0 h-px bg-ui-accent pointer-events-none z-40" style={{ top: `${snapGuide.y}%` }} />
                    )}

                    {renderPhotoBlock('photo')}
                  </div>

                  {renderOrnamentsForSide('photo')}

                  {/* Bottom Edge Spiral Holes on Top Leaf (when in photo-side only view) */}
                  {showSpiral && spiralViewMode === 'photo-side' && (
                    <svg className="absolute inset-0 pointer-events-none z-30" width={paperPxW} height={paperPxH}>
                      {Array.from({ length: spiralHoleCount }).map((_, idx) => {
                        const pad = Math.round(14 * basePxPerMm);
                        const step = (paperPxW - pad * 2) / Math.max(1, spiralHoleCount - 1);
                        const cx = pad + idx * step;
                        const cy = paperPxH - Math.round(6 * basePxPerMm);
                        const r = Math.max(2, Math.round(1.9 * basePxPerMm));
                        return (
                          <circle key={idx} cx={cx} cy={cy} r={r} fill="#44423E" fillOpacity="0.25" stroke="#5A5852" strokeWidth="0.7" />
                        );
                      })}
                    </svg>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* CENTER TWIN-LOOP WIRE-O SPIRAL RING HINGE (Between Top Artwork & Bottom Dates) */}
          {showTopLeaf && showBottomLeaf && showSpiral && (
            <div
              className="relative z-30 flex items-center justify-center pointer-events-none"
              style={{
                width: paperPxW,
                height: Math.max(20, Math.round(11 * basePxPerMm)),
                marginTop: -(slugPadPx + bleedPx + Math.round(4 * basePxPerMm)),
                marginBottom: -(slugPadPx + bleedPx + Math.round(4 * basePxPerMm)),
              }}
            >
              <svg
                width={paperPxW}
                height={Math.max(36, Math.round(22 * basePxPerMm))}
                className="overflow-visible"
              >
                {Array.from({ length: spiralHoleCount }).map((_, idx) => {
                  const pad = Math.round(14 * basePxPerMm);
                  const step = (paperPxW - pad * 2) / Math.max(1, spiralHoleCount - 1);
                  const cx = pad + idx * step;
                  const h = Math.max(36, Math.round(22 * basePxPerMm));
                  const holeR = Math.max(2.2, Math.round(1.8 * basePxPerMm));
                  const topHoleY = Math.round(h * 0.18);
                  const botHoleY = Math.round(h * 0.82);
                  return (
                    <g key={idx}>
                      {/* Top sheet punch hole */}
                      <circle cx={cx} cy={topHoleY} r={holeR} fill="#3A3936" fillOpacity="0.45" />
                      {/* Bottom sheet punch hole */}
                      <circle cx={cx} cy={botHoleY} r={holeR} fill="#3A3936" fillOpacity="0.45" />
                      {/* Twin-loop metallic wire coil bridging center seam */}
                      <rect
                        x={cx - holeR * 0.65}
                        y={topHoleY - 1}
                        width={holeR * 0.55}
                        height={botHoleY - topHoleY + 2}
                        rx={holeR * 0.28}
                        fill="#232426"
                      />
                      <rect
                        x={cx + holeR * 0.12}
                        y={topHoleY - 1}
                        width={holeR * 0.55}
                        height={botHoleY - topHoleY + 2}
                        rx={holeR * 0.28}
                        fill="#37393D"
                      />
                      {/* Metallic sheen */}
                      <rect
                        x={cx - holeR * 0.5}
                        y={topHoleY + 1}
                        width={holeR * 0.2}
                        height={botHoleY - topHoleY - 2}
                        fill="#B8BDC6"
                        fillOpacity="0.55"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* BOTTOM LEAF: CALENDAR DATES (Printed on Front of Current Sheet) */}
          {showBottomLeaf && (
            <div className="flex flex-col items-center">
              <div
                className="relative shrink-0"
                style={{
                  width: paperPxW + (bleedPx + slugPadPx) * 2,
                  height: paperPxH + (bleedPx + slugPadPx) * 2,
                }}
              >
                {renderCropMarksSvg()}
                <div
                  ref={datesPaperRef}
                  className="absolute shadow-[0_14px_38px_rgba(20,18,14,0.16)] overflow-hidden"
                  style={{
                    left: bleedPx + slugPadPx,
                    top: bleedPx + slugPadPx,
                    width: paperPxW,
                    height: paperPxH,
                    backgroundColor: effectiveStyle.backgroundColor,
                  }}
                >
                  {outerBorderPx > 0 && (
                    <div
                      className="absolute pointer-events-none z-10"
                      style={{
                        left: Math.max(6, Math.round(marginPx * 0.55)),
                        top: Math.max(6, Math.round(marginPx * 0.55)) + Math.round(ringPadPx * 0.6),
                        right: Math.max(6, Math.round(marginPx * 0.55)),
                        bottom: Math.max(6, Math.round(marginPx * 0.55)),
                        border: `${outerBorderPx}px solid ${effectiveStyle.outerBorderColor}`,
                      }}
                    />
                  )}

                  <div
                    ref={datesContentRef}
                    className="absolute"
                    style={{
                      left: marginPx,
                      top: datesLeafTopPad,
                      width: datesContentW,
                      height: datesContentH,
                    }}
                  >
                    {showGuides && (
                      <div className="absolute inset-0 border border-dashed border-ui-accent/30 pointer-events-none z-20" />
                    )}
                    {snapGuide.side === 'dates' && snapGuide.x !== undefined && (
                      <div className="absolute top-0 bottom-0 w-px bg-ui-accent pointer-events-none z-40" style={{ left: `${snapGuide.x}%` }} />
                    )}
                    {snapGuide.side === 'dates' && snapGuide.y !== undefined && (
                      <div className="absolute left-0 right-0 h-px bg-ui-accent pointer-events-none z-40" style={{ top: `${snapGuide.y}%` }} />
                    )}

                    {renderHeaderBlock()}
                    {renderGridBlock()}
                  </div>

                  {renderOrnamentsForSide('dates')}

                  {/* Top Edge Spiral Holes on Bottom Leaf (when in dates-side only view) */}
                  {showSpiral && spiralViewMode === 'dates-side' && (
                    <svg className="absolute inset-0 pointer-events-none z-30" width={paperPxW} height={paperPxH}>
                      {Array.from({ length: spiralHoleCount }).map((_, idx) => {
                        const pad = Math.round(14 * basePxPerMm);
                        const step = (paperPxW - pad * 2) / Math.max(1, spiralHoleCount - 1);
                        const cx = pad + idx * step;
                        const cy = Math.round(6 * basePxPerMm);
                        const r = Math.max(2, Math.round(1.9 * basePxPerMm));
                        return (
                          <circle key={idx} cx={cx} cy={cy} r={r} fill="#44423E" fillOpacity="0.25" stroke="#5A5852" strokeWidth="0.7" />
                        );
                      })}
                    </svg>
                  )}
                </div>
              </div>
              <div className="mt-1 text-[11px] font-studio-mono text-ui-desk-text">
                {MONTH_NAMES[month.monthIndex]} Dates · Sheet {month.monthIndex + 2} Front (Back side prints {month.monthIndex === 11 ? 'Back Cover' : `${MONTH_NAMES[month.monthIndex + 1]} Artwork`})
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ================= SPIRAL DESK & SINGLE-SHEET FLEX DIVIDER STAGE =================
  const isHorizontalFlex = flexState.direction === 'left' || flexState.direction === 'right';
  const photoFirst = flexState.direction === 'top' || flexState.direction === 'left';
  const isDraggingPrimary = drag?.kind === 'flex-primary-divider';
  const isDraggingHeader = drag?.kind === 'flex-header-divider';
  const calSharePct = Math.round(100 - flexState.photoPct);
  const photoSharePct = Math.round(flexState.photoPct);

  const renderPrimaryFlexDivider = () => {
    if (!flexState.photoVisible) return null;
    const defaultResetPct = isSingleSheet ? (isHorizontalFlex ? 30 : 22) : 46;
    return (
      <div
        role="separator"
        aria-orientation={isHorizontalFlex ? 'vertical' : 'horizontal'}
        aria-label="Drag to resize artwork and calendar split"
        title="Drag to resize artwork & calendar · Double-click to reset split"
        onPointerDown={(e) => {
          e.stopPropagation();
          setDrag({ kind: 'flex-primary-divider', direction: flexState.direction });
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onUpdateMonth((prev) =>
            applyFlexSplitToMonth(prev, { photoPct: defaultResetPct, photoVisible: true })
          );
        }}
        style={{ flex: `0 0 ${PRIMARY_GUTTER_PCT}%` }}
        className={`relative group/div z-30 flex items-center justify-center shrink-0 select-none ${
          isHorizontalFlex ? 'cursor-col-resize' : 'cursor-row-resize'
        }`}
      >
        {/* Generous invisible hit area for effortless grabbing */}
        <div
          className={`absolute ${
            isHorizontalFlex ? '-left-1.5 -right-1.5 top-0 bottom-0' : '-top-1.5 -bottom-1.5 left-0 right-0'
          }`}
        />

        {/* Subtle divider guide line */}
        <div
          className={`transition-colors pointer-events-none ${
            isHorizontalFlex ? 'w-px h-full' : 'h-px w-full'
          } ${
            isDraggingPrimary
              ? 'bg-ui-accent'
              : 'bg-ui-accent/25 group-hover/div:bg-ui-accent/70'
          }`}
        />

        {/* Tactile center grip handle */}
        <div
          className={`absolute flex items-center justify-center rounded border shadow-xs transition-all pointer-events-none ${
            isHorizontalFlex ? 'w-3.5 h-9' : 'h-3.5 w-10'
          } ${
            isDraggingPrimary
              ? 'bg-ui-accent border-ui-accent text-ui-accent-fg scale-105'
              : 'bg-ui-surface border-ui-border-strong text-ui-muted group-hover/div:border-ui-accent group-hover/div:text-ui-accent'
          }`}
        >
          {isHorizontalFlex ? (
            <GripVertical className="w-3 h-3" />
          ) : (
            <GripHorizontal className="w-3 h-3" />
          )}
        </div>

        {/* Live floating ratio readout while dragging */}
        {isDraggingPrimary && (
          <div
            className={`absolute z-50 px-2 py-0.5 rounded bg-ui-accent text-ui-accent-fg text-[10px] font-studio-mono whitespace-nowrap shadow-md pointer-events-none ${
              isHorizontalFlex ? 'top-2 left-4' : 'right-2 -top-6'
            }`}
          >
            Image {photoSharePct}% · Calendar {calSharePct}%
            {isSingleSheet ? ` · ${singleSheetGrid.cols}×${singleSheetGrid.rows}` : ''}
          </div>
        )}
      </div>
    );
  };

  const renderCalendarFlexPane = () => (
    <div ref={calPaneRef} className="flex-1 min-w-0 min-h-0 flex flex-col">
      {flexState.headerVisible && (
        <>
          <div
            style={{ flex: `0 0 ${flexState.headerPct}%` }}
            className="min-w-0 min-h-0"
          >
            {renderHeaderBlock(true)}
          </div>

          {/* Secondary Flex Row Divider (Header <-> Calendar Grid) */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Drag to resize header height"
            title="Drag to resize header · Double-click to reset"
            onPointerDown={(e) => {
              e.stopPropagation();
              setDrag({ kind: 'flex-header-divider' });
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onUpdateMonth((prev) =>
                applyFlexSplitToMonth(prev, { headerPct: 12, headerVisible: true })
              );
            }}
            style={{ flex: `0 0 ${Math.min(HEADER_GUTTER_PCT, 3)}%` }}
            className="relative group/hdiv z-30 flex items-center justify-center cursor-row-resize shrink-0 select-none"
          >
            <div className="absolute -top-1.5 -bottom-1.5 left-0 right-0" />
            <div
              className={`h-px w-full transition-colors pointer-events-none ${
                isDraggingHeader
                  ? 'bg-ui-accent'
                  : 'bg-transparent group-hover/hdiv:bg-ui-accent/65'
              }`}
            />
            <div
              className={`absolute h-2.5 w-7 rounded-xs flex items-center justify-center border transition-opacity pointer-events-none ${
                isDraggingHeader
                  ? 'opacity-100 bg-ui-accent border-ui-accent text-ui-accent-fg'
                  : 'opacity-0 group-hover/hdiv:opacity-100 bg-ui-surface border-ui-border-strong text-ui-muted'
              }`}
            >
              <GripHorizontal className="w-2.5 h-2.5" />
            </div>
          </div>
        </>
      )}

      <div className="flex-1 min-w-0 min-h-0">{renderGridBlock(true)}</div>
    </div>
  );

  const renderArtworkFlexPane = () =>
    flexState.photoVisible ? (
      <div
        style={{ flex: `0 0 ${flexState.photoPct}%` }}
        className="min-w-0 min-h-0"
      >
        {renderPhotoBlock('dates', true)}
      </div>
    ) : null;

  return (
    <div
      onPointerDown={() => onSelect({ type: 'none' })}
      className="flex-1 h-full overflow-auto studio-desk-surface studio-scroll flex flex-col items-center py-6 px-8 select-none relative"
    >
      {/* Interactive Flex Split Dock above the Sheet */}
      {isFlexLayout && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="mb-4 flex items-center gap-2 shrink-0"
        >
          <div className="flex items-center gap-0.5 p-1 bg-ui-surface border border-ui-border-strong rounded-md shadow-2xs">
            {(
              [
                { id: 'top', label: 'Photo Top', Icon: PanelTop },
                { id: 'left', label: 'Photo Left', Icon: PanelLeft },
                { id: 'right', label: 'Photo Right', Icon: PanelRight },
                { id: 'bottom', label: 'Photo Bottom', Icon: PanelBottom },
              ] as { id: FlexSplitDirection; label: string; Icon: React.FC<{ className?: string }> }[]
            ).map(({ id, label, Icon }) => {
              const active = flexState.photoVisible && flexState.direction === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    onUpdateMonth((prev) =>
                      applyFlexSplitToMonth(prev, { direction: id, photoVisible: true })
                    )
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-ui-accent text-ui-accent-fg'
                      : 'text-ui-muted hover:text-ui-text hover:bg-ui-hover'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() =>
                onUpdateMonth((prev) =>
                  applyFlexSplitToMonth(prev, { photoVisible: !flexState.photoVisible })
                )
              }
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                !flexState.photoVisible
                  ? 'bg-ui-accent text-ui-accent-fg'
                  : 'text-ui-muted hover:text-ui-text hover:bg-ui-hover'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Full Grid</span>
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-studio-mono text-ui-desk-text pl-1">
            {flexState.photoVisible ? (
              <span>
                {photoSharePct}% / {calSharePct}%
              </span>
            ) : (
              <span>100% calendar</span>
            )}
            {isSingleSheet && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {singleSheetGrid.cols}×{singleSheetGrid.rows} auto
                </span>
              </>
            )}
          </div>
        </div>
      )}

      <div
        className="relative shrink-0"
        style={{
          width: paperPxW + (bleedPx + slugPadPx) * 2,
          height: paperPxH + (bleedPx + slugPadPx) * 2,
        }}
      >
        {renderCropMarksSvg()}

        {bleedPx > 0 && showGuides && (
          <div
            className="absolute pointer-events-none border border-dashed border-[#C8232C]/45"
            style={{
              left: slugPadPx,
              top: slugPadPx,
              width: paperPxW + bleedPx * 2,
              height: paperPxH + bleedPx * 2,
              backgroundColor: effectiveStyle.backgroundColor,
              opacity: 0.45,
            }}
          />
        )}

        <div
          ref={datesPaperRef}
          className="absolute shadow-[0_14px_42px_rgba(20,18,14,0.16),0_2px_8px_rgba(20,18,14,0.08)] overflow-hidden"
          style={{
            left: bleedPx + slugPadPx,
            top: bleedPx + slugPadPx,
            width: paperPxW,
            height: paperPxH,
            backgroundColor: effectiveStyle.backgroundColor,
          }}
        >
          {outerBorderPx > 0 && (
            <div
              className="absolute pointer-events-none z-10"
              style={{
                left: Math.max(6, Math.round(marginPx * 0.55)) + Math.round((datesLeafLeftPad - marginPx) * 0.6),
                top: Math.max(6, Math.round(marginPx * 0.55)) + Math.round((datesLeafTopPad - marginPx) * 0.6),
                right: Math.max(6, Math.round(marginPx * 0.55)),
                bottom: Math.max(6, Math.round(marginPx * 0.55)),
                border: `${outerBorderPx}px solid ${effectiveStyle.outerBorderColor}`,
              }}
            />
          )}

          <div
            ref={datesContentRef}
            className={`absolute flex ${isHorizontalFlex ? 'flex-row' : 'flex-col'}`}
            style={{
              left: datesLeafLeftPad,
              top: datesLeafTopPad,
              width: datesContentW,
              height: datesContentH,
            }}
          >
            {showGuides && (
              <div className="absolute inset-0 border border-dashed border-ui-accent/30 pointer-events-none z-20" />
            )}

            {photoFirst ? (
              <>
                {renderArtworkFlexPane()}
                {renderPrimaryFlexDivider()}
                {renderCalendarFlexPane()}
              </>
            ) : (
              <>
                {renderCalendarFlexPane()}
                {renderPrimaryFlexDivider()}
                {renderArtworkFlexPane()}
              </>
            )}
          </div>

          {renderOrnamentsForSide('dates')}

          {showSpiral && (
            <svg className="absolute inset-0 pointer-events-none z-30" width={paperPxW} height={paperPxH}>
              {project.orientation === 'vertical'
                ? Array.from({ length: spiralHoleCount }).map((_, idx) => {
                    const pad = Math.round(14 * basePxPerMm);
                    const step = (paperPxW - pad * 2) / Math.max(1, spiralHoleCount - 1);
                    const cx = pad + idx * step;
                    const cy = Math.round(6.5 * basePxPerMm);
                    const r = Math.max(2.2, Math.round(2 * basePxPerMm));
                    return (
                      <g key={idx}>
                        <circle cx={cx} cy={cy} r={r} fill="#44423E" fillOpacity="0.22" stroke="#5A5852" strokeWidth="0.7" />
                        <rect x={cx - r * 0.45} y={0} width={r * 0.9} height={cy + r * 0.3} rx={r * 0.4} fill="#2D2E30" />
                      </g>
                    );
                  })
                : Array.from({ length: spiralHoleCount }).map((_, idx) => {
                    const pad = Math.round(14 * basePxPerMm);
                    const step = (paperPxH - pad * 2) / Math.max(1, spiralHoleCount - 1);
                    const cy = pad + idx * step;
                    const cx = Math.round(6.5 * basePxPerMm);
                    const r = Math.max(2.2, Math.round(2 * basePxPerMm));
                    return (
                      <g key={idx}>
                        <circle cx={cx} cy={cy} r={r} fill="#44423E" fillOpacity="0.22" stroke="#5A5852" strokeWidth="0.7" />
                        <rect x={0} y={cy - r * 0.45} width={cx + r * 0.3} height={r * 0.9} rx={r * 0.4} fill="#2D2E30" />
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
