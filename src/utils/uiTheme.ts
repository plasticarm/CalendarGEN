export interface UiThemeConfig {
  presetId: string;
  surface: string;
  desk: string;
  accent: string;
}

export interface UiThemePreset {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  surface: string;
  desk: string;
  accent: string;
}

export const UI_THEME_STORAGE_KEY = 'foliopress_ui_theme_v1';

export const UI_THEME_PRESETS: UiThemePreset[] = [
  {
    id: 'archival-ivory',
    name: 'Archival Ivory',
    mode: 'light',
    surface: '#FFFFFF',
    desk: '#E7E3DB',
    accent: '#1E3A5F',
  },
  {
    id: 'slate-graphite',
    name: 'Slate Graphite',
    mode: 'dark',
    surface: '#1A1D22',
    desk: '#111317',
    accent: '#4D8DF7',
  },
  {
    id: 'nordic-cool',
    name: 'Nordic Cool',
    mode: 'light',
    surface: '#FFFFFF',
    desk: '#E4EAF0',
    accent: '#0F5E6B',
  },
  {
    id: 'forest-atelier',
    name: 'Forest Atelier',
    mode: 'dark',
    surface: '#17201B',
    desk: '#0F1512',
    accent: '#4EA87E',
  },
  {
    id: 'espresso-dark',
    name: 'Espresso Studio',
    mode: 'dark',
    surface: '#211C19',
    desk: '#151210',
    accent: '#D4884B',
  },
  {
    id: 'rosewood-paper',
    name: 'Rosewood Paper',
    mode: 'light',
    surface: '#FDFBFC',
    desk: '#EBE4E7',
    accent: '#7C2D53',
  },
  {
    id: 'daylight-crisp',
    name: 'Daylight Crisp',
    mode: 'light',
    surface: '#FFFFFF',
    desk: '#E5E7EB',
    accent: '#1D4ED8',
  },
  {
    id: 'midnight-plum',
    name: 'Midnight Plum',
    mode: 'dark',
    surface: '#1E1A26',
    desk: '#131018',
    accent: '#A78BFA',
  },
];

export const QUICK_ACCENT_SWATCHES = [
  { name: 'Indigo Ink', hex: '#1E3A5F' },
  { name: 'Cobalt', hex: '#2563EB' },
  { name: 'Deep Teal', hex: '#0F5E6B' },
  { name: 'Botanical', hex: '#2D6A4F' },
  { name: 'Terracotta', hex: '#B45309' },
  { name: 'Crimson', hex: '#991B1B' },
  { name: 'Mulberry', hex: '#7C2D53' },
  { name: 'Violet', hex: '#6D28D9' },
];

export const DEFAULT_UI_THEME: UiThemeConfig = {
  presetId: 'archival-ivory',
  surface: '#FFFFFF',
  desk: '#E7E3DB',
  accent: '#1E3A5F',
};

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function toHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return toHex(r1 + (r2 - r1) * w, g1 + (g2 - g1) * w, b1 + (b2 - b1) * w);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isValidHexColor(value: string): boolean {
  return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(value.trim());
}

/**
 * Derives a complete, WCAG-accessible set of semantic UI CSS custom properties
 * from any combination of surface, desk, and accent colors.
 */
