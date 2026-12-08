import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from './firebase/config';
import {
  CloudProjectSummary,
  deleteProjectFromCloud,
  listUserProjects,
  loadProjectWithMonths,
  saveProjectToCloud,
  upsertUserProfile,
} from './firebase/projectService';
import {
  CalendarProject,
  InspectorTab,
  MonthLayout,
  PAGE_BACK_COVER,
  PAGE_FRONT_COVER,
  PAGE_SINGLE_SHEET,
  SelectedElement,
  SpiralWallViewMode,
  ThemeStyle,
} from './types/calendar';
import {
  createStarterProject,
  ensureProjectPages,
  LAYOUT_PRESETS,
  loadGoogleFont,
} from './data/presets';
import { getOrientedPaperDimensions } from './utils/calendarMath';
import { applyFlexSplitToMonth } from './utils/flexLayout';
import { CalendarCanvas } from './components/CalendarCanvas';
import { LeftMonthRail } from './components/LeftMonthRail';
import { RightInspector } from './components/RightInspector';
import { ExportPdfModal } from './components/ExportPdfModal';
import { CloudProjectsModal } from './components/CloudProjectsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { UiThemePicker } from './components/UiThemePicker';
import {
  applyUiThemeToDocument,
  loadSavedUiTheme,
  saveUiTheme,
  UiThemeConfig,
} from './utils/uiTheme';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Grid,
  Minus,
  Plus,
  Redo2,
  Undo2,
} from 'lucide-react';

const LOCAL_DRAFT_KEY = 'foliopress_local_project_v1';

function loadInitialProject(): CalendarProject {
  try {
    const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CalendarProject;
      if (parsed && parsed.id && parsed.months && parsed.globalTheme) {
        return ensureProjectPages(parsed);
      }
    }
  } catch {
    // fallback to starter
  }
  return createStarterProject(2027, '2027 Archival Wall Calendar');
}

