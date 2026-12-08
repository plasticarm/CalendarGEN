import React, { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_UI_THEME,
  QUICK_ACCENT_SWATCHES,
  UI_THEME_PRESETS,
  UiThemeConfig,
} from '../utils/uiTheme';
import { Check, Palette, RotateCcw } from 'lucide-react';

interface UiThemePickerProps {
  theme: UiThemeConfig;
  onChange: (next: UiThemeConfig) => void;
}

export const UiThemePicker: React.FC<UiThemePickerProps> = ({ theme, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const isDefault =
    theme.surface.toUpperCase() === DEFAULT_UI_THEME.surface &&
    theme.desk.toUpperCase() === DEFAULT_UI_THEME.desk &&
    theme.accent.toUpperCase() === DEFAULT_UI_THEME.accent;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Customize UI color theme"
        title="Customize UI color scheme"
        className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
          open
            ? 'border-ui-accent bg-ui-accent/10 text-ui-accent'
            : 'border-ui-border-strong bg-ui-surface text-ui-text hover:bg-ui-hover'
        }`}
      >
        <span
          className="w-3 h-3 rounded-full border border-ui-border-strong shrink-0"
          style={{ backgroundColor: theme.accent }}
        />
        <span>Theme</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-ui-surface border border-ui-border-strong rounded-lg shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-ui-border flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-ui-accent" />
              <span className="text-xs font-semibold text-ui-text">Workspace Theme</span>
            </div>
            {!isDefault && (
              <button
                type="button"
                onClick={() => onChange(DEFAULT_UI_THEME)}
                className="flex items-center gap-1 text-[11px] text-ui-muted hover:text-ui-text transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto studio-scroll">
            {/* Full UI Theme Presets */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold text-ui-muted block">
                Studio Color Schemes
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {UI_THEME_PRESETS.map((preset) => {
                  const isActive =
                    theme.surface.toUpperCase() === preset.surface.toUpperCase() &&
                    theme.desk.toUpperCase() === preset.desk.toUpperCase() &&
                    theme.accent.toUpperCase() === preset.accent.toUpperCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          presetId: preset.id,
                          surface: preset.surface,
                          desk: preset.desk,
                          accent: preset.accent,
                        })
                      }
                      className={`p-2 rounded border text-left transition-colors flex items-center justify-between gap-2 ${
                        isActive
                          ? 'border-ui-accent bg-ui-accent/10'
                          : 'border-ui-border bg-ui-subtle hover:bg-ui-hover'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-ui-text truncate">
                          {preset.name}
                        </div>
                        <div className="flex items-center gap-1 mt-1">
                          <span
                            className="w-3.5 h-3.5 rounded-xs border border-black/15"
                            style={{ backgroundColor: preset.surface }}
                            title="Panel Surface"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-xs border border-black/15"
                            style={{ backgroundColor: preset.desk }}
                            title="Canvas Desk"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-xs border border-black/15"
                            style={{ backgroundColor: preset.accent }}
                            title="Accent"
                          />
                        </div>
                      </div>
                      {isActive && <Check className="w-3.5 h-3.5 text-ui-accent shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Accent Swatches */}
            <div className="space-y-2 pt-3 border-t border-ui-border">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-ui-muted">Quick Accents</span>
                <span className="text-[10px] font-studio-mono text-ui-muted">
                  {theme.accent.toUpperCase()}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {QUICK_ACCENT_SWATCHES.map((swatch) => {
                  const active = theme.accent.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.name}
                      onClick={() =>
                        onChange({
                          ...theme,
                          presetId: 'custom',
                          accent: swatch.hex,
                        })
                      }
                      className={`w-full aspect-square rounded border transition-transform hover:scale-105 flex items-center justify-center ${
                        active ? 'ring-2 ring-ui-text ring-offset-1 border-white' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {active && <Check className="w-3 h-3 text-white drop-shadow-xs" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Full-UI Color Pickers */}
            <div className="space-y-2 pt-3 border-t border-ui-border">
              <span className="text-[11px] font-semibold text-ui-muted block">
                Custom UI Colors
              </span>
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 p-2 rounded border border-ui-border bg-ui-subtle cursor-pointer hover:bg-ui-hover transition-colors">
                  <span className="text-[10px] text-ui-muted">Accent</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.accent}
                      onChange={(e) =>
                        onChange({ ...theme, presetId: 'custom', accent: e.target.value.toUpperCase() })
                      }
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0 p-0"
                    />
                    <span className="text-[10px] font-studio-mono text-ui-text truncate">
                      {theme.accent.toUpperCase()}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1 p-2 rounded border border-ui-border bg-ui-subtle cursor-pointer hover:bg-ui-hover transition-colors">
                  <span className="text-[10px] text-ui-muted">Panels</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.surface}
                      onChange={(e) =>
                        onChange({ ...theme, presetId: 'custom', surface: e.target.value.toUpperCase() })
                      }
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0 p-0"
                    />
                    <span className="text-[10px] font-studio-mono text-ui-text truncate">
                      {theme.surface.toUpperCase()}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1 p-2 rounded border border-ui-border bg-ui-subtle cursor-pointer hover:bg-ui-hover transition-colors">
                  <span className="text-[10px] text-ui-muted">Canvas</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.desk}
                      onChange={(e) =>
                        onChange({ ...theme, presetId: 'custom', desk: e.target.value.toUpperCase() })
                      }
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0 p-0"
                    />
                    <span className="text-[10px] font-studio-mono text-ui-text truncate">
                      {theme.desk.toUpperCase()}
                    </span>
                  </div>
                </label>
              </div>
              <p className="text-[10px] text-ui-muted leading-snug">
                Text contrast, borders, and dark/light surfaces adapt automatically. Your calendar print colors stay untouched.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