export function computeUiThemeVars(config: UiThemeConfig): Record<string, string> {
  const surface = isValidHexColor(config.surface) ? config.surface : DEFAULT_UI_THEME.surface;
  const desk = isValidHexColor(config.desk) ? config.desk : DEFAULT_UI_THEME.desk;
  const accent = isValidHexColor(config.accent) ? config.accent : DEFAULT_UI_THEME.accent;

  const surfaceLum = relativeLuminance(surface);
  const deskLum = relativeLuminance(desk);
  const accentLum = relativeLuminance(accent);

  const isDarkSurface = surfaceLum < 0.32;
  const isDarkDesk = deskLum < 0.32;

  const text = isDarkSurface ? '#F2F4F7' : '#161615';
  const muted = isDarkSurface ? mixHex(surface, '#E2E6EC', 0.62) : mixHex(surface, '#161615', 0.56);
  const subtle = isDarkSurface ? mixHex(surface, '#FFFFFF', 0.04) : mixHex(surface, desk, 0.28);
  const hover = isDarkSurface ? mixHex(surface, '#FFFFFF', 0.085) : mixHex(surface, desk, 0.52);
  const mutedBg = isDarkSurface ? mixHex(surface, '#FFFFFF', 0.12) : mixHex(surface, desk, 0.72);
  const border = isDarkSurface ? mixHex(surface, '#FFFFFF', 0.14) : mixHex(surface, desk, 0.85);
  const borderStrong = isDarkSurface ? mixHex(surface, '#FFFFFF', 0.22) : mixHex(desk, '#161615', 0.14);
  const inputBg = isDarkSurface ? mixHex(surface, '#000000', 0.22) : '#FFFFFF';
  const deskDot = isDarkDesk ? mixHex(desk, '#FFFFFF', 0.16) : mixHex(desk, '#000000', 0.14);
  const deskText = isDarkDesk ? '#B8C0CC' : '#5B5850';
  const scrollThumb = isDarkSurface ? mixHex(surface, '#FFFFFF', 0.22) : mixHex(desk, '#161615', 0.18);
  const scrollThumbHover = isDarkSurface ? mixHex(surface, '#FFFFFF', 0.34) : mixHex(desk, '#161615', 0.3);

  const accentFg = accentLum > 0.42 ? '#111317' : '#FFFFFF';
  const accentHover = accentLum > 0.42 ? mixHex(accent, '#000000', 0.16) : mixHex(accent, '#000000', 0.22);

  return {
    '--ui-bg': desk,
    '--ui-desk': desk,
    '--ui-desk-dot': deskDot,
    '--ui-desk-text': deskText,
    '--ui-surface': surface,
    '--ui-subtle': subtle,
    '--ui-hover': hover,
    '--ui-muted-bg': mutedBg,
    '--ui-input': inputBg,
    '--ui-border': border,
    '--ui-border-strong': borderStrong,
    '--ui-text': text,
    '--ui-muted': muted,
    '--ui-accent': accent,
    '--ui-accent-hover': accentHover,
    '--ui-accent-fg': accentFg,
    '--ui-scroll-thumb': scrollThumb,
    '--ui-scroll-thumb-hover': scrollThumbHover,
  };
}

export function applyUiThemeToDocument(config: UiThemeConfig): void {
  if (typeof document === 'undefined') return;
  const vars = computeUiThemeVars(config);
  const root = document.documentElement;
  for (const [key, val] of Object.entries(vars)) {
    root.style.setProperty(key, val);
  }
  const isDark = relativeLuminance(config.surface) < 0.32;
  root.classList.toggle('dark', isDark);
  root.style.colorScheme = isDark ? 'dark' : 'light';
}

export function loadSavedUiTheme(): UiThemeConfig {
  try {
    const raw = localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UiThemeConfig>;
      if (
        parsed &&
        typeof parsed.surface === 'string' &&
        typeof parsed.desk === 'string' &&
        typeof parsed.accent === 'string' &&
        isValidHexColor(parsed.surface) &&
        isValidHexColor(parsed.desk) &&
        isValidHexColor(parsed.accent)
      ) {
        return {
          presetId: typeof parsed.presetId === 'string' ? parsed.presetId : 'custom',
          surface: parsed.surface,
          desk: parsed.desk,
          accent: parsed.accent,
        };
      }
    }
  } catch {
    // fallback to default theme
  }
  return DEFAULT_UI_THEME;
}

export function saveUiTheme(config: UiThemeConfig): void {
  try {
    localStorage.setItem(UI_THEME_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}
