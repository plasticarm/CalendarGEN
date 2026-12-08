import React, { useMemo, useRef, useState } from 'react';
import {
  AlignH,
  AlignV,
  BorderOrnament,
  CalendarFormat,
  CalendarProject,
  CellEventItem,
  CoverElement,
  GridStyle,
  HolidayRegion,
  InspectorTab,
  MonthLayout,
  Orientation,
  PAGE_BACK_COVER,
  PAGE_FRONT_COVER,
  PaperSizeId,
  SelectedElement,
  ThemeStyle,
  WeekdayFormat,
} from '../types/calendar';
import {
  buildOrnamentDataUrl,
  COLOR_PALETTES,
  DEFAULT_IMAGE_EFFECTS,
  GOOGLE_FONTS,
  IMAGE_FILTER_PRESETS,
  LAYOUT_PRESETS,
  loadGoogleFont,
  ORNAMENT_PRESETS,
  SEASONAL_GALLERY_PHOTOS,
} from '../data/presets';
import {
  getHolidaysForMonth,
  getOrientedPaperDimensions,
  MONTH_NAMES,
  PAPER_SIZES,
} from '../utils/calendarMath';
import { processUploadedImage } from '../utils/imageProcessor';
import {
  applyFlexSplitToMonth,
  FlexSplitDirection,
  inferFlexSplitState,
  MAX_HEADER_PCT,
  MAX_PHOTO_PCT,
  MIN_HEADER_PCT,
  MIN_PHOTO_PCT,
} from '../utils/flexLayout';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  Copy,
  FlipHorizontal,
  FlipVertical,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';