function StudioWorkspace() {
  const [project, setProject] = useState<CalendarProject>(() => loadInitialProject());
  const [activeMonthIndex, setActiveMonthIndex] = useState<number>(0);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('layout');
  const [spiralViewMode, setSpiralViewMode] = useState<SpiralWallViewMode>('spread');
  const [selected, setSelected] = useState<SelectedElement>({ type: 'none' });
  const [zoom, setZoom] = useState<number>(1);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [showCloudModal, setShowCloudModal] = useState<boolean>(false);
  const [uiTheme, setUiTheme] = useState<UiThemeConfig>(() => loadSavedUiTheme());

  useEffect(() => {
    applyUiThemeToDocument(uiTheme);
    saveUiTheme(uiTheme);
  }, [uiTheme]);

  // Undo / Redo history
  const [past, setPast] = useState<CalendarProject[]>([]);
  const [future, setFuture] = useState<CalendarProject[]>([]);

  // Firebase Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudProjects, setCloudProjects] = useState<CloudProjectSummary[]>([]);
  const [loadingCloudList, setLoadingCloudList] = useState(false);
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const dirtyMonthsRef = useRef<Set<number>>(new Set());
  const autoSaveTimerRef = useRef<number | null>(null);
  const skipNextAutoSaveRef = useRef<boolean>(true);

  const resolvedMonthIndex =
    project.format === 'single-sheet' ? PAGE_SINGLE_SHEET : activeMonthIndex;
  const activeMonth: MonthLayout = project.months[resolvedMonthIndex] ?? project.months[0];
  const effectiveStyle: ThemeStyle = activeMonth.useGlobalStyle
    ? project.globalTheme
    : activeMonth.style;

  // Ensure active Google Fonts are loaded
  useEffect(() => {
    loadGoogleFont(effectiveStyle.headingFont);
    loadGoogleFont(effectiveStyle.bodyFont);
    loadGoogleFont(effectiveStyle.notesFont);
  }, [effectiveStyle.headingFont, effectiveStyle.bodyFont, effectiveStyle.notesFont]);

  // Persist local draft quietly for offline resilience
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(project));
      } catch {
        // localStorage quota exceeded when many large uploads; cloud sync still works
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [project]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        setLoadingCloudList(true);
        try {
          await upsertUserProfile(u.uid, u.displayName || u.email || 'Studio User');
          const list = await listUserProjects(u.uid);
          setCloudProjects(list);
          setSyncError(null);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Unable to reach cloud library.');
        } finally {
          setLoadingCloudList(false);
        }
      } else {
        setCloudProjects([]);
      }
    });
    return unsub;
  }, []);

  // Debounced cloud sync (>= 2.5s after edits, never on pointer drag)
  useEffect(() => {
    if (!authReady || !user) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = window.setTimeout(async () => {
      setSyncState('saving');
      setSyncError(null);
      try {
        const dirty = Array.from(dirtyMonthsRef.current);
        await saveProjectToCloud(project, dirty.length > 0 ? dirty : [resolvedMonthIndex]);
        dirtyMonthsRef.current.clear();
        setSyncState('saved');
        const list = await listUserProjects(user.uid);
        setCloudProjects(list);
      } catch (err) {
        setSyncState('error');
        setSyncError(err instanceof Error ? err.message : 'Cloud sync failed.');
      }
    }, 2800);

    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [authReady, user, project, resolvedMonthIndex]);

  const commitProjectChange = useCallback(
    (updater: (prev: CalendarProject) => CalendarProject, pushHistory = true) => {
      setProject((prev) => {
        const next = updater(prev);
        if (pushHistory) {
          setPast((h) => [...h.slice(-24), prev]);
          setFuture([]);
        }
        return { ...next, updatedAt: Date.now() };
      });
    },
    []
  );

  const handleUpdateProject = useCallback(
    (updater: (prev: CalendarProject) => CalendarProject) => {
      commitProjectChange((prev) => {
        let next = updater(prev);

        // Keep Front Cover year text synchronized when the user changes the calendar year
        if (next.year !== prev.year && next.months[PAGE_FRONT_COVER]?.coverElements) {
          const fc = next.months[PAGE_FRONT_COVER];
          const updatedCoverElements = (fc.coverElements ?? []).map((el) =>
            el.role === 'year' ? { ...el, text: String(next.year) } : el
          );
          next = {
            ...next,
            months: {
              ...next.months,
              [PAGE_FRONT_COVER]: { ...fc, coverElements: updatedCoverElements },
            },
          };
          dirtyMonthsRef.current.add(PAGE_FRONT_COVER);
        }

        // Adapt month preset geometry seamlessly when orientation or format switches
        if (next.orientation !== prev.orientation || next.format !== prev.format) {
          const updatedMonths: Record<number, MonthLayout> = { ...next.months };

          if (next.format === 'spiral-wall') {
            // Center-ring flip wall calendar: full-bleed artwork on top leaf, full header + grid on bottom leaf
            for (let mIdx = 0; mIdx < 12; mIdx++) {
              const m = updatedMonths[mIdx];
              if (!m) continue;
              updatedMonths[mIdx] = {
                ...m,
                layoutPreset: 'editorial-top',
                photoBlock: { ...m.photoBlock, visible: true, x: 0, y: 0, w: 100, h: 94 },
                headerBlock: { ...m.headerBlock, visible: true, x: 0, y: 0, w: 100, h: 12 },
                gridBlock: { ...m.gridBlock, x: 0, y: 14, w: 100, h: 86 },
              };
              dirtyMonthsRef.current.add(mIdx);
            }
            return { ...next, months: updatedMonths };
          }

          const targets =
            next.format === 'single-sheet'
              ? [PAGE_SINGLE_SHEET]
              : Array.from({ length: 12 }, (_, i) => i);
          const direction = next.orientation === 'horizontal' ? 'left' : 'top';
          const photoPct =
            next.format === 'single-sheet'
              ? next.orientation === 'horizontal'
                ? 30
                : 24
              : 46;
          const headerPct = next.format === 'single-sheet' ? 10 : 14;

          for (const mIdx of targets) {
            const m = updatedMonths[mIdx];
            if (!m) continue;
            updatedMonths[mIdx] = applyFlexSplitToMonth(m, {
              direction,
              photoPct,
              headerPct,
              photoVisible: true,
              headerVisible: true,
            });
            dirtyMonthsRef.current.add(mIdx);
          }
          return { ...next, months: updatedMonths };
        }
        return next;
      }, true);
    },
    [commitProjectChange]
  );

  // Switch away from cover tab automatically if user switches to single-sheet format
  useEffect(() => {
    if (project.format === 'single-sheet' && inspectorTab === 'cover') {
      setInspectorTab('layout');
    }
  }, [project.format, inspectorTab]);

  const handleUpdateMonth = useCallback(
    (updater: (prev: MonthLayout) => MonthLayout, commitHistory = true) => {
      dirtyMonthsRef.current.add(resolvedMonthIndex);
      commitProjectChange(
        (prev) => {
          const current = prev.months[resolvedMonthIndex];
          if (!current) return prev;
          return {
            ...prev,
            months: {
              ...prev.months,
              [resolvedMonthIndex]: updater(current),
            },
          };
        },
        commitHistory
      );
    },
    [commitProjectChange, resolvedMonthIndex]
  );

  const handleUpdateStyle = useCallback(
    (updater: (prev: ThemeStyle) => ThemeStyle) => {
      if (activeMonth.useGlobalStyle) {
        commitProjectChange(
          (prev) => ({ ...prev, globalTheme: updater(prev.globalTheme) }),
          true
        );
      } else {
        handleUpdateMonth((prev) => ({ ...prev, style: updater(prev.style) }), true);
      }
    },
    [activeMonth.useGlobalStyle, commitProjectChange, handleUpdateMonth]
  );

  const handleApplyStyleToAll = useCallback(() => {
    commitProjectChange((prev) => {
      const sourceStyle = prev.months[resolvedMonthIndex]?.style ?? prev.globalTheme;
      const updatedMonths: Record<number, MonthLayout> = {};
      for (const key of Object.keys(prev.months)) {
        const idx = Number(key);
        updatedMonths[idx] = {
          ...prev.months[idx],
          useGlobalStyle: true,
          style: { ...sourceStyle },
        };
        dirtyMonthsRef.current.add(idx);
      }
      return {
        ...prev,
        globalTheme: { ...sourceStyle },
        months: updatedMonths,
      };
    }, true);
  }, [commitProjectChange, resolvedMonthIndex]);

  const handleApplyLayoutToAll = useCallback(() => {
    commitProjectChange((prev) => {
      const sourceIdx =
        resolvedMonthIndex >= 0 && resolvedMonthIndex <= 11 ? resolvedMonthIndex : 0;
      const source = prev.months[sourceIdx];
      if (!source) return prev;
      const updatedMonths: Record<number, MonthLayout> = { ...prev.months };
      for (let m = 0; m < 12; m++) {
        const target = updatedMonths[m];
        if (!target) continue;
        updatedMonths[m] = {
          ...target,
          layoutPreset: source.layoutPreset,
          photoBlock: {
            ...target.photoBlock,
            visible: source.photoBlock.visible,
            x: source.photoBlock.x,
            y: source.photoBlock.y,
            w: source.photoBlock.w,
            h: source.photoBlock.h,
            borderRadiusMm: source.photoBlock.borderRadiusMm,
          },
          headerBlock: {
            ...target.headerBlock,
            visible: source.headerBlock.visible,
            x: source.headerBlock.x,
            y: source.headerBlock.y,
            w: source.headerBlock.w,
            h: source.headerBlock.h,
            showYear: source.headerBlock.showYear,
          },
          gridBlock: {
            ...target.gridBlock,
            x: source.gridBlock.x,
            y: source.gridBlock.y,
            w: source.gridBlock.w,
            h: source.gridBlock.h,
            showWeekNumbers: source.gridBlock.showWeekNumbers,
            showAdjacentDays: source.gridBlock.showAdjacentDays,
            showHolidays: source.gridBlock.showHolidays,
            weekdayFormat: source.gridBlock.weekdayFormat,
          },
        };
        dirtyMonthsRef.current.add(m);
      }
      return { ...prev, months: updatedMonths };
    }, true);
  }, [commitProjectChange, resolvedMonthIndex]);

  const handleUndo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((f) => [project, ...f.slice(0, 24)]);
      setProject(previous);
      return prevPast.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPast((p) => [...p.slice(-24), project]);
      setProject(next);
      return prevFuture.slice(1);
    });
  }, [project]);

  // Context-sensitive selection switches right inspector tab naturally
  const handleSelectElement = useCallback((sel: SelectedElement) => {
    setSelected(sel);
    if (sel.type === 'photo') setInspectorTab('photo');
    else if (sel.type === 'ornament') setInspectorTab('ornaments');
    else if (sel.type === 'cell') setInspectorTab('cell');
    else if (sel.type === 'cover-element' || sel.type === 'back-thumbs') setInspectorTab('cover');
    else if (sel.type === 'grid' || sel.type === 'header') setInspectorTab('style');
  }, []);

  // Keyboard shortcuts (Undo, Redo, Delete selected ornament or cover element, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key === 'Escape') {
        setSelected({ type: 'none' });
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && selected.type === 'ornament') {
        e.preventDefault();
        const delId = selected.id;
        handleUpdateMonth((prev) => ({
          ...prev,
          ornaments: prev.ornaments.filter((o) => o.id !== delId),
        }));
        setSelected({ type: 'none' });
      } else if (
        (e.key === 'Backspace' || e.key === 'Delete') &&
        selected.type === 'cover-element'
      ) {
        e.preventDefault();
        const delId = selected.id;
        handleUpdateMonth((prev) => ({
          ...prev,
          coverElements: (prev.coverElements ?? []).filter((el) => el.id !== delId),
        }));
        setSelected({ type: 'none' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo, handleUpdateMonth, selected]);

  // Cloud handlers
  const handleSignIn = async () => {
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSyncState('idle');
  };

  const handleManualCloudSave = async () => {
    if (!user) {
      setShowCloudModal(true);
      return;
    }
    setSyncState('saving');
    setSyncError(null);
    try {
      await saveProjectToCloud(project);
      dirtyMonthsRef.current.clear();
      setSyncState('saved');
      const list = await listUserProjects(user.uid);
      setCloudProjects(list);
    } catch (err) {
      setSyncState('error');
      setSyncError(err instanceof Error ? err.message : 'Failed to save to cloud.');
    }
  };

  const handleOpenCloudProject = async (projectId: string) => {
    const loaded = await loadProjectWithMonths(projectId);
    if (loaded) {
      skipNextAutoSaveRef.current = true;
      setProject(ensureProjectPages(loaded));
      setPast([]);
      setFuture([]);
      setSelected({ type: 'none' });
      setActiveMonthIndex(0);
      setInspectorTab('layout');
      setSyncState('saved');
    }
  };

  const handleCreateNewProject = (title: string, year: number) => {
    const fresh = createStarterProject(year, title);
    setProject(fresh);
    setPast([]);
    setFuture([]);
    setSelected({ type: 'none' });
    setActiveMonthIndex(0);
    setInspectorTab('layout');
    setSyncState('idle');
  };

  const handleDuplicateForYear = (targetYear: number) => {
    const base = ensureProjectPages(project);
    const frontCover = base.months[PAGE_FRONT_COVER];
    const updatedMonths: Record<number, MonthLayout> = { ...base.months };
    if (frontCover?.coverElements) {
      updatedMonths[PAGE_FRONT_COVER] = {
        ...frontCover,
        coverElements: frontCover.coverElements.map((el) =>
          el.role === 'year' ? { ...el, text: String(targetYear) } : el
        ),
      };
    }

    const cloned: CalendarProject = {
      ...base,
      id: `proj_${Date.now().toString(36)}`,
      title:
        base.title.replace(/\b(19|20|21)\d{2}\b/, String(targetYear)) || `${targetYear} Calendar`,
      year: targetYear,
      months: updatedMonths,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setProject(cloned);
    setPast([]);
    setFuture([]);
    setSyncState('idle');
  };

  const handleDeleteCloudProject = async (projectId: string) => {
    if (!user) return;
    await deleteProjectFromCloud(projectId);
    const list = await listUserProjects(user.uid);
    setCloudProjects(list);
  };

  const paperDims = useMemo(
    () =>
      getOrientedPaperDimensions(
        project.paperSize,
        project.orientation,
        project.customWidthMm,
        project.customHeightMm
      ),
    [project.paperSize, project.orientation, project.customWidthMm, project.customHeightMm]
  );

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-ui-bg text-ui-text">
      {/* TOP BAR CONTRACT: 3 clean zones (Brand | 4 single-line nav links | 1 primary CTA) */}
      <header className="h-14 shrink-0 bg-ui-surface border-b border-ui-border px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <span className="font-studio-display text-xl font-semibold tracking-tight text-ui-text whitespace-nowrap shrink-0">
          FolioPress
        </span>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-ui-muted">
          <button
            type="button"
            onClick={() => setShowCloudModal(true)}
            className="hover:text-ui-text transition-colors whitespace-nowrap shrink-0"
          >
            Projects
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('layout')}
            className={`hover:text-ui-text transition-colors whitespace-nowrap shrink-0 ${
              inspectorTab === 'layout'
                ? 'text-ui-text underline underline-offset-8 decoration-ui-accent decoration-2'
                : ''
            }`}
          >
            Layout
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('style')}
            className={`hover:text-ui-text transition-colors whitespace-nowrap shrink-0 ${
              inspectorTab === 'style'
                ? 'text-ui-text underline underline-offset-8 decoration-ui-accent decoration-2'
                : ''
            }`}
          >
            Typography
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('ornaments')}
            className={`hover:text-ui-text transition-colors whitespace-nowrap shrink-0 ${
              inspectorTab === 'ornaments'
                ? 'text-ui-text underline underline-offset-8 decoration-ui-accent decoration-2'
                : ''
            }`}
          >
            Ornaments
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="px-4 py-2 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover transition-colors whitespace-nowrap shrink-0"
          >
            Export PDF
          </button>
        </div>
      </header>

      {/* STUDIO WORKSPACE TOOLBAR (Project title, Any-Year selector, Undo/Redo, Guides, Zoom, Theme, Cloud Sync) */}
      <div className="h-11 shrink-0 bg-ui-subtle border-b border-ui-border px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <input
            type="text"
            aria-label="Project title"
            maxLength={100}
            value={project.title}
            onChange={(e) =>
              handleUpdateProject((prev) => ({ ...prev, title: e.target.value }))
            }
            className="text-xs font-semibold text-ui-text bg-transparent border border-transparent hover:border-ui-border-strong focus:border-ui-accent focus:bg-ui-input rounded px-2 py-1 w-52 truncate focus:outline-none"
          />

          <span className="text-ui-border-strong" aria-hidden="true">
            |
          </span>

          {/* Adjustable Year Stepper for ANY Year */}
          <div className="flex items-center gap-1" title="Adjust calendar year (1900–2200)">
            <button
              type="button"
              onClick={() =>
                handleUpdateProject((prev) => ({
                  ...prev,
                  year: Math.max(1900, prev.year - 1),
                }))
              }
              className="p-1 text-ui-muted hover:text-ui-text hover:bg-ui-hover rounded"
              aria-label="Previous year"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              aria-label="Calendar year"
              min={1900}
              max={2200}
              value={project.year}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                if (!Number.isNaN(parsed) && parsed >= 1900 && parsed <= 2200) {
                  handleUpdateProject((prev) => ({ ...prev, year: parsed }));
                }
              }}
              className="w-16 text-center text-xs font-studio-mono font-semibold text-ui-text bg-ui-input border border-ui-border-strong rounded py-1 focus:outline-none focus:border-ui-accent"
            />
            <button
              type="button"
              onClick={() =>
                handleUpdateProject((prev) => ({
                  ...prev,
                  year: Math.min(2200, prev.year + 1),
                }))
              }
              className="p-1 text-ui-muted hover:text-ui-text hover:bg-ui-hover rounded"
              aria-label="Next year"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Unboxed clean paper specs metadata */}
          <div className="hidden xl:flex items-center gap-2 text-[11px] text-ui-muted font-studio-mono pl-2">
            <span>
              {paperDims.widthMm.toFixed(0)}×{paperDims.heightMm.toFixed(0)}mm
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {project.format === 'spiral-wall'
                ? 'duplex flip wall'
                : project.format.replace('-', ' ')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{project.holidayRegion} holidays</span>
          </div>
        </div>

        {/* Center/Right Controls: Undo/Redo, Guides, Zoom, Theme Picker, Cloud Sync */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 border-r border-ui-border pr-2">
            <button
              type="button"
              disabled={past.length === 0}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 text-ui-text hover:bg-ui-hover rounded disabled:opacity-30"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={future.length === 0}
              onClick={handleRedo}
              title="Redo (Ctrl+Shift+Z)"
              className="p-1.5 text-ui-text hover:bg-ui-hover rounded disabled:opacity-30"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowGuides((g) => !g)}
            title="Toggle margin & bleed guides"
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
              showGuides
                ? 'border-ui-accent/50 bg-ui-accent/10 text-ui-accent font-medium'
                : 'border-ui-border-strong bg-ui-surface text-ui-muted hover:text-ui-text'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Guides</span>
          </button>

          <div className="flex items-center gap-1 border border-ui-border-strong bg-ui-surface rounded px-1 py-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, Math.round((z - 0.1) * 10) / 10))}
              className="p-1 text-ui-muted hover:text-ui-text"
              aria-label="Zoom out"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-1.5 text-[11px] font-studio-mono text-ui-text min-w-[44px]"
              title="Reset zoom to 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.1) * 10) / 10))}
              className="p-1 text-ui-muted hover:text-ui-text"
              aria-label="Zoom in"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <UiThemePicker theme={uiTheme} onChange={setUiTheme} />

          <button
            type="button"
            onClick={user ? handleManualCloudSave : () => setShowCloudModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ui-text bg-ui-surface border border-ui-border-strong rounded hover:bg-ui-hover transition-colors whitespace-nowrap"
          >
            {syncState === 'saved' ? (
              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
            ) : (
              <Cloud className="w-3.5 h-3.5 text-ui-accent" />
            )}
            <span>
              {!user
                ? 'Cloud Sync'
                : syncState === 'saving'
                ? 'Syncing...'
                : syncState === 'saved'
                ? 'Synced'
                : syncState === 'error'
                ? 'Retry Sync'
                : 'Save to Cloud'}
            </span>
          </button>
        </div>
      </div>

      {/* MAIN 3-PANE STUDIO WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LeftMonthRail
          project={project}
          activeMonthIndex={resolvedMonthIndex}
          onSelectMonth={(idx) => {
            setActiveMonthIndex(idx);
            setSelected({ type: 'none' });
            if (idx === PAGE_FRONT_COVER || idx === PAGE_BACK_COVER) {
              setInspectorTab('cover');
            } else if (inspectorTab === 'cover') {
              setInspectorTab('layout');
            }
          }}
          onApplyLayoutToAll={handleApplyLayoutToAll}
        />

        <CalendarCanvas
          project={project}
          month={activeMonth}
          effectiveStyle={effectiveStyle}
          zoom={zoom}
          showGuides={showGuides}
          spiralViewMode={spiralViewMode}
          onChangeSpiralViewMode={setSpiralViewMode}
          selected={selected}
          onSelect={handleSelectElement}
          onUpdateMonth={handleUpdateMonth}
        />

        <RightInspector
          project={project}
          month={activeMonth}
          effectiveStyle={effectiveStyle}
          activeTab={inspectorTab}
          selected={selected}
          onChangeTab={setInspectorTab}
          onSelect={handleSelectElement}
          onUpdateProject={handleUpdateProject}
          onUpdateMonth={handleUpdateMonth}
          onUpdateStyle={handleUpdateStyle}
          onApplyStyleToAll={handleApplyStyleToAll}
        />
      </div>

      {/* MODALS */}
      {showExportModal && (
        <ExportPdfModal
          project={project}
          activeMonthIndex={resolvedMonthIndex}
          onClose={() => setShowExportModal(false)}
          onUpdatePrepress={(patch) =>
            handleUpdateProject((prev) => ({
              ...prev,
              marginMm: patch.marginMm,
              bleedMm: patch.bleedMm,
              showCropMarks: patch.showCropMarks,
              showSpiralHoles: patch.showSpiralHoles,
            }))
          }
        />
      )}

      {showCloudModal && (
        <CloudProjectsModal
          user={user}
          currentProject={project}
          cloudProjects={cloudProjects}
          loading={loadingCloudList}
          syncing={syncState === 'saving'}
          syncError={syncError}
          onClose={() => setShowCloudModal(false)}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onSaveNow={handleManualCloudSave}
          onOpenProject={handleOpenCloudProject}
          onCreateNewProject={handleCreateNewProject}
          onDuplicateForYear={handleDuplicateForYear}
          onDeleteProject={handleDeleteCloudProject}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioWorkspace />
    </ErrorBoundary>
  );
}
