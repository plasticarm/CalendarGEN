import React, { useState } from 'react';
import {
  CalendarProject,
  DuplexFlipEdge,
  PAGE_BACK_COVER,
  PAGE_FRONT_COVER,
  PAGE_SINGLE_SHEET,
} from '../types/calendar';
import { getOrientedPaperDimensions, MONTH_NAMES, MONTH_SHORT_NAMES } from '../utils/calendarMath';
import { exportCalendarToPdf } from '../utils/pdfExporter';
import { Download, Loader2, RotateCw, X } from 'lucide-react';

interface ExportPdfModalProps {
  project: CalendarProject;
  activeMonthIndex: number;
  onClose: () => void;
  onUpdatePrepress: (patch: {
    marginMm: number;
    bleedMm: number;
    showCropMarks: boolean;
    showSpiralHoles: boolean;
  }) => void;
}

function getPageDisplayName(idx: number): string {
  if (idx === PAGE_FRONT_COVER) return 'Front Cover';
  if (idx === PAGE_BACK_COVER) return 'Back Cover';
  if (idx === PAGE_SINGLE_SHEET) return 'Single Sheet';
  return MONTH_NAMES[idx] || 'Month';
}

export const ExportPdfModal: React.FC<ExportPdfModalProps> = ({
  project,
  activeMonthIndex,
  onClose,
  onUpdatePrepress,
}) => {
  const isSingleSheet = project.format === 'single-sheet';
  const isSpiralWall = project.format === 'spiral-wall';

  const [scope, setScope] = useState<'current' | 'all'>(isSingleSheet ? 'current' : 'all');
  const [includeCovers, setIncludeCovers] = useState<boolean>(true);
  const [duplexFlipEdge, setDuplexFlipEdge] = useState<DuplexFlipEdge>('short-edge');
  const [marginMm, setMarginMm] = useState(project.marginMm);
  const [bleedMm, setBleedMm] = useState(project.bleedMm);
  const [showCropMarks, setShowCropMarks] = useState(project.showCropMarks);
  const [includeRegistrationMarks, setIncludeRegistrationMarks] = useState(true);
  const [includeSpiralGuides, setIncludeSpiralGuides] = useState(
    !isSingleSheet && project.showSpiralHoles
  );
  const [dpi, setDpi] = useState<150 | 220 | 300>(220);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; label: string } | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dims = getOrientedPaperDimensions(
    project.paperSize,
    project.orientation,
    project.customWidthMm,
    project.customHeightMm
  );

  const slugMm = showCropMarks ? 10 : 0;
  const finalW = dims.widthMm + (bleedMm + slugMm) * 2;
  const finalH = dims.heightMm + (bleedMm + slugMm) * 2;

  const isViewingCover =
    activeMonthIndex === PAGE_FRONT_COVER || activeMonthIndex === PAGE_BACK_COVER;

  const outputPagesSummary = isSingleSheet
    ? '1 Sheet'
    : isSpiralWall
    ? scope === 'all'
      ? includeCovers
        ? '13 Sheets (26 Sides)'
        : '12 Sheets (24 Sides)'
      : isViewingCover
      ? `1 Side (${getPageDisplayName(activeMonthIndex)})`
      : `2 Sides (${MONTH_SHORT_NAMES[activeMonthIndex]} Dates + Art)`
    : scope === 'all'
    ? includeCovers
      ? '14 Pages (w/ Covers)'
      : '12 Pages'
    : getPageDisplayName(activeMonthIndex);

  const handleExport = async () => {
    setIsExporting(true);
    setErrorMsg(null);
    onUpdatePrepress({
      marginMm,
      bleedMm,
      showCropMarks,
      showSpiralHoles: includeSpiralGuides,
    });

    try {
      await exportCalendarToPdf(project, {
        scope,
        activeMonthIndex,
        marginMm,
        bleedMm,
        showCropMarks,
        includeRegistrationMarks,
        includeSpiralGuides,
        includeCovers,
        duplexFlipEdge,
        dpi,
        onProgress: (current, total, label) => setProgress({ current, total, label }),
      });
      setTimeout(() => {
        setIsExporting(false);
        setProgress(null);
        onClose();
      }, 300);
    } catch (err) {
      setIsExporting(false);
      setProgress(null);
      setErrorMsg(err instanceof Error ? err.message : 'PDF export failed. Please try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isExporting) onClose();
      }}
    >
      <div className="bg-ui-surface border border-ui-border-strong rounded-lg max-w-xl w-full shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-ui-border flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-studio-display text-lg font-semibold text-ui-text">
              Export Print-Ready PDF
            </h2>
            <p className="text-xs text-ui-muted mt-0.5">
              {isSpiralWall
                ? '2-sided duplex flip imposition · Vector grids & crop marks'
                : 'Vector grids, crop marks & press bleed'}{' '}
              · {project.title}
            </p>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="p-1.5 text-ui-muted hover:text-ui-text rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto studio-scroll">
          {/* Print Spec Summary Table */}
          <div className="grid grid-cols-3 gap-3 p-3.5 bg-ui-subtle border border-ui-border rounded text-xs">
            <div>
              <span className="text-ui-muted block text-[11px]">Trim Size</span>
              <span className="font-studio-mono font-medium text-ui-text">
                {dims.widthMm.toFixed(1)} × {dims.heightMm.toFixed(1)} mm
              </span>
            </div>
            <div>
              <span className="text-ui-muted block text-[11px]">Sheet + Marks</span>
              <span className="font-studio-mono font-medium text-ui-text">
                {finalW.toFixed(1)} × {finalH.toFixed(1)} mm
              </span>
            </div>
            <div>
              <span className="text-ui-muted block text-[11px]">Output</span>
              <span className="font-studio-mono font-medium text-ui-text">
                {outputPagesSummary}
              </span>
            </div>
          </div>

          {/* Scope Selector for Spiral Calendars */}
          {!isSingleSheet && (
            <div className="space-y-2.5">
              <span className="text-xs font-semibold text-ui-text block">Export Range</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`py-2 px-3 text-xs font-medium rounded border transition-colors ${
                    scope === 'all'
                      ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                      : 'border-ui-border-strong text-ui-text hover:bg-ui-hover'
                  }`}
                >
                  {isSpiralWall
                    ? `Full Calendar (${includeCovers ? '13 Duplex Sheets' : '12 Duplex Sheets'})`
                    : `Full Calendar (${includeCovers ? '14 Pages' : '12 Months'})`}
                </button>
                <button
                  type="button"
                  onClick={() => setScope('current')}
                  className={`py-2 px-3 text-xs font-medium rounded border transition-colors ${
                    scope === 'current'
                      ? 'border-ui-accent bg-ui-accent text-ui-accent-fg'
                      : 'border-ui-border-strong text-ui-text hover:bg-ui-hover'
                  }`}
                >
                  Current ({getPageDisplayName(activeMonthIndex)})
                </button>
              </div>

              {scope === 'all' && (
                <label className="flex items-center justify-between text-xs text-ui-text pt-1">
                  <span>Include Front Cover & Back Cover</span>
                  <input
                    type="checkbox"
                    checked={includeCovers}
                    onChange={(e) => setIncludeCovers(e.target.checked)}
                    className="accent-ui-accent w-4 h-4"
                  />
                </label>
              )}
            </div>
          )}

          {/* 2-Sided Duplex Printing Setup (Spiral Wall Flip Calendar) */}
          {isSpiralWall && (
            <div className="p-3.5 rounded border border-ui-border-strong bg-ui-subtle space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ui-text">
                  2-Sided Duplex Printer Alignment
                </span>
                <span className="text-[10px] font-studio-mono text-ui-muted">
                  Center-Ring Flip Calendar
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDuplexFlipEdge('short-edge')}
                  className={`p-2.5 text-left rounded border transition-colors ${
                    duplexFlipEdge === 'short-edge'
                      ? 'border-ui-accent bg-ui-accent/10 text-ui-accent'
                      : 'border-ui-border-strong bg-ui-surface text-ui-text'
                  }`}
                >
                  <div className="text-xs font-semibold">Short-Edge Duplex</div>
                  <div className="text-[10px] text-ui-muted mt-0.5 leading-snug">
                    All sides upright. Set printer to &ldquo;Flip on Short Edge&rdquo;.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setDuplexFlipEdge('long-edge')}
                  className={`p-2.5 text-left rounded border transition-colors ${
                    duplexFlipEdge === 'long-edge'
                      ? 'border-ui-accent bg-ui-accent/10 text-ui-accent'
                      : 'border-ui-border-strong bg-ui-surface text-ui-text'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center gap-1">
                    <RotateCw className="w-3 h-3" />
                    <span>Long-Edge (Rotate Backs 180°)</span>
                  </div>
                  <div className="text-[10px] text-ui-muted mt-0.5 leading-snug">
                    Auto-rotates even pages 180° for &ldquo;Flip on Long Edge&rdquo;.
                  </div>
                </button>
              </div>

              {scope === 'all' && (
                <div className="pt-2 border-t border-ui-border space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-ui-muted block">
                    Duplex Sheet Order (Front / Back)
                  </span>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] font-studio-mono text-ui-muted">
                    {includeCovers ? (
                      <>
                        <span>Sheet 1: Front Cover / Jan Art</span>
                        <span>Sheet 2: Jan Dates / Feb Art</span>
                        <span>Sheet 3: Feb Dates / Mar Art</span>
                        <span>Sheet 4–11: Mar–Oct / Apr–Nov Art</span>
                        <span>Sheet 12: Nov Dates / Dec Art</span>
                        <span>Sheet 13: Dec Dates / Back Cover</span>
                      </>
                    ) : (
                      <>
                        <span>Sheet 1: Jan Dates / Jan Art</span>
                        <span>Sheet 2: Feb Dates / Feb Art</span>
                        <span>Sheet 3–11: Mar–Nov Dates / Art</span>
                        <span>Sheet 12: Dec Dates / Dec Art</span>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Margins & Bleed */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-ui-muted">Safe Margin</span>
                <span className="font-studio-mono text-ui-text">{marginMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={marginMm}
                onChange={(e) => setMarginMm(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-ui-muted">Press Bleed</span>
                <span className="font-studio-mono text-ui-text">{bleedMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={bleedMm}
                onChange={(e) => setBleedMm(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>
          </div>

          {/* Prepress Marks Checkboxes */}
          <div className="space-y-2.5 pt-2 border-t border-ui-border">
            <label className="flex items-center justify-between text-xs text-ui-text">
              <span>Corner Trim Crop Marks (0.25 pt vector)</span>
              <input
                type="checkbox"
                checked={showCropMarks}
                onChange={(e) => setShowCropMarks(e.target.checked)}
                className="accent-ui-accent w-4 h-4"
              />
            </label>

            {showCropMarks && (
              <label className="flex items-center justify-between text-xs text-ui-text">
                <span>Center Registration Targets</span>
                <input
                  type="checkbox"
                  checked={includeRegistrationMarks}
                  onChange={(e) => setIncludeRegistrationMarks(e.target.checked)}
                  className="accent-ui-accent w-4 h-4"
                />
              </label>
            )}

            {!isSingleSheet && (
              <label className="flex items-center justify-between text-xs text-ui-text">
                <span>Include Wire-O Spiral Punch & Hang Hole Guides</span>
                <input
                  type="checkbox"
                  checked={includeSpiralGuides}
                  onChange={(e) => setIncludeSpiralGuides(e.target.checked)}
                  className="accent-ui-accent w-4 h-4"
                />
              </label>
            )}
          </div>

          {/* Raster DPI for embedded photos */}
          <div className="space-y-1.5 pt-2 border-t border-ui-border">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ui-text">Image Resolution</span>
              <span className="text-[11px] text-ui-muted">Vector rules always infinite DPI</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([150, 220, 300] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDpi(val)}
                  className={`py-1.5 text-xs font-studio-mono rounded border transition-colors ${
                    dpi === val
                      ? 'border-ui-accent bg-ui-accent/15 text-ui-accent font-semibold'
                      : 'border-ui-border-strong text-ui-muted hover:text-ui-text'
                  }`}
                >
                  {val} DPI
                </button>
              ))}
            </div>
          </div>

          {progress && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-ui-accent">
                <span className="truncate pr-2">Rendering {progress.label}...</span>
                <span className="font-studio-mono shrink-0">
                  {progress.current}/{progress.total}
                </span>
              </div>
              <div className="h-1.5 w-full bg-ui-muted-bg rounded-full overflow-hidden">
                <div
                  className="h-full bg-ui-accent transition-all duration-150"
                  style={{ width: `${(progress.current / progress.total) * 100}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-ui-subtle border-t border-ui-border flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-ui-muted hover:text-ui-text"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleExport}
            className="flex items-center gap-2 px-5 py-2 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover transition-colors disabled:opacity-60"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generating PDF...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Download Print PDF</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