interface RightInspectorProps {
  project: CalendarProject;
  month: MonthLayout;
  effectiveStyle: ThemeStyle;
  activeTab: InspectorTab;
  selected: SelectedElement;
  onChangeTab: (tab: InspectorTab) => void;
  onSelect: (sel: SelectedElement) => void;
  onUpdateProject: (updater: (prev: CalendarProject) => CalendarProject) => void;
  onUpdateMonth: (updater: (prev: MonthLayout) => MonthLayout, commit?: boolean) => void;
  onUpdateStyle: (updater: (prev: ThemeStyle) => ThemeStyle) => void;
  onApplyStyleToAll: () => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  project,
  month,
  effectiveStyle,
  activeTab,
  selected,
  onChangeTab,
  onSelect,
  onUpdateProject,
  onUpdateMonth,
  onUpdateStyle,
  onApplyStyleToAll,
}) => {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const ornamentInputRef = useRef<HTMLInputElement>(null);
  const cellImageInputRef = useRef<HTMLInputElement>(null);
  const coverImageAddRef = useRef<HTMLInputElement>(null);
  const coverImageReplaceRef = useRef<HTMLInputElement>(null);

  const [fontSearch, setFontSearch] = useState('');
  const [fontTarget, setFontTarget] = useState<'headingFont' | 'bodyFont' | 'notesFont'>('headingFont');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventKind, setNewEventKind] = useState<CellEventItem['kind']>('event');
  const [newEventColor, setNewEventColor] = useState(effectiveStyle.accentColor);
  const [activeCellDay, setActiveCellDay] = useState<number>(1);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const isFrontCover = month.monthIndex === PAGE_FRONT_COVER;
  const isBackCover = month.monthIndex === PAGE_BACK_COVER;
  const isCoverPage = isFrontCover || isBackCover;
  const isFlipWall = project.format === 'spiral-wall' && !isCoverPage && month.monthIndex < 12;

  const resolvedCellDay = selected.type === 'cell' ? selected.day : activeCellDay;
  const daysInActiveMonth = new Date(
    project.year,
    month.monthIndex >= 12 ? 1 : month.monthIndex + 1,
    0
  ).getDate();
  const safeCellDay = Math.min(daysInActiveMonth, Math.max(1, resolvedCellDay));

  const selectedOrnament = useMemo(() => {
    if (selected.type === 'ornament') {
      return month.ornaments.find((o) => o.id === selected.id) ?? null;
    }
    return month.ornaments[0] ?? null;
  }, [selected, month.ornaments]);

  const coverElements = month.coverElements ?? [];
  const selectedCoverEl = useMemo(() => {
    if (selected.type === 'cover-element') {
      return coverElements.find((e) => e.id === selected.id) ?? null;
    }
    return null;
  }, [selected, coverElements]);

  const filteredFonts = useMemo(() => {
    const q = fontSearch.trim().toLowerCase();
    if (!q) return GOOGLE_FONTS;
    return GOOGLE_FONTS.filter(
      (f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)
    );
  }, [fontSearch]);

  const orientedDims = getOrientedPaperDimensions(
    project.paperSize,
    project.orientation,
    project.customWidthMm,
    project.customHeightMm
  );

  const availablePresets = LAYOUT_PRESETS.filter((p) => p.supportedFormats.includes(project.format));

  const showTempNotice = (msg: string) => {
    setUploadNotice(msg);
    setTimeout(() => setUploadNotice(null), 2600);
  };

  const handleUploadMonthPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await processUploadedImage(file, {
        maxDim: 1200,
        preserveAlpha: file.type === 'image/png',
        quality: 0.84,
      });
      onUpdateMonth((prev) => ({
        ...prev,
        photoBlock: { ...prev.photoBlock, src: dataUrl, visible: true, cropX: 50, cropY: 50, zoom: 1 },
      }));
      showTempNotice('Month artwork updated');
    } catch {
      showTempNotice('Could not read image file');
    }
  };

  const handleUploadOrnamentPng = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (month.ornaments.length >= 20) {
      showTempNotice('Maximum 20 ornaments per page');
      return;
    }
    try {
      const dataUrl = await processUploadedImage(file, {
        maxDim: 520,
        preserveAlpha: true,
      });
      const newOrn: BorderOrnament = {
        id: `orn_${Date.now().toString(36)}`,
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 36) || 'PNG Overlay',
        src: dataUrl,
        x: 16,
        y: 14,
        width: 18,
        height: 18,
        rotation: 0,
        opacity: 1,
        zIndex: month.ornaments.length + 1,
        side: 'dates',
      };
      onUpdateMonth((prev) => ({ ...prev, ornaments: [...prev.ornaments, newOrn] }));
      onSelect({ type: 'ornament', id: newOrn.id });
      showTempNotice('Transparent PNG placed on canvas');
    } catch {
      showTempNotice('Could not load PNG file');
    }
  };

  const handleAddPresetOrnament = (presetId: string, name: string, defaultColor: string) => {
    if (month.ornaments.length >= 20) {
      showTempNotice('Maximum 20 ornaments per page');
      return;
    }
    const color = effectiveStyle.accentColor || defaultColor;
    const cornerPositions = [
      { x: 10, y: 10, rot: 0 },
      { x: 90, y: 10, rot: 90 },
      { x: 90, y: 90, rot: 180 },
      { x: 10, y: 90, rot: -90 },
    ];
    const slot = cornerPositions[month.ornaments.length % cornerPositions.length];
    const newOrn: BorderOrnament = {
      id: `orn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name,
      src: buildOrnamentDataUrl(presetId, color),
      isVectorPreset: true,
      presetId,
      tintColor: color,
      x: slot.x,
      y: slot.y,
      width: 15,
      height: 15,
      rotation: slot.rot,
      opacity: 0.92,
      zIndex: month.ornaments.length + 1,
      side: 'dates',
    };
    onUpdateMonth((prev) => ({ ...prev, ornaments: [...prev.ornaments, newOrn] }));
    onSelect({ type: 'ornament', id: newOrn.id });
  };

  const handleUploadCellImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await processUploadedImage(file, {
        maxDim: 360,
        preserveAlpha: file.type === 'image/png',
        quality: 0.82,
      });
      const key = String(safeCellDay);
      onUpdateMonth((prev) => {
        const existing = prev.cellEntries[key] || {
          day: safeCellDay,
          label: '',
          events: [],
          imageFit: 'badge' as const,
          imageScale: 0.85,
          imageOpacity: 0.95,
        };
        return {
          ...prev,
          cellEntries: {
            ...prev.cellEntries,
            [key]: { ...existing, imageSrc: dataUrl },
          },
        };
      });
      showTempNotice(`Added image to day ${safeCellDay}`);
    } catch {
      showTempNotice('Could not load cell image');
    }
  };

  // Cover Element Handlers
  const handleAddCoverText = () => {
    if (coverElements.length >= 30) {
      showTempNotice('Maximum 30 cover elements');
      return;
    }
    const newEl: CoverElement = {
      id: `cov_txt_${Date.now().toString(36)}`,
      kind: 'text',
      role: 'custom',
      label: `Text Field ${coverElements.filter((e) => e.kind === 'text').length + 1}`,
      x: 15,
      y: 42,
      w: 70,
      h: 9,
      zIndex: coverElements.length + 2,
      text: 'Custom Cover Text',
      fontFamily: effectiveStyle.headingFont,
      fontSizePt: 14,
      fontWeight: 500,
      textAlign: 'center',
      verticalAlign: 'middle',
      color: effectiveStyle.textColor,
      letterSpacingEm: 0,
      lineHeight: 1.3,
    };
    onUpdateMonth((prev) => ({
      ...prev,
      coverElements: [...(prev.coverElements ?? []), newEl],
    }));
    onSelect({ type: 'cover-element', id: newEl.id });
  };

  const handleAddCoverImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (coverElements.length >= 30) {
      showTempNotice('Maximum 30 cover elements');
      return;
    }
    try {
      const dataUrl = await processUploadedImage(file, {
        maxDim: 1100,
        preserveAlpha: file.type === 'image/png',
        quality: 0.85,
      });
      const newEl: CoverElement = {
        id: `cov_img_${Date.now().toString(36)}`,
        kind: 'image',
        role: 'custom',
        label: file.name.replace(/\.[^.]+$/, '').slice(0, 28) || 'Cover Image',
        x: 20,
        y: 30,
        w: 60,
        h: 34,
        zIndex: coverElements.length + 2,
        src: dataUrl,
        objectFit: 'cover',
        borderRadiusMm: 0,
        opacity: 1,
      };
      onUpdateMonth((prev) => ({
        ...prev,
        coverElements: [...(prev.coverElements ?? []), newEl],
      }));
      onSelect({ type: 'cover-element', id: newEl.id });
      showTempNotice('Image added to cover');
    } catch {
      showTempNotice('Could not read cover image');
    }
  };

  const handleReplaceSelectedCoverImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedCoverEl) return;
    try {
      const dataUrl = await processUploadedImage(file, {
        maxDim: 1100,
        preserveAlpha: file.type === 'image/png',
        quality: 0.85,
      });
      updateSelectedCoverEl((el) => ({ ...el, src: dataUrl }));
      showTempNotice('Cover image updated');
    } catch {
      showTempNotice('Could not replace cover image');
    }
  };

  const updateSelectedCoverEl = (updater: (el: CoverElement) => CoverElement) => {
    if (!selectedCoverEl) return;
    onUpdateMonth((prev) => ({
      ...prev,
      coverElements: (prev.coverElements ?? []).map((el) =>
        el.id === selectedCoverEl.id ? updater(el) : el
      ),
    }));
  };

  const alignSelectedCoverTarget = (
    alignment: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom'
  ) => {
    if (selected.type === 'back-thumbs' && month.thumbnailGrid) {
      const g = month.thumbnailGrid;
      const patch: Partial<typeof g> = {};
      if (alignment === 'left') patch.x = 0;
      if (alignment === 'center-h') patch.x = Math.round(((100 - g.w) / 2) * 10) / 10;
      if (alignment === 'right') patch.x = Math.round((100 - g.w) * 10) / 10;
      if (alignment === 'top') patch.y = 0;
      if (alignment === 'center-v') patch.y = Math.round(((100 - g.h) / 2) * 10) / 10;
      if (alignment === 'bottom') patch.y = Math.round((100 - g.h) * 10) / 10;
      onUpdateMonth((prev) =>
        prev.thumbnailGrid ? { ...prev, thumbnailGrid: { ...prev.thumbnailGrid, ...patch } } : prev
      );
      return;
    }

    if (!selectedCoverEl) return;
    updateSelectedCoverEl((el) => {
      if (alignment === 'left') return { ...el, x: 0 };
      if (alignment === 'center-h') return { ...el, x: Math.round(((100 - el.w) / 2) * 10) / 10 };
      if (alignment === 'right') return { ...el, x: Math.round((100 - el.w) * 10) / 10 };
      if (alignment === 'top') return { ...el, y: 0 };
      if (alignment === 'center-v') return { ...el, y: Math.round(((100 - el.h) / 2) * 10) / 10 };
      return { ...el, y: Math.round((100 - el.h) * 10) / 10 };
    });
  };

  const updateSelectedOrnament = (updater: (orn: BorderOrnament) => BorderOrnament) => {
    if (!selectedOrnament) return;
    onUpdateMonth((prev) => ({
      ...prev,
      ornaments: prev.ornaments.map((o) => (o.id === selectedOrnament.id ? updater(o) : o)),
    }));
  };

  const cellKey = String(safeCellDay);
  const currentCellEntry = month.cellEntries[cellKey];
  const cellEvents = currentCellEntry?.events ?? [];
  const monthHolidays =
    month.monthIndex < 12
      ? getHolidaysForMonth(project.year, month.monthIndex, project.holidayRegion)
      : [];
  const dayAutoHolidays = monthHolidays.filter((h) => h.day === safeCellDay);

  const handleAddCellEventField = () => {
    const clean = newEventTitle.trim();
    if (!clean) return;
    const item: CellEventItem = {
      id: `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      title: clean.slice(0, 44),
      kind: newEventKind,
      color: newEventColor,
    };
    onUpdateMonth((prev) => {
      const existing = prev.cellEntries[cellKey] || {
        day: safeCellDay,
        label: '',
        events: [],
        imageFit: 'badge' as const,
        imageScale: 0.85,
        imageOpacity: 0.95,
      };
      return {
        ...prev,
        cellEntries: {
          ...prev.cellEntries,
          [cellKey]: {
            ...existing,
            events: [...(existing.events ?? []).slice(0, 5), item],
          },
        },
      };
    });
    setNewEventTitle('');
  };

  const tabs: { id: InspectorTab; label: string }[] = isCoverPage
    ? [
        { id: 'cover', label: 'Cover' },
        { id: 'layout', label: 'Layout' },
        { id: 'style', label: 'Style' },
        { id: 'ornaments', label: 'PNGs' },
      ]
    : [
        { id: 'layout', label: 'Layout' },
        { id: 'style', label: 'Style' },
        { id: 'photo', label: 'Photo' },
        { id: 'ornaments', label: 'PNGs' },
        { id: 'cell', label: 'Date' },
      ];

  const effectiveTab: InspectorTab =
    isCoverPage && (activeTab === 'photo' || activeTab === 'cell')
      ? 'cover'
      : !isCoverPage && activeTab === 'cover'
      ? 'layout'
      : activeTab;

  return (
    <aside className="w-[336px] shrink-0 bg-ui-surface border-l border-ui-border flex flex-col h-full">
      {/* Segmented Inspector Tabs */}
      <div className="p-2 border-b border-ui-border bg-ui-subtle">
        <div
          className={`grid gap-1 p-0.5 bg-ui-muted-bg rounded-md ${
            tabs.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
          }`}
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                effectiveTab === tab.id
                  ? 'bg-ui-surface text-ui-text shadow-2xs'
                  : 'text-ui-muted hover:text-ui-text'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {uploadNotice && (
        <div className="px-4 py-2 bg-ui-accent text-ui-accent-fg text-xs font-medium">
          {uploadNotice}
        </div>
      )}

      {/* Hidden File Inputs */}
      <input ref={photoInputRef} type="file" accept="image/*" onChange={handleUploadMonthPhoto} className="hidden" />
      <input ref={ornamentInputRef} type="file" accept="image/png,image/svg+xml,image/webp" onChange={handleUploadOrnamentPng} className="hidden" />
      <input ref={cellImageInputRef} type="file" accept="image/*" onChange={handleUploadCellImage} className="hidden" />
      <input ref={coverImageAddRef} type="file" accept="image/*" onChange={handleAddCoverImageUpload} className="hidden" />
      <input ref={coverImageReplaceRef} type="file" accept="image/*" onChange={handleReplaceSelectedCoverImage} className="hidden" />

      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-6">
        {/* ================= TAB 0: FREE-FORM FRONT / BACK COVER DESIGNER ================= */}
        {effectiveTab === 'cover' && isCoverPage && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ui-text">
                  {isFrontCover ? 'Front Cover Elements' : 'Back Cover Elements'}
                </h3>
                <span className="text-[11px] font-studio-mono text-ui-muted">
                  {coverElements.length}/30
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleAddCoverText}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover transition-colors"
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>Add Text Field</span>
                </button>
                <button
                  type="button"
                  onClick={() => coverImageAddRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-ui-text bg-ui-surface border border-ui-border-strong rounded hover:bg-ui-hover transition-colors"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-ui-accent" />
                  <span>Add Image</span>
                </button>
              </div>

              {/* Layer List */}
              <div className="space-y-1 max-h-40 overflow-y-auto studio-scroll">
                {isBackCover && month.thumbnailGrid && (
                  <div
                    onClick={() => onSelect({ type: 'back-thumbs' })}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded border cursor-pointer text-xs ${
                      selected.type === 'back-thumbs'
                        ? 'border-ui-accent bg-ui-accent/12 text-ui-accent font-medium'
                        : 'border-ui-border hover:bg-ui-hover text-ui-text'
                    }`}
                  >
                    <span>12-Month Image Thumbnails</span>
                    <span className="text-[10px] font-studio-mono text-ui-muted">
                      {month.thumbnailGrid.visible ? 'Grid' : 'Hidden'}
                    </span>
                  </div>
                )}

                {coverElements.map((el) => {
                  const isActive = selected.type === 'cover-element' && selected.id === el.id;
                  return (
                    <div
                      key={el.id}
                      onClick={() => onSelect({ type: 'cover-element', id: el.id })}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border cursor-pointer text-xs ${
                        isActive
                          ? 'border-ui-accent bg-ui-accent/12 text-ui-accent font-medium'
                          : 'border-ui-border hover:bg-ui-hover text-ui-text'
                      }`}
                    >
                      <span className="truncate flex-1">{el.label}</span>
                      <span className="text-[10px] font-studio-mono text-ui-muted uppercase">
                        {el.kind}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateMonth((prev) => ({
                            ...prev,
                            coverElements: (prev.coverElements ?? []).filter((x) => x.id !== el.id),
                          }));
                          if (isActive) onSelect({ type: 'none' });
                        }}
                        className="text-ui-muted hover:text-[#DC2626]"
                        title="Delete element"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ALIGNMENT TOOLS FOR SELECTED TEXT / IMAGE / THUMBNAIL GRID */}
            {(selectedCoverEl || selected.type === 'back-thumbs') && (
              <section className="space-y-2.5 pt-4 border-t border-ui-border">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-ui-text">Align to Page</h3>
                  <span className="text-[11px] text-ui-muted">Free-form guides</span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  <button
                    type="button"
                    title="Align Left Edge"
                    onClick={() => alignSelectedCoverTarget('left')}
                    className="p-2 border border-ui-border-strong rounded hover:border-ui-accent hover:text-ui-accent flex justify-center"
                  >
                    <AlignStartVertical className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Center Horizontally"
                    onClick={() => alignSelectedCoverTarget('center-h')}
                    className="p-2 border border-ui-border-strong rounded hover:border-ui-accent hover:text-ui-accent flex justify-center"
                  >
                    <AlignCenterVertical className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Right Edge"
                    onClick={() => alignSelectedCoverTarget('right')}
                    className="p-2 border border-ui-border-strong rounded hover:border-ui-accent hover:text-ui-accent flex justify-center"
                  >
                    <AlignEndVertical className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Top Edge"
                    onClick={() => alignSelectedCoverTarget('top')}
                    className="p-2 border border-ui-border-strong rounded hover:border-ui-accent hover:text-ui-accent flex justify-center"
                  >
                    <AlignStartHorizontal className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Center Vertically"
                    onClick={() => alignSelectedCoverTarget('center-v')}
                    className="p-2 border border-ui-border-strong rounded hover:border-ui-accent hover:text-ui-accent flex justify-center"
                  >
                    <AlignCenterHorizontal className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Bottom Edge"
                    onClick={() => alignSelectedCoverTarget('bottom')}
                    className="p-2 border border-ui-border-strong rounded hover:border-ui-accent hover:text-ui-accent flex justify-center"
                  >
                    <AlignEndHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>
              </section>
            )}

            {/* BACK COVER 12-MONTH THUMBNAIL GRID CONTROLS */}
            {isBackCover && month.thumbnailGrid && (
              <section className="space-y-3 pt-4 border-t border-ui-border">
                <h3 className="text-xs font-semibold text-ui-text">
                  Back Cover Monthly Thumbnails
                </h3>

                <label className="flex items-center justify-between text-xs text-ui-text">
                  <span>Show 12-Month Thumbnails</span>
                  <input
                    type="checkbox"
                    checked={month.thumbnailGrid.visible}
                    onChange={(e) =>
                      onUpdateMonth((prev) =>
                        prev.thumbnailGrid
                          ? { ...prev, thumbnailGrid: { ...prev.thumbnailGrid, visible: e.target.checked } }
                          : prev
                      )
                    }
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-ui-text">
                  <span>Include Date Mini-Grids Below Images</span>
                  <input
                    type="checkbox"
                    checked={month.thumbnailGrid.showMiniDates}
                    onChange={(e) =>
                      onUpdateMonth((prev) =>
                        prev.thumbnailGrid
                          ? { ...prev, thumbnailGrid: { ...prev.thumbnailGrid, showMiniDates: e.target.checked } }
                          : prev
                      )
                    }
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-ui-text">
                  <span>Show Month Names</span>
                  <input
                    type="checkbox"
                    checked={month.thumbnailGrid.showMonthNames}
                    onChange={(e) =>
                      onUpdateMonth((prev) =>
                        prev.thumbnailGrid
                          ? { ...prev, thumbnailGrid: { ...prev.thumbnailGrid, showMonthNames: e.target.checked } }
                          : prev
                      )
                    }
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>

                <div className="grid grid-cols-2 gap-1.5">
                  {([3, 4] as const).map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      onClick={() =>
                        onUpdateMonth((prev) =>
                          prev.thumbnailGrid
                            ? { ...prev, thumbnailGrid: { ...prev.thumbnailGrid, columns: cols } }
                            : prev
                        )
                      }
                      className={`py-1.5 text-xs font-medium rounded border ${
                        month.thumbnailGrid?.columns === cols
                          ? 'border-ui-accent bg-ui-accent/15 text-ui-accent'
                          : 'border-ui-border-strong text-ui-muted'
                      }`}
                    >
                      {cols === 3 ? '3 × 4 Grid' : '4 × 3 Grid'}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* SELECTED COVER ELEMENT EDITOR */}
            {selectedCoverEl && (
              <section className="space-y-3 pt-4 border-t border-ui-border">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-ui-text truncate pr-2">
                    Edit · {selectedCoverEl.label}
                  </h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Bring Forward"
                      onClick={() =>
                        updateSelectedCoverEl((el) => ({ ...el, zIndex: el.zIndex + 1 }))
                      }
                      className="p-1 border border-ui-border-strong rounded hover:bg-ui-hover"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Send Back"
                      onClick={() =>
                        updateSelectedCoverEl((el) => ({ ...el, zIndex: Math.max(0, el.zIndex - 1) }))
                      }
                      className="p-1 border border-ui-border-strong rounded hover:bg-ui-hover"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Duplicate"
                      onClick={() => {
                        if (coverElements.length >= 30) return;
                        const copy: CoverElement = {
                          ...selectedCoverEl,
                          id: `cov_copy_${Date.now().toString(36)}`,
                          label: `${selectedCoverEl.label} Copy`,
                          x: Math.min(85, selectedCoverEl.x + 4),
                          y: Math.min(85, selectedCoverEl.y + 4),
                          zIndex: coverElements.length + 2,
                        };
                        onUpdateMonth((prev) => ({
                          ...prev,
                          coverElements: [...(prev.coverElements ?? []), copy],
                        }));
                        onSelect({ type: 'cover-element', id: copy.id });
                      }}
                      className="p-1 border border-ui-border-strong rounded hover:bg-ui-hover"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {selectedCoverEl.kind === 'text' ? (
                  <div className="space-y-2.5">
                    <label className="block">
                      <span className="text-[11px] text-ui-muted">Text Content</span>
                      <textarea
                        rows={3}
                        maxLength={400}
                        value={selectedCoverEl.text ?? ''}
                        onChange={(e) =>
                          updateSelectedCoverEl((el) => ({ ...el, text: e.target.value }))
                        }
                        className="mt-1 w-full px-2.5 py-1.5 text-xs border border-ui-border-strong rounded focus:outline-none focus:border-ui-accent"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[11px] text-ui-muted">Google Font</span>
                      <select
                        value={selectedCoverEl.fontFamily || effectiveStyle.headingFont}
                        onChange={(e) => {
                          loadGoogleFont(e.target.value);
                          updateSelectedCoverEl((el) => ({ ...el, fontFamily: e.target.value }));
                        }}
                        className="mt-1 w-full px-2.5 py-1.5 text-xs border border-ui-border-strong rounded bg-ui-surface"
                      >
                        {GOOGLE_FONTS.map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.name} ({f.category})
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-ui-muted">Size</span>
                          <span className="font-studio-mono">{selectedCoverEl.fontSizePt ?? 14} pt</span>
                        </div>
                        <input
                          type="range"
                          min={6}
                          max={56}
                          step={0.5}
                          value={selectedCoverEl.fontSizePt ?? 14}
                          onChange={(e) =>
                            updateSelectedCoverEl((el) => ({
                              ...el,
                              fontSizePt: Number(e.target.value),
                            }))
                          }
                          className="w-full studio-slider"
                        />
                      </div>

                      <label className="block">
                        <span className="text-[11px] text-ui-muted">Weight</span>
                        <select
                          value={selectedCoverEl.fontWeight ?? 500}
                          onChange={(e) =>
                            updateSelectedCoverEl((el) => ({
                              ...el,
                              fontWeight: Number(e.target.value),
                            }))
                          }
                          className="mt-1 w-full px-2 py-1 text-xs border border-ui-border-strong rounded bg-ui-surface"
                        >
                          <option value={400}>Regular (400)</option>
                          <option value={500}>Medium (500)</option>
                          <option value={600}>SemiBold (600)</option>
                          <option value={700}>Bold (700)</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      {(['left', 'center', 'right'] as AlignH[]).map((al) => (
                        <button
                          key={al}
                          type="button"
                          onClick={() => updateSelectedCoverEl((el) => ({ ...el, textAlign: al }))}
                          className={`py-1 text-[11px] capitalize rounded border ${
                            (selectedCoverEl.textAlign || 'center') === al
                              ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                              : 'border-ui-border-strong text-ui-muted'
                          }`}
                        >
                          {al}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center justify-between px-2 py-1.5 border border-ui-border rounded bg-ui-subtle text-xs">
                        <span className="text-ui-muted">Text Color</span>
                        <input
                          type="color"
                          value={selectedCoverEl.color || effectiveStyle.textColor}
                          onChange={(e) =>
                            updateSelectedCoverEl((el) => ({ ...el, color: e.target.value }))
                          }
                          className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between px-2 py-1.5 border border-ui-border rounded bg-ui-subtle text-xs">
                        <span className="text-ui-muted">Tracking</span>
                        <input
                          type="number"
                          step={0.02}
                          min={-0.05}
                          max={0.4}
                          value={selectedCoverEl.letterSpacingEm ?? 0}
                          onChange={(e) =>
                            updateSelectedCoverEl((el) => ({
                              ...el,
                              letterSpacingEm: Number(e.target.value) || 0,
                            }))
                          }
                          className="w-12 text-right font-studio-mono bg-transparent focus:outline-none"
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => coverImageReplaceRef.current?.click()}
                      className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Replacement Image</span>
                    </button>

                    <div className="grid grid-cols-3 gap-1.5">
                      {SEASONAL_GALLERY_PHOTOS.map((stock) => (
                        <button
                          key={stock.id}
                          type="button"
                          onClick={() => updateSelectedCoverEl((el) => ({ ...el, src: stock.src }))}
                          className={`aspect-[4/3] rounded-xs overflow-hidden border ${
                            selectedCoverEl.src === stock.src
                              ? 'border-ui-accent ring-2 ring-ui-accent/35'
                              : 'border-ui-border-strong'
                          }`}
                        >
                          <img src={stock.src} alt={stock.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {(['cover', 'contain'] as const).map((fit) => (
                        <button
                          key={fit}
                          type="button"
                          onClick={() => updateSelectedCoverEl((el) => ({ ...el, objectFit: fit }))}
                          className={`py-1.5 text-xs capitalize rounded border ${
                            (selectedCoverEl.objectFit || 'cover') === fit
                              ? 'border-ui-accent bg-ui-accent/15 text-ui-accent font-medium'
                              : 'border-ui-border-strong text-ui-muted'
                          }`}
                        >
                          {fit === 'cover' ? 'Fill Frame' : 'Fit Inside'}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-ui-muted">Corner Radius</span>
                        <span className="font-studio-mono">{selectedCoverEl.borderRadiusMm ?? 0} mm</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={16}
                        step={0.5}
                        value={selectedCoverEl.borderRadiusMm ?? 0}
                        onChange={(e) =>
                          updateSelectedCoverEl((el) => ({
                            ...el,
                            borderRadiusMm: Number(e.target.value),
                          }))
                        }
                        className="w-full studio-slider"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-ui-muted">Opacity</span>
                        <span className="font-studio-mono">{Math.round((selectedCoverEl.opacity ?? 1) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={selectedCoverEl.opacity ?? 1}
                        onChange={(e) =>
                          updateSelectedCoverEl((el) => ({
                            ...el,
                            opacity: Number(e.target.value),
                          }))
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* ================= TAB 1: LAYOUT & FORMAT ================= */}
        {effectiveTab === 'layout' && (
          <>
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-ui-text">Binding & Format</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'spiral-wall', label: 'Spiral Wall' },
                    { id: 'spiral-desk', label: 'Spiral Desk' },
                    { id: 'single-sheet', label: 'Single Sheet' },
                  ] as { id: CalendarFormat; label: string }[]
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        format: fmt.id,
                        showSpiralHoles: fmt.id !== 'single-sheet',
                      }))
                    }
                    className={`px-2 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                      project.format === fmt.id
                        ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                        : 'border-ui-border-strong bg-ui-surface text-ui-text hover:bg-ui-hover'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              {project.format === 'spiral-wall' && (
                <p className="text-[11px] text-ui-muted leading-relaxed">
                  Center-ring duplex flip calendar: each month&apos;s artwork prints on the back of the previous sheet, opening to a full two-page spread with Wire-O rings in the middle.
                </p>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'vertical', label: 'Vertical Portrait' },
                    { id: 'horizontal', label: 'Horizontal Landscape' },
                  ] as { id: Orientation; label: string }[]
                ).map((ori) => (
                  <button
                    key={ori.id}
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({ ...prev, orientation: ori.id }))
                    }
                    className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                      project.orientation === ori.id
                        ? 'border-ui-accent bg-ui-accent/15 text-ui-accent'
                        : 'border-ui-border-strong text-ui-muted hover:text-ui-text'
                    }`}
                  >
                    {ori.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-3 pt-4 border-t border-ui-border">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ui-text">Single Sheet Dimensions</h3>
                <span className="text-[11px] font-studio-mono text-ui-muted">
                  {orientedDims.widthMm.toFixed(1)} × {orientedDims.heightMm.toFixed(1)} mm
                </span>
              </div>

              <select
                value={project.paperSize}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    paperSize: e.target.value as PaperSizeId,
                  }))
                }
                className="w-full px-3 py-2 text-xs bg-ui-surface border border-ui-border-strong rounded focus:outline-none focus:border-ui-accent"
              >
                {(Object.keys(PAPER_SIZES) as PaperSizeId[]).map((id) => (
                  <option key={id} value={id}>
                    {PAPER_SIZES[id].label}
                  </option>
                ))}
              </select>

              {project.paperSize === 'custom' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] text-ui-muted">Width (mm)</span>
                    <input
                      type="number"
                      min={80}
                      max={900}
                      value={project.customWidthMm}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          customWidthMm: Math.max(80, Math.min(900, Number(e.target.value) || 210)),
                        }))
                      }
                      className="mt-1 w-full px-2.5 py-1.5 text-xs font-studio-mono border border-ui-border-strong rounded"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-ui-muted">Height (mm)</span>
                    <input
                      type="number"
                      min={80}
                      max={900}
                      value={project.customHeightMm}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          customHeightMm: Math.max(80, Math.min(900, Number(e.target.value) || 297)),
                        }))
                      }
                      className="mt-1 w-full px-2.5 py-1.5 text-xs font-studio-mono border border-ui-border-strong rounded"
                    />
                  </label>
                </div>
              )}
            </section>

            {!isCoverPage && !isFlipWall && (() => {
              const flexState = inferFlexSplitState(month);
              const splitDirs: Array<{ id: FlexSplitDirection; label: string }> = [
                { id: 'top', label: 'Photo Top' },
                { id: 'left', label: 'Photo Left' },
                { id: 'right', label: 'Photo Right' },
                { id: 'bottom', label: 'Photo Bottom' },
              ];
              return (
                <section className="space-y-3 pt-4 border-t border-ui-border">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-ui-text">Flex Split Layout</h3>
                    <span className="text-[10px] font-studio-mono text-ui-muted">
                      {flexState.photoVisible
                        ? `${Math.round(flexState.photoPct)}% / ${Math.round(100 - flexState.photoPct)}%`
                        : '100% Grid'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {splitDirs.map((d) => {
                      const active = flexState.photoVisible && flexState.direction === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            onUpdateMonth((prev) =>
                              applyFlexSplitToMonth(prev, {
                                direction: d.id,
                                photoVisible: true,
                              })
                            )
                          }
                          className={`px-2.5 py-2 text-left text-xs rounded border transition-colors ${
                            active
                              ? 'border-ui-accent bg-ui-accent/12 text-ui-accent font-medium'
                              : 'border-ui-border-strong text-ui-text hover:bg-ui-hover'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMonth((prev) =>
                        applyFlexSplitToMonth(prev, {
                          photoVisible: false,
                        })
                      )
                    }
                    className={`w-full px-2.5 py-1.5 text-center text-xs rounded border transition-colors ${
                      !flexState.photoVisible
                        ? 'border-ui-accent bg-ui-accent/12 text-ui-accent font-medium'
                        : 'border-ui-border-strong text-ui-muted hover:bg-ui-hover hover:text-ui-text'
                    }`}
                  >
                    Full-Sheet Calendar (No Photo)
                  </button>

                  {flexState.photoVisible && (
                    <div className="space-y-1 pt-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-ui-muted">Artwork Split Ratio</span>
                        <span className="font-studio-mono text-ui-text">
                          {Math.round(flexState.photoPct)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={MIN_PHOTO_PCT}
                        max={MAX_PHOTO_PCT}
                        step={1}
                        value={Math.round(flexState.photoPct)}
                        onChange={(e) =>
                          onUpdateMonth(
                            (prev) =>
                              applyFlexSplitToMonth(prev, {
                                photoPct: Number(e.target.value),
                              }),
                            false
                          )
                        }
                        onPointerUp={() => onUpdateMonth((prev) => ({ ...prev }), true)}
                        className="w-full studio-slider"
                      />
                    </div>
                  )}

                  {flexState.headerVisible && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-ui-muted">Header Band Height</span>
                        <span className="font-studio-mono text-ui-text">
                          {Math.round(flexState.headerPct)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={MIN_HEADER_PCT}
                        max={MAX_HEADER_PCT}
                        step={1}
                        value={Math.round(flexState.headerPct)}
                        onChange={(e) =>
                          onUpdateMonth(
                            (prev) =>
                              applyFlexSplitToMonth(prev, {
                                headerPct: Number(e.target.value),
                              }),
                            false
                          )
                        }
                        onPointerUp={() => onUpdateMonth((prev) => ({ ...prev }), true)}
                        className="w-full studio-slider"
                      />
                    </div>
                  )}

                  <p className="text-[11px] text-ui-muted leading-snug">
                    Drag the divider bars directly on the sheet to resize artwork and auto-reflow the calendar. Double-click any divider to reset.
                  </p>
                </section>
              );
            })()}

            <section className="space-y-3 pt-4 border-t border-ui-border">
              <h3 className="text-xs font-semibold text-ui-text">Prepress Margins & Marks</h3>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-ui-muted">Page Margin</span>
                  <span className="font-studio-mono text-ui-text">{project.marginMm} mm</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={project.marginMm}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({ ...prev, marginMm: Number(e.target.value) }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-ui-muted">Print Bleed</span>
                  <span className="font-studio-mono text-ui-text">{project.bleedMm} mm</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={project.bleedMm}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({ ...prev, bleedMm: Number(e.target.value) }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <label className="flex items-center justify-between text-xs text-ui-text pt-1">
                <span>Show Crop Marks</span>
                <input
                  type="checkbox"
                  checked={project.showCropMarks}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({ ...prev, showCropMarks: e.target.checked }))
                  }
                  className="accent-ui-accent w-4 h-4"
                />
              </label>

              {project.format !== 'single-sheet' && (
                <label className="flex items-center justify-between text-xs text-ui-text">
                  <span>Show Wire-O Spiral Rings</span>
                  <input
                    type="checkbox"
                    checked={project.showSpiralHoles}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({ ...prev, showSpiralHoles: e.target.checked }))
                    }
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>
              )}
            </section>

            {!isCoverPage && (
              <section className="space-y-2.5 pt-4 border-t border-ui-border">
                <h3 className="text-xs font-semibold text-ui-text">Page Blocks</h3>
                <label className="flex items-center justify-between text-xs text-ui-text">
                  <span>Artwork Frame</span>
                  <input
                    type="checkbox"
                    checked={month.photoBlock.visible}
                    onChange={(e) => {
                      const visible = e.target.checked;
                      onUpdateMonth((prev) =>
                        !isFlipWall
                          ? applyFlexSplitToMonth(prev, { photoVisible: visible })
                          : {
                              ...prev,
                              photoBlock: { ...prev.photoBlock, visible },
                            }
                      );
                    }}
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-ui-text">
                  <span>Month Header Block</span>
                  <input
                    type="checkbox"
                    checked={month.headerBlock.visible}
                    onChange={(e) => {
                      const visible = e.target.checked;
                      onUpdateMonth((prev) =>
                        !isFlipWall
                          ? applyFlexSplitToMonth(prev, { headerVisible: visible })
                          : {
                              ...prev,
                              headerBlock: { ...prev.headerBlock, visible },
                            }
                      );
                    }}
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>
                <label className="block pt-1">
                  <span className="text-[11px] text-ui-muted">Header Subtitle</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={month.headerBlock.subtitle}
                    onChange={(e) =>
                      onUpdateMonth((prev) => ({
                        ...prev,
                        headerBlock: { ...prev.headerBlock, subtitle: e.target.value },
                      }))
                    }
                    placeholder="Optional editorial subtitle"
                    className="mt-1 w-full px-2.5 py-1.5 text-xs border border-ui-border-strong rounded focus:outline-none focus:border-ui-accent"
                  />
                </label>
              </section>
            )}
          </>
        )}

        {/* ================= TAB 2: STYLE, FONTS, LINE WIDTHS & ALIGNMENT ================= */}
        {effectiveTab === 'style' && (
          <>
            {project.format !== 'single-sheet' && (
              <section className="space-y-2.5 pb-4 border-b border-ui-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ui-text">Style Scope</span>
                  <span className="text-[11px] text-ui-muted">
                    {isFrontCover
                      ? 'Front Cover'
                      : isBackCover
                      ? 'Back Cover'
                      : MONTH_NAMES[month.monthIndex]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateMonth((prev) => ({ ...prev, useGlobalStyle: true }))}
                    className={`py-1.5 text-xs font-medium rounded border transition-colors ${
                      month.useGlobalStyle
                        ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                        : 'border-ui-border-strong text-ui-muted'
                    }`}
                  >
                    Global Theme
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMonth((prev) => ({
                        ...prev,
                        useGlobalStyle: false,
                        style: prev.useGlobalStyle ? { ...project.globalTheme } : prev.style,
                      }))
                    }
                    className={`py-1.5 text-xs font-medium rounded border transition-colors ${
                      !month.useGlobalStyle
                        ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                        : 'border-ui-border-strong text-ui-muted'
                    }`}
                  >
                    Custom Page
                  </button>
                </div>
                {!month.useGlobalStyle && (
                  <button
                    type="button"
                    onClick={onApplyStyleToAll}
                    className="w-full py-1.5 text-xs font-medium text-ui-accent border border-ui-accent/35 rounded hover:bg-ui-accent/10 transition-colors"
                  >
                    Promote to All Pages
                  </button>
                )}
              </section>
            )}

            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-ui-text">Color Schemes</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {COLOR_PALETTES.map((pal) => (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() =>
                      onUpdateStyle((prev) => ({
                        ...prev,
                        paletteId: pal.id,
                        backgroundColor: pal.backgroundColor,
                        surfaceColor: pal.surfaceColor,
                        textColor: pal.textColor,
                        mutedTextColor: pal.mutedTextColor,
                        accentColor: pal.accentColor,
                        gridLineColor: pal.gridLineColor,
                        weekendBgColor: pal.weekendBgColor,
                        outerBorderColor: pal.outerBorderColor,
                      }))
                    }
                    className={`flex items-center gap-2 px-2 py-1.5 rounded border text-left transition-colors ${
                      effectiveStyle.paletteId === pal.id
                        ? 'border-ui-accent bg-ui-accent/10'
                        : 'border-ui-border-strong hover:bg-ui-hover'
                    }`}
                  >
                    <span className="flex items-center shrink-0 rounded-xs overflow-hidden border border-black/10">
                      <span className="w-3 h-4" style={{ backgroundColor: pal.backgroundColor }} />
                      <span className="w-3 h-4" style={{ backgroundColor: pal.textColor }} />
                      <span className="w-3 h-4" style={{ backgroundColor: pal.accentColor }} />
                    </span>
                    <span className="text-[11px] font-medium text-ui-text truncate">{pal.name}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                {(
                  [
                    { key: 'backgroundColor', label: 'Paper' },
                    { key: 'textColor', label: 'Ink' },
                    { key: 'accentColor', label: 'Accent' },
                    { key: 'gridLineColor', label: 'Grid' },
                    { key: 'weekendBgColor', label: 'Weekend' },
                    { key: 'outerBorderColor', label: 'Frame' },
                  ] as { key: keyof ThemeStyle; label: string }[]
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-1.5 px-2 py-1.5 border border-ui-border rounded bg-ui-subtle cursor-pointer"
                  >
                    <input
                      type="color"
                      value={String(effectiveStyle[item.key])}
                      onChange={(e) =>
                        onUpdateStyle((prev) => ({
                          ...prev,
                          paletteId: 'custom',
                          [item.key]: e.target.value,
                        }))
                      }
                      className="w-4 h-4 rounded-xs border-0 p-0 bg-transparent cursor-pointer"
                    />
                    <span className="text-[11px] text-ui-text">{item.label}</span>
                  </label>
                ))}
              </div>
            </section>

            <section className="space-y-3 pt-4 border-t border-ui-border">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ui-text">Google Fonts</h3>
                <span className="text-[11px] text-ui-muted">{effectiveStyle[fontTarget]}</span>
              </div>

              <div className="grid grid-cols-3 gap-1 p-0.5 bg-ui-muted-bg rounded">
                {(
                  [
                    { id: 'headingFont', label: 'Heading' },
                    { id: 'bodyFont', label: 'Numbers' },
                    { id: 'notesFont', label: 'Notes' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFontTarget(t.id)}
                    className={`py-1 text-[11px] font-medium rounded transition-colors ${
                      fontTarget === t.id ? 'bg-ui-surface text-ui-text' : 'text-ui-muted'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ui-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fontSearch}
                  onChange={(e) => setFontSearch(e.target.value)}
                  placeholder="Search 32 Google Fonts..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-ui-border-strong rounded focus:outline-none focus:border-ui-accent"
                />
              </div>

              <div className="max-h-40 overflow-y-auto studio-scroll border border-ui-border rounded divide-y divide-ui-border">
                {filteredFonts.map((f) => {
                  const isActive = effectiveStyle[fontTarget] === f.name;
                  return (
                    <button
                      key={f.name}
                      type="button"
                      onMouseEnter={() => loadGoogleFont(f.name)}
                      onClick={() => {
                        loadGoogleFont(f.name);
                        onUpdateStyle((prev) => ({ ...prev, [fontTarget]: f.name }));
                      }}
                      className={`w-full px-3 py-1.5 flex items-center justify-between text-left transition-colors ${
                        isActive ? 'bg-ui-accent/15 text-ui-accent' : 'hover:bg-ui-hover text-ui-text'
                      }`}
                    >
                      <span
                        className="text-xs font-medium truncate"
                        style={{ fontFamily: `"${f.name}", sans-serif` }}
                      >
                        {f.name}
                      </span>
                      <span className="text-[10px] text-ui-muted ml-2 shrink-0">{f.category}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-ui-muted">Title Scale</span>
                    <span className="font-studio-mono">{Math.round(effectiveStyle.headingScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.5}
                    step={0.05}
                    value={effectiveStyle.headingScale}
                    onChange={(e) =>
                      onUpdateStyle((prev) => ({ ...prev, headingScale: Number(e.target.value) }))
                    }
                    className="w-full studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-ui-muted">Date Size</span>
                    <span className="font-studio-mono">{effectiveStyle.dateFontSizePt} pt</span>
                  </div>
                  <input
                    type="range"
                    min={7}
                    max={22}
                    step={0.5}
                    value={effectiveStyle.dateFontSizePt}
                    onChange={(e) =>
                      onUpdateStyle((prev) => ({ ...prev, dateFontSizePt: Number(e.target.value) }))
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            </section>

            <section className="space-y-3 pt-4 border-t border-ui-border">
              <h3 className="text-xs font-semibold text-ui-text">Grid Rules & Line Widths</h3>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'full-grid', label: 'Full Grid' },
                    { id: 'horizontal-lines', label: 'Ruled Lines' },
                    { id: 'boxed-cells', label: 'Boxed Cells' },
                    { id: 'minimal', label: 'Borderless' },
                  ] as { id: GridStyle; label: string }[]
                ).map((gs) => (
                  <button
                    key={gs.id}
                    type="button"
                    onClick={() => onUpdateStyle((prev) => ({ ...prev, gridStyle: gs.id }))}
                    className={`py-1.5 text-xs font-medium rounded border transition-colors ${
                      effectiveStyle.gridStyle === gs.id
                        ? 'border-ui-accent bg-ui-accent/15 text-ui-accent'
                        : 'border-ui-border-strong text-ui-muted'
                    }`}
                  >
                    {gs.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-ui-muted">Grid Line Width</span>
                  <span className="font-studio-mono text-ui-text">
                    {effectiveStyle.gridLineWidthPt.toFixed(2)} pt
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.25}
                  value={effectiveStyle.gridLineWidthPt}
                  onChange={(e) =>
                    onUpdateStyle((prev) => ({ ...prev, gridLineWidthPt: Number(e.target.value) }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-ui-muted">Page Frame Border</span>
                  <span className="font-studio-mono text-ui-text">
                    {effectiveStyle.outerBorderWidthPt.toFixed(2)} pt
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={0.25}
                  value={effectiveStyle.outerBorderWidthPt}
                  onChange={(e) =>
                    onUpdateStyle((prev) => ({
                      ...prev,
                      outerBorderWidthPt: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>
            </section>

            {!isCoverPage && (
              <section className="space-y-3 pt-4 border-t border-ui-border">
                <h3 className="text-xs font-semibold text-ui-text">Date Placement Alignment</h3>
                <div className="flex items-start gap-4">
                  <div className="grid grid-cols-3 gap-1 p-1.5 bg-ui-subtle border border-ui-border rounded">
                    {(['top', 'middle', 'bottom'] as AlignV[]).map((v) =>
                      (['left', 'center', 'right'] as AlignH[]).map((h) => {
                        const active = effectiveStyle.dateAlignV === v && effectiveStyle.dateAlignH === h;
                        return (
                          <button
                            key={`${v}-${h}`}
                            type="button"
                            title={`Align ${v} ${h}`}
                            onClick={() =>
                              onUpdateStyle((prev) => ({ ...prev, dateAlignH: h, dateAlignV: v }))
                            }
                            className={`w-7 h-7 rounded-xs flex items-center justify-center transition-colors ${
                              active
                                ? 'bg-ui-accent text-ui-accent-fg'
                                : 'bg-ui-surface border border-ui-border-strong text-ui-muted hover:border-ui-accent'
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="flex-1 space-y-2">
                    <div>
                      <span className="text-[11px] text-ui-muted block mb-1">Header Alignment</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['left', 'center', 'right'] as AlignH[]).map((al) => (
                          <button
                            key={al}
                            type="button"
                            onClick={() => onUpdateStyle((prev) => ({ ...prev, headerAlign: al }))}
                            className={`py-1 text-[11px] capitalize rounded border ${
                              effectiveStyle.headerAlign === al
                                ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                                : 'border-ui-border-strong text-ui-muted'
                            }`}
                          >
                            {al}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-[11px] text-ui-muted block mb-1">Weekday Style</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'short', label: 'Sun' },
                            { id: 'full', label: 'Sunday' },
                            { id: 'narrow', label: 'S' },
                          ] as { id: WeekdayFormat; label: string }[]
                        ).map((wf) => (
                          <button
                            key={wf.id}
                            type="button"
                            onClick={() =>
                              onUpdateMonth((prev) => ({
                                ...prev,
                                gridBlock: { ...prev.gridBlock, weekdayFormat: wf.id },
                              }))
                            }
                            className={`py-1 text-[11px] rounded border ${
                              month.gridBlock.weekdayFormat === wf.id
                                ? 'border-ui-accent bg-ui-accent/15 text-ui-accent font-medium'
                                : 'border-ui-border-strong text-ui-muted'
                            }`}
                          >
                            {wf.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <label className="block">
                    <span className="text-[11px] text-ui-muted">Week Starts</span>
                    <select
                      value={project.weekStart}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          weekStart: e.target.value as 'sunday' | 'monday',
                        }))
                      }
                      className="mt-1 w-full px-2 py-1.5 text-xs border border-ui-border-strong rounded bg-ui-surface"
                    >
                      <option value="sunday">Sunday</option>
                      <option value="monday">Monday</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-ui-muted">Holidays Region</span>
                    <select
                      value={project.holidayRegion}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          holidayRegion: e.target.value as HolidayRegion,
                        }))
                      }
                      className="mt-1 w-full px-2 py-1.5 text-xs border border-ui-border-strong rounded bg-ui-surface"
                    >
                      <option value="US">United States</option>
                      <option value="UK">United Kingdom</option>
                      <option value="CA">Canada</option>
                      <option value="AU">Australia</option>
                      <option value="INTL">International</option>
                      <option value="NONE">No Holidays</option>
                    </select>
                  </label>
                </div>

                <label className="flex items-center justify-between text-xs text-ui-text pt-1">
                  <span>Display Holidays on Grid</span>
                  <input
                    type="checkbox"
                    checked={month.gridBlock.showHolidays}
                    onChange={(e) =>
                      onUpdateMonth((prev) => ({
                        ...prev,
                        gridBlock: { ...prev.gridBlock, showHolidays: e.target.checked },
                      }))
                    }
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-ui-text">
                  <span>Show ISO Week Numbers</span>
                  <input
                    type="checkbox"
                    checked={month.gridBlock.showWeekNumbers}
                    onChange={(e) =>
                      onUpdateMonth((prev) => ({
                        ...prev,
                        gridBlock: { ...prev.gridBlock, showWeekNumbers: e.target.checked },
                      }))
                    }
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>
              </section>
            )}
          </>
        )}

        {/* ================= TAB 3: PHOTO, CROPPING & POST-PROCESSING ================= */}
        {effectiveTab === 'photo' && !isCoverPage && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ui-text">Month Artwork</h3>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover transition-colors"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload Photo</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {SEASONAL_GALLERY_PHOTOS.map((stock) => (
                  <button
                    key={stock.id}
                    type="button"
                    onClick={() =>
                      onUpdateMonth((prev) => ({
                        ...prev,
                        photoBlock: {
                          ...prev.photoBlock,
                          src: stock.src,
                          visible: true,
                          cropX: 50,
                          cropY: 50,
                          zoom: 1,
                        },
                      }))
                    }
                    title={`${stock.label} (${stock.season})`}
                    className={`aspect-[4/3] rounded-xs overflow-hidden border transition-all ${
                      month.photoBlock.src === stock.src
                        ? 'border-ui-accent ring-2 ring-ui-accent/35'
                        : 'border-ui-border-strong opacity-85 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={stock.src}
                      alt={stock.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>

              <label className="block">
                <span className="text-[11px] text-ui-muted">Photo Caption</span>
                <input
                  type="text"
                  maxLength={140}
                  value={month.photoBlock.caption}
                  onChange={(e) =>
                    onUpdateMonth((prev) => ({
                      ...prev,
                      photoBlock: { ...prev.photoBlock, caption: e.target.value },
                    }))
                  }
                  placeholder="Optional caption below photo"
                  className="mt-1 w-full px-2.5 py-1.5 text-xs border border-ui-border-strong rounded focus:outline-none focus:border-ui-accent"
                />
              </label>
            </section>

            <section className="space-y-3 pt-4 border-t border-ui-border">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ui-text">Crop & Framing</h3>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMonth((prev) => ({
                      ...prev,
                      photoBlock: {
                        ...prev.photoBlock,
                        cropX: 50,
                        cropY: 50,
                        zoom: 1,
                        borderRadiusMm: 0,
                      },
                    }))
                  }
                  className="flex items-center gap-1 text-[11px] text-ui-muted hover:text-ui-text"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-ui-muted">Crop Zoom</span>
                    <span className="font-studio-mono">{Math.round(month.photoBlock.zoom * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={2.5}
                    step={0.02}
                    value={month.photoBlock.zoom}
                    onChange={(e) =>
                      onUpdateMonth((prev) => ({
                        ...prev,
                        photoBlock: { ...prev.photoBlock, zoom: Number(e.target.value) },
                      }))
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-ui-muted">Pan X</span>
                      <span className="font-studio-mono">{month.photoBlock.cropX}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={month.photoBlock.cropX}
                      onChange={(e) =>
                        onUpdateMonth((prev) => ({
                          ...prev,
                          photoBlock: { ...prev.photoBlock, cropX: Number(e.target.value) },
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-ui-muted">Pan Y</span>
                      <span className="font-studio-mono">{month.photoBlock.cropY}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={month.photoBlock.cropY}
                      onChange={(e) =>
                        onUpdateMonth((prev) => ({
                          ...prev,
                          photoBlock: { ...prev.photoBlock, cropY: Number(e.target.value) },
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-ui-muted">Corner Radius</span>
                    <span className="font-studio-mono">{month.photoBlock.borderRadiusMm} mm</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    step={0.5}
                    value={month.photoBlock.borderRadiusMm}
                    onChange={(e) =>
                      onUpdateMonth((prev) => ({
                        ...prev,
                        photoBlock: { ...prev.photoBlock, borderRadiusMm: Number(e.target.value) },
                      }))
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            </section>

            <section className="space-y-3 pt-4 border-t border-ui-border">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ui-text">Color Grading & Effects</h3>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMonth((prev) => ({
                      ...prev,
                      photoBlock: { ...prev.photoBlock, effects: { ...DEFAULT_IMAGE_EFFECTS } },
                    }))
                  }
                  className="text-[11px] text-ui-muted hover:text-ui-text"
                >
                  Reset
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {IMAGE_FILTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateMonth((prev) => ({
                        ...prev,
                        photoBlock: { ...prev.photoBlock, effects: { ...preset.effects } },
                      }))
                    }
                    className="px-2 py-1.5 text-[11px] font-medium border border-ui-border-strong rounded hover:border-ui-accent hover:text-ui-accent transition-colors truncate"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 pt-1">
                {(
                  [
                    { key: 'brightness', label: 'Brightness', min: 50, max: 150, unit: '%' },
                    { key: 'contrast', label: 'Contrast', min: 50, max: 150, unit: '%' },
                    { key: 'saturate', label: 'Saturation', min: 0, max: 200, unit: '%' },
                    { key: 'grayscale', label: 'Monochrome', min: 0, max: 100, unit: '%' },
                    { key: 'sepia', label: 'Warmth / Sepia', min: 0, max: 100, unit: '%' },
                    { key: 'hueRotate', label: 'Hue Shift', min: -180, max: 180, unit: '°' },
                    { key: 'blur', label: 'Softness', min: 0, max: 5, step: 0.2, unit: 'px' },
                  ] as const
                ).map((ctrl) => (
                  <div key={ctrl.key} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-ui-muted">{ctrl.label}</span>
                      <span className="font-studio-mono text-ui-text">
                        {month.photoBlock.effects[ctrl.key]}
                        {ctrl.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={'step' in ctrl ? ctrl.step : 1}
                      value={month.photoBlock.effects[ctrl.key]}
                      onChange={(e) =>
                        onUpdateMonth((prev) => ({
                          ...prev,
                          photoBlock: {
                            ...prev.photoBlock,
                            effects: {
                              ...prev.photoBlock.effects,
                              [ctrl.key]: Number(e.target.value),
                            },
                          },
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* ================= TAB 4: TRANSPARENT PNGs & BORDER ORNAMENTS ================= */}
        {effectiveTab === 'ornaments' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ui-text">Transparent PNG Overlays</h3>
                <button
                  type="button"
                  onClick={() => ornamentInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover transition-colors"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload PNG</span>
                </button>
              </div>
              <p className="text-[11px] text-ui-muted leading-relaxed">
                Upload transparent PNGs or pick scalable vector border ornaments below. Drag, resize, and rotate freely around the page border.
              </p>

              <div className="grid grid-cols-4 gap-1.5">
                {ORNAMENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.name}
                    onClick={() =>
                      handleAddPresetOrnament(preset.id, preset.name, preset.defaultColor)
                    }
                    className="aspect-square p-2 rounded border border-ui-border bg-ui-subtle hover:border-ui-accent hover:bg-ui-surface transition-colors flex items-center justify-center"
                  >
                    <img
                      src={buildOrnamentDataUrl(preset.id, effectiveStyle.accentColor)}
                      alt={preset.name}
                      className="w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2 pt-4 border-t border-ui-border">
              <h3 className="text-xs font-semibold text-ui-text">
                Placed Layers ({month.ornaments.length}/20)
              </h3>

              {month.ornaments.length === 0 ? (
                <div className="p-4 text-center border border-dashed border-ui-border-strong rounded text-xs text-ui-muted">
                  No PNG overlays on this page yet. Upload a transparent PNG or click an ornament above.
                </div>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto studio-scroll">
                  {month.ornaments.map((orn) => {
                    const isActive = selectedOrnament?.id === orn.id;
                    return (
                      <div
                        key={orn.id}
                        onClick={() => onSelect({ type: 'ornament', id: orn.id })}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded border cursor-pointer ${
                          isActive
                            ? 'border-ui-accent bg-ui-accent/10'
                            : 'border-ui-border hover:bg-ui-hover'
                        }`}
                      >
                        <img
                          src={orn.src}
                          alt={orn.name}
                          className="w-6 h-6 object-contain bg-ui-hover rounded-xs p-0.5 shrink-0"
                        />
                        <span className="text-xs font-medium text-ui-text truncate flex-1">
                          {orn.name}
                        </span>
                        <span className="text-[10px] font-studio-mono text-ui-muted">
                          {orn.rotation}°
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateMonth((prev) => ({
                              ...prev,
                              ornaments: prev.ornaments.filter((o) => o.id !== orn.id),
                            }));
                            if (selected.type === 'ornament' && selected.id === orn.id) {
                              onSelect({ type: 'none' });
                            }
                          }}
                          className="p-1 text-ui-muted hover:text-[#DC2626]"
                          title="Delete overlay"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {selectedOrnament && (
              <section className="space-y-3 pt-4 border-t border-ui-border">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-ui-text truncate pr-2">
                    Transform · {selectedOrnament.name}
                  </h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Duplicate overlay"
                      onClick={() => {
                        if (month.ornaments.length >= 20) return;
                        const copy: BorderOrnament = {
                          ...selectedOrnament,
                          id: `orn_${Date.now().toString(36)}`,
                          x: Math.min(92, selectedOrnament.x + 6),
                          y: Math.min(92, selectedOrnament.y + 6),
                          zIndex: month.ornaments.length + 1,
                        };
                        onUpdateMonth((prev) => ({ ...prev, ornaments: [...prev.ornaments, copy] }));
                        onSelect({ type: 'ornament', id: copy.id });
                      }}
                      className="p-1.5 border border-ui-border-strong rounded hover:bg-ui-subtle"
                    >
                      <Copy className="w-3.5 h-3.5 text-ui-text" />
                    </button>
                    <button
                      type="button"
                      title="Flip Horizontal"
                      onClick={() => updateSelectedOrnament((o) => ({ ...o, flipX: !o.flipX }))}
                      className={`p-1.5 border rounded ${
                        selectedOrnament.flipX
                          ? 'border-ui-accent bg-ui-accent/15 text-ui-accent'
                          : 'border-ui-border-strong text-ui-text'
                      }`}
                    >
                      <FlipHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Flip Vertical"
                      onClick={() => updateSelectedOrnament((o) => ({ ...o, flipY: !o.flipY }))}
                      className={`p-1.5 border rounded ${
                        selectedOrnament.flipY
                          ? 'border-ui-accent bg-ui-accent/15 text-ui-accent'
                          : 'border-ui-border-strong text-ui-text'
                      }`}
                    >
                      <FlipVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isFlipWall && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'photo', label: 'Top Artwork Side' },
                        { id: 'dates', label: 'Bottom Dates Side' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updateSelectedOrnament((o) => ({ ...o, side: s.id }))}
                        className={`py-1.5 text-[11px] font-medium rounded border ${
                          (selectedOrnament.side || 'dates') === s.id
                            ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                            : 'border-ui-border-strong text-ui-muted'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-ui-muted">Scale Width</span>
                      <span className="font-studio-mono">{selectedOrnament.width.toFixed(1)}%</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={65}
                      step={0.5}
                      value={selectedOrnament.width}
                      onChange={(e) => {
                        const nw = Number(e.target.value);
                        const ratio = selectedOrnament.height / Math.max(1, selectedOrnament.width);
                        updateSelectedOrnament((o) => ({
                          ...o,
                          width: nw,
                          height: Math.round(nw * ratio * 10) / 10,
                        }));
                      }}
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-ui-muted">Rotation</span>
                      <span className="font-studio-mono">{selectedOrnament.rotation}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={selectedOrnament.rotation}
                      onChange={(e) =>
                        updateSelectedOrnament((o) => ({ ...o, rotation: Number(e.target.value) }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-ui-muted">Opacity</span>
                      <span className="font-studio-mono">{Math.round(selectedOrnament.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={selectedOrnament.opacity}
                      onChange={(e) =>
                        updateSelectedOrnament((o) => ({ ...o, opacity: Number(e.target.value) }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  {selectedOrnament.isVectorPreset && selectedOrnament.presetId && (
                    <label className="flex items-center justify-between pt-1 text-xs">
                      <span className="text-ui-muted">Vector Ink Color</span>
                      <input
                        type="color"
                        value={selectedOrnament.tintColor || effectiveStyle.accentColor}
                        onChange={(e) => {
                          const newColor = e.target.value;
                          updateSelectedOrnament((o) => ({
                            ...o,
                            tintColor: newColor,
                            src: buildOrnamentDataUrl(o.presetId!, newColor),
                          }));
                        }}
                        className="w-7 h-6 border border-ui-border-strong rounded cursor-pointer"
                      />
                    </label>
                  )}

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => updateSelectedOrnament((o) => ({ ...o, zIndex: o.zIndex + 1 }))}
                      className="flex-1 flex items-center justify-center gap-1 py-1.5 text-xs border border-ui-border-strong rounded hover:bg-ui-hover"
                    >
                      <ArrowUp className="w-3 h-3" />
                      <span>Bring Forward</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedOrnament((o) => ({ ...o, zIndex: Math.max(0, o.zIndex - 1) }))
                      }
                      className="flex-1 flex items-center justify-center gap-1 py-1.5 text-xs border border-ui-border-strong rounded hover:bg-ui-hover"
                    >
                      <ArrowDown className="w-3 h-3" />
                      <span>Send Back</span>
                    </button>
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        {/* ================= TAB 5: MULTI-FIELD DATE CELL EVENTS, HOLIDAYS & PHOTOS ================= */}
        {effectiveTab === 'cell' && !isCoverPage && (
          <>
            {project.format === 'single-sheet' ? (
              <div className="p-4 border border-ui-border rounded bg-ui-subtle text-xs text-ui-muted leading-relaxed">
                Individual date cell event fields and occasion photos are editable in Spiral Wall or Spiral Desk monthly views.
              </div>
            ) : (
              <>
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-ui-text">
                      {MONTH_NAMES[month.monthIndex]} {safeCellDay}, {project.year}
                    </h3>
                    <select
                      value={safeCellDay}
                      onChange={(e) => {
                        const d = Number(e.target.value);
                        setActiveCellDay(d);
                        onSelect({ type: 'cell', day: d, monthIndex: month.monthIndex });
                      }}
                      className="px-2 py-1 text-xs font-studio-mono border border-ui-border-strong rounded bg-ui-surface"
                    >
                      {Array.from({ length: daysInActiveMonth }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          Day {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  {dayAutoHolidays.length > 0 && (
                    <div className="text-xs text-ui-accent bg-ui-accent/10 px-2.5 py-1.5 rounded border border-ui-accent/20">
                      Built-in Holiday: {dayAutoHolidays.map((h) => h.name).join(' · ')}
                    </div>
                  )}

                  {/* Add Custom Event / Holiday Fields to This Date */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-ui-text">
                        Custom Events & Holidays ({cellEvents.length}/6)
                      </span>
                    </div>

                    <div className="space-y-1.5 p-2.5 bg-ui-subtle border border-ui-border rounded">
                      <input
                        type="text"
                        maxLength={44}
                        value={newEventTitle}
                        onChange={(e) => setNewEventTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCellEventField();
                          }
                        }}
                        placeholder="Add birthday, holiday, or event..."
                        className="w-full px-2.5 py-1.5 text-xs bg-ui-surface border border-ui-border-strong rounded focus:outline-none focus:border-ui-accent"
                      />
                      <div className="flex items-center gap-1.5">
                        <select
                          value={newEventKind}
                          onChange={(e) => setNewEventKind(e.target.value as CellEventItem['kind'])}
                          className="flex-1 px-2 py-1 text-[11px] bg-ui-surface border border-ui-border-strong rounded"
                        >
                          <option value="event">Special Event</option>
                          <option value="holiday">Custom Holiday</option>
                          <option value="birthday">Birthday / Anniversary</option>
                          <option value="reminder">Reminder</option>
                        </select>
                        <input
                          type="color"
                          value={newEventColor}
                          onChange={(e) => setNewEventColor(e.target.value)}
                          title="Event text color"
                          className="w-7 h-7 border border-ui-border-strong rounded bg-ui-surface cursor-pointer"
                        />
                        <button
                          type="button"
                          disabled={!newEventTitle.trim() || cellEvents.length >= 6}
                          onClick={handleAddCellEventField}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>

                    {/* Editable list of fields added to this date */}
                    {cellEvents.length > 0 && (
                      <div className="space-y-1.5">
                        {cellEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center gap-1.5 p-1.5 bg-ui-surface border border-ui-border rounded"
                          >
                            <input
                              type="color"
                              value={ev.color || effectiveStyle.accentColor}
                              onChange={(e) =>
                                onUpdateMonth((prev) => {
                                  const curr = prev.cellEntries[cellKey];
                                  if (!curr) return prev;
                                  return {
                                    ...prev,
                                    cellEntries: {
                                      ...prev.cellEntries,
                                      [cellKey]: {
                                        ...curr,
                                        events: (curr.events ?? []).map((item) =>
                                          item.id === ev.id
                                            ? { ...item, color: e.target.value }
                                            : item
                                        ),
                                      },
                                    },
                                  };
                                })
                              }
                              className="w-5 h-5 border-0 bg-transparent cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              maxLength={44}
                              value={ev.title}
                              onChange={(e) =>
                                onUpdateMonth((prev) => {
                                  const curr = prev.cellEntries[cellKey];
                                  if (!curr) return prev;
                                  return {
                                    ...prev,
                                    cellEntries: {
                                      ...prev.cellEntries,
                                      [cellKey]: {
                                        ...curr,
                                        events: (curr.events ?? []).map((item) =>
                                          item.id === ev.id
                                            ? { ...item, title: e.target.value }
                                            : item
                                        ),
                                      },
                                    },
                                  };
                                })
                              }
                              className="flex-1 text-xs text-ui-text bg-transparent focus:outline-none min-w-0"
                            />
                            <span className="text-[10px] text-ui-muted capitalize shrink-0">
                              {ev.kind}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateMonth((prev) => {
                                  const curr = prev.cellEntries[cellKey];
                                  if (!curr) return prev;
                                  return {
                                    ...prev,
                                    cellEntries: {
                                      ...prev.cellEntries,
                                      [cellKey]: {
                                        ...curr,
                                        events: (curr.events ?? []).filter((x) => x.id !== ev.id),
                                      },
                                    },
                                  };
                                })
                              }
                              className="p-0.5 text-ui-muted hover:text-[#DC2626]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* Date Cell Image / Photo */}
                <section className="space-y-2.5 pt-4 border-t border-ui-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ui-text">Date Cell Photo / Icon</span>
                    <button
                      type="button"
                      onClick={() => cellImageInputRef.current?.click()}
                      className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover"
                    >
                      <ImageIcon className="w-3 h-3" />
                      <span>{currentCellEntry?.imageSrc ? 'Replace' : 'Add Image'}</span>
                    </button>
                  </div>

                  {currentCellEntry?.imageSrc && (
                    <div className="space-y-2.5 p-2.5 bg-ui-subtle border border-ui-border rounded">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={currentCellEntry.imageSrc}
                          alt={`Day ${safeCellDay}`}
                          className="w-12 h-12 object-cover rounded border border-ui-border-strong bg-ui-surface"
                        />
                        <div className="flex-1 space-y-1.5">
                          <div className="grid grid-cols-2 gap-1">
                            {(['badge', 'cover'] as const).map((fit) => (
                              <button
                                key={fit}
                                type="button"
                                onClick={() =>
                                  onUpdateMonth((prev) => ({
                                    ...prev,
                                    cellEntries: {
                                      ...prev.cellEntries,
                                      [cellKey]: { ...prev.cellEntries[cellKey], imageFit: fit },
                                    },
                                  }))
                                }
                                className={`py-1 text-[11px] rounded border ${
                                  currentCellEntry.imageFit === fit
                                    ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                                    : 'border-ui-border-strong bg-ui-surface text-ui-muted'
                                }`}
                              >
                                {fit === 'badge' ? 'Sticker' : 'Fill Cell'}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMonth((prev) => {
                                const next = { ...prev.cellEntries[cellKey] };
                                delete next.imageSrc;
                                return {
                                  ...prev,
                                  cellEntries: { ...prev.cellEntries, [cellKey]: next },
                                };
                              })
                            }
                            className="text-[11px] text-[#DC2626] hover:underline"
                          >
                            Remove Image
                          </button>
                        </div>
                      </div>

                      {currentCellEntry.imageFit === 'badge' && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-ui-muted">Image Scale</span>
                            <span className="font-studio-mono">
                              {Math.round((currentCellEntry.imageScale ?? 0.85) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.35}
                            max={1.2}
                            step={0.05}
                            value={currentCellEntry.imageScale ?? 0.85}
                            onChange={(e) =>
                              onUpdateMonth((prev) => ({
                                ...prev,
                                cellEntries: {
                                  ...prev.cellEntries,
                                  [cellKey]: {
                                    ...prev.cellEntries[cellKey],
                                    imageScale: Number(e.target.value),
                                  },
                                },
                              }))
                            }
                            className="w-full studio-slider"
                          />
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-ui-muted">Image Opacity</span>
                          <span className="font-studio-mono">
                            {Math.round((currentCellEntry.imageOpacity ?? 0.95) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={currentCellEntry.imageOpacity ?? 0.95}
                          onChange={(e) =>
                            onUpdateMonth((prev) => ({
                              ...prev,
                              cellEntries: {
                                ...prev.cellEntries,
                                [cellKey]: {
                                  ...prev.cellEntries[cellKey],
                                  imageOpacity: Number(e.target.value),
                                },
                              },
                            }))
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-ui-muted">Day Number Accent</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={currentCellEntry?.accentColor || effectiveStyle.accentColor}
                        onChange={(e) =>
                          onUpdateMonth((prev) => {
                            const existing = prev.cellEntries[cellKey] || {
                              day: safeCellDay,
                              label: '',
                              events: [],
                              imageFit: 'badge' as const,
                              imageScale: 0.85,
                              imageOpacity: 0.95,
                            };
                            return {
                              ...prev,
                              cellEntries: {
                                ...prev.cellEntries,
                                [cellKey]: { ...existing, accentColor: e.target.value },
                              },
                            };
                          })
                        }
                        className="w-7 h-6 border border-ui-border-strong rounded cursor-pointer"
                      />
                      {currentCellEntry && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMonth((prev) => {
                              const next = { ...prev.cellEntries };
                              delete next[cellKey];
                              return { ...prev, cellEntries: next };
                            })
                          }
                          className="text-[11px] text-[#DC2626] hover:underline"
                        >
                          Clear Day
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
