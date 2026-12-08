import React from 'react';
import {
  CalendarProject,
  PAGE_BACK_COVER,
  PAGE_FRONT_COVER,
} from '../types/calendar';
import { MONTH_NAMES } from '../utils/calendarMath';
import { buildCssFilterString } from '../utils/imageProcessor';
import { BookOpen, CopyCheck, Grid3X3, Layers } from 'lucide-react';

interface LeftMonthRailProps {
  project: CalendarProject;
  activeMonthIndex: number;
  onSelectMonth: (index: number) => void;
  onApplyLayoutToAll: () => void;
}

export const LeftMonthRail: React.FC<LeftMonthRailProps> = ({
  project,
  activeMonthIndex,
  onSelectMonth,
  onApplyLayoutToAll,
}) => {
  const isSingleSheet = project.format === 'single-sheet';
  const isFlipWall = project.format === 'spiral-wall';
  const isCoverActive =
    activeMonthIndex === PAGE_FRONT_COVER || activeMonthIndex === PAGE_BACK_COVER;

  const frontCover = project.months[PAGE_FRONT_COVER];
  const frontCoverImg = frontCover?.coverElements?.find((e) => e.kind === 'image')?.src;

  return (
    <aside className="w-[234px] shrink-0 bg-ui-surface border-r border-ui-border flex flex-col h-full">
      <div className="px-4 py-3 border-b border-ui-border flex items-center justify-between">
        <span className="text-xs font-semibold text-ui-text tracking-tight">
          {isSingleSheet ? 'Sheet Overview' : `Book · ${project.year}`}
        </span>
        <span className="text-[11px] font-studio-mono text-ui-muted">
          {isSingleSheet ? '1 sheet' : isFlipWall ? '13 sheets' : '14 pages'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-2.5 space-y-1.5">
        {isSingleSheet ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => onSelectMonth(12)}
              className="w-full text-left p-2.5 rounded-md border border-ui-accent bg-ui-accent/10 transition-colors"
            >
              <div className="aspect-[4/3] w-full rounded-xs overflow-hidden bg-ui-muted-bg mb-2 border border-ui-border relative">
                {project.months[12]?.photoBlock.visible && project.months[12]?.photoBlock.src ? (
                  <img
                    src={project.months[12].photoBlock.src}
                    alt="Single-sheet artwork"
                    referrerPolicy="no-referrer"
                    className="w-full h-1/3 object-cover"
                    style={{ filter: buildCssFilterString(project.months[12].photoBlock.effects) }}
                  />
                ) : null}
                <div className="p-1.5 grid grid-cols-3 gap-1">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div key={i} className="h-2.5 bg-ui-border-strong rounded-[1px]" />
                  ))}
                </div>
              </div>
              <div className="text-xs font-semibold text-ui-text truncate">
                {project.year} Single Sheet
              </div>
              <div className="text-[11px] text-ui-muted mt-0.5">
                12-Month Poster · {project.orientation}
              </div>
            </button>

            <div className="px-1.5 pt-2 text-[11px] text-ui-muted leading-relaxed">
              Single-sheet mode arranges all twelve months of{' '}
              <span className="font-studio-mono text-ui-text">{project.year}</span> onto one
              scalable print broadsheet. Switch to Spiral Wall or Desk in Layout to edit covers and
              monthly spreads.
            </div>
          </div>
        ) : (
          <>
            {/* FRONT COVER ENTRY */}
            <button
              type="button"
              onClick={() => onSelectMonth(PAGE_FRONT_COVER)}
              className={`w-full flex items-center gap-2.5 p-2 rounded-md border text-left transition-colors ${
                activeMonthIndex === PAGE_FRONT_COVER
                  ? 'border-ui-accent bg-ui-accent/10'
                  : 'border-ui-border bg-ui-subtle hover:bg-ui-hover'
              }`}
            >
              <div className="w-12 h-9 rounded-xs overflow-hidden bg-ui-muted-bg shrink-0 border border-ui-border flex items-center justify-center">
                {frontCoverImg ? (
                  <img
                    src={frontCoverImg}
                    alt="Front Cover"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <BookOpen className="w-4 h-4 text-ui-muted" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-xs truncate font-semibold ${
                      activeMonthIndex === PAGE_FRONT_COVER ? 'text-ui-accent' : 'text-ui-text'
                    }`}
                  >
                    Front Cover
                  </span>
                  <span className="text-[10px] font-studio-mono text-ui-muted">CVR</span>
                </div>
                <div className="text-[11px] text-ui-muted truncate mt-0.5">
                  Free-form · Sheet 1 Front
                </div>
              </div>
            </button>

            <div className="pt-1 pb-0.5 px-1 text-[10px] font-semibold text-ui-muted tracking-wide">
              Months · {isFlipWall ? '2-Sided Flip Spreads' : 'Monthly Leaves'}
            </div>

            {MONTH_NAMES.map((name, idx) => {
              const m = project.months[idx];
              const isActive = activeMonthIndex === idx;
              const eventCount = m
                ? Object.values(m.cellEntries).reduce(
                    (acc, c) =>
                      acc +
                      (c.label ? 1 : 0) +
                      (c.events ? c.events.length : 0) +
                      (c.imageSrc ? 1 : 0),
                    0
                  )
                : 0;
              const ornCount = m ? m.ornaments.length : 0;
              const hasCustomStyle = m && !m.useGlobalStyle;

              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => onSelectMonth(idx)}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-md border text-left transition-colors ${
                    isActive
                      ? 'border-ui-accent bg-ui-accent/10'
                      : 'border-transparent hover:bg-ui-hover hover:border-ui-border'
                  }`}
                >
                  <div className="w-12 h-9 rounded-xs overflow-hidden bg-ui-muted-bg shrink-0 border border-ui-border relative">
                    {m?.photoBlock.visible && m.photoBlock.src ? (
                      <img
                        src={m.photoBlock.src}
                        alt={name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        style={{
                          filter: buildCssFilterString(m.photoBlock.effects),
                          objectPosition: `${m.photoBlock.cropX}% ${m.photoBlock.cropY}%`,
                        }}
                      />
                    ) : (
                      <div
                        className="w-full h-full flex items-center justify-center text-[10px] font-studio-mono"
                        style={{
                          backgroundColor: (m?.useGlobalStyle ? project.globalTheme : m?.style)
                            ?.backgroundColor,
                          color: (m?.useGlobalStyle ? project.globalTheme : m?.style)
                            ?.mutedTextColor,
                        }}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs truncate ${
                          isActive ? 'font-semibold text-ui-accent' : 'font-medium text-ui-text'
                        }`}
                      >
                        {name}
                      </span>
                      <span className="text-[10px] font-studio-mono text-ui-muted">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="text-[11px] text-ui-muted truncate mt-0.5">
                      {hasCustomStyle ? 'Custom style' : isFlipWall ? 'Flip spread' : 'Global theme'}
                      {eventCount > 0 ? ` · ${eventCount} item${eventCount > 1 ? 's' : ''}` : ''}
                      {ornCount > 0 ? ` · ${ornCount} PNG` : ''}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* BACK COVER ENTRY */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onSelectMonth(PAGE_BACK_COVER)}
                className={`w-full flex items-center gap-2.5 p-2 rounded-md border text-left transition-colors ${
                  activeMonthIndex === PAGE_BACK_COVER
                    ? 'border-ui-accent bg-ui-accent/10'
                    : 'border-ui-border bg-ui-subtle hover:bg-ui-hover'
                }`}
              >
                <div className="w-12 h-9 rounded-xs overflow-hidden bg-ui-muted-bg shrink-0 border border-ui-border flex items-center justify-center">
                  <Grid3X3 className="w-4 h-4 text-ui-muted" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs truncate font-semibold ${
                        activeMonthIndex === PAGE_BACK_COVER ? 'text-ui-accent' : 'text-ui-text'
                      }`}
                    >
                      Back Cover
                    </span>
                    <span className="text-[10px] font-studio-mono text-ui-muted">BCK</span>
                  </div>
                  <div className="text-[11px] text-ui-muted truncate mt-0.5">
                    Thumbnails · Sheet 13 Back
                  </div>
                </div>
              </button>
            </div>
          </>
        )}
      </div>

      {!isSingleSheet && !isCoverActive && (
        <div className="p-3 border-t border-ui-border bg-ui-subtle">
          <button
            type="button"
            onClick={onApplyLayoutToAll}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-ui-text bg-ui-surface border border-ui-border-strong rounded hover:bg-ui-hover transition-colors whitespace-nowrap"
          >
            <CopyCheck className="w-3.5 h-3.5 text-ui-accent" />
            <span>Sync Layout to All 12</span>
          </button>
          <div className="flex items-center justify-center gap-1.5 mt-2 text-[11px] text-ui-muted">
            <Layers className="w-3 h-3" />
            <span>Drag blocks directly on page</span>
          </div>
        </div>
      )}
    </aside>
  );
};
