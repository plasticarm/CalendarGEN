import {
  CalendarFormat,
  CalendarProject,
  CoverElement,
  ImageEffects,
  LayoutPresetId,
  MonthLayout,
  Orientation,
  PAGE_BACK_COVER,
  PAGE_FRONT_COVER,
  PAGE_SINGLE_SHEET,
  ThemeStyle,
} from '../types/calendar';

export interface GoogleFontOption {
  name: string;
  category: 'Serif' | 'Sans' | 'Condensed' | 'Display' | 'Mono';
  weights: string;
}

export const GOOGLE_FONTS: GoogleFontOption[] = [
  // Editorial & Luxury Serifs
  { name: 'Fraunces', category: 'Serif', weights: '400;600;700' },
  { name: 'Playfair Display', category: 'Serif', weights: '400;600;700' },
  { name: 'Cormorant Garamond', category: 'Serif', weights: '400;600;700' },
  { name: 'Bodoni Moda', category: 'Serif', weights: '400;600;700' },
  { name: 'Cinzel', category: 'Serif', weights: '400;600;700' },
  { name: 'Libre Baskerville', category: 'Serif', weights: '400;700' },
  { name: 'EB Garamond', category: 'Serif', weights: '400;600;700' },
  { name: 'Lora', category: 'Serif', weights: '400;600;700' },
  { name: 'Crimson Pro', category: 'Serif', weights: '400;600;700' },
  { name: 'Merriweather', category: 'Serif', weights: '400;700' },
  { name: 'Source Serif 4', category: 'Serif', weights: '400;600;700' },
  { name: 'DM Serif Display', category: 'Serif', weights: '400' },

  // Geometric & Neo-Grotesque Sans
  { name: 'Plus Jakarta Sans', category: 'Sans', weights: '400;500;600;700' },
  { name: 'DM Sans', category: 'Sans', weights: '400;500;700' },
  { name: 'Outfit', category: 'Sans', weights: '400;500;600;700' },
  { name: 'Manrope', category: 'Sans', weights: '400;500;600;700' },
  { name: 'Bricolage Grotesque', category: 'Sans', weights: '400;600;700' },
  { name: 'Montserrat', category: 'Sans', weights: '400;500;600;700' },
  { name: 'Josefin Sans', category: 'Sans', weights: '400;600;700' },
  { name: 'Raleway', category: 'Sans', weights: '400;600;700' },
  { name: 'Work Sans', category: 'Sans', weights: '400;500;600;700' },
  { name: 'Archivo', category: 'Sans', weights: '400;600;700' },
  { name: 'Syne', category: 'Sans', weights: '400;600;700' },

  // Condensed & Poster
  { name: 'Oswald', category: 'Condensed', weights: '400;500;600;700' },
  { name: 'Barlow Condensed', category: 'Condensed', weights: '400;600;700' },
  { name: 'Antonio', category: 'Condensed', weights: '400;600;700' },
  { name: 'Bebas Neue', category: 'Condensed', weights: '400' },

  // Expressive Display & Script
  { name: 'Abril Fatface', category: 'Display', weights: '400' },
  { name: 'Caveat', category: 'Display', weights: '400;600;700' },
  { name: 'Dancing Script', category: 'Display', weights: '400;600;700' },

  // Technical Mono
  { name: 'JetBrains Mono', category: 'Mono', weights: '400;500;600' },
  { name: 'IBM Plex Mono', category: 'Mono', weights: '400;500;600' },
  { name: 'Space Mono', category: 'Mono', weights: '400;700' },
];

const loadedFonts = new Set<string>(['Fraunces', 'Plus Jakarta Sans', 'JetBrains Mono']);

/** Dynamically loads any Google Font on demand and caches link tag */
export function loadGoogleFont(fontName: string): void {
  if (!fontName || loadedFonts.has(fontName) || typeof document === 'undefined') return;
  loadedFonts.add(fontName);
  const option = GOOGLE_FONTS.find((f) => f.name === fontName);
  const weights = option ? option.weights : '400;600;700';
  const familyParam = encodeURIComponent(fontName).replace(/%20/g, '+');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${familyParam}:wght@${weights}&display=swap`;
  document.head.appendChild(link);
}

export interface ColorPalettePreset {
  id: string;
  name: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  accentColor: string;
  gridLineColor: string;
  weekendBgColor: string;
  outerBorderColor: string;
}

export const COLOR_PALETTES: ColorPalettePreset[] = [
  {
    id: 'archival-linen',
    name: 'Archival Linen',
    backgroundColor: '#FAF8F4',
    surfaceColor: '#F3EFE7',
    textColor: '#1B1B19',
    mutedTextColor: '#6D6A62',
    accentColor: '#1E3A5F',
    gridLineColor: '#D6D1C6',
    weekendBgColor: '#F4F1EA',
    outerBorderColor: '#1B1B19',
  },
  {
    id: 'swiss-gallery',
    name: 'Swiss Gallery',
    backgroundColor: '#FFFFFF',
    surfaceColor: '#F6F7F8',
    textColor: '#111315',
    mutedTextColor: '#646B73',
    accentColor: '#C8232C',
    gridLineColor: '#D4D7DC',
    weekendBgColor: '#F7F8FA',
    outerBorderColor: '#111315',
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    backgroundColor: '#F5F7F9',
    surfaceColor: '#EBF0F4',
    textColor: '#16212C',
    mutedTextColor: '#5B6A79',
    accentColor: '#2B5B84',
    gridLineColor: '#C8D3DC',
    weekendBgColor: '#EEF2F6',
    outerBorderColor: '#2B5B84',
  },
  {
    id: 'kyoto-moss',
    name: 'Kyoto Moss',
    backgroundColor: '#F7F6F0',
    surfaceColor: '#ECECE2',
    textColor: '#1F261E',
    mutedTextColor: '#5E685C',
    accentColor: '#3B5E42',
    gridLineColor: '#CFD4C8',
    weekendBgColor: '#EFF1E9',
    outerBorderColor: '#3B5E42',
  },
  {
    id: 'midnight-press',
    name: 'Midnight Press',
    backgroundColor: '#12161D',
    surfaceColor: '#1A202A',
    textColor: '#F2F0EB',
    mutedTextColor: '#9AA3B0',
    accentColor: '#D4A857',
    gridLineColor: '#2D3645',
    weekendBgColor: '#181E27',
    outerBorderColor: '#D4A857',
  },
  {
    id: 'ochre-studio',
    name: 'Ochre Studio',
    backgroundColor: '#FBF7F1',
    surfaceColor: '#F3E9DC',
    textColor: '#2A1F18',
    mutedTextColor: '#7A6557',
    accentColor: '#A34828',
    gridLineColor: '#DECFC0',
    weekendBgColor: '#F6EEE3',
    outerBorderColor: '#A34828',
  },
  {
    id: 'botanical-rose',
    name: 'Botanical Rose',
    backgroundColor: '#FCF9F8',
    surfaceColor: '#F5ECEA',
    textColor: '#291E20',
    mutedTextColor: '#786266',
    accentColor: '#8E3E4E',
    gridLineColor: '#E1D1D3',
    weekendBgColor: '#F8F0EF',
    outerBorderColor: '#8E3E4E',
  },
  {
    id: 'indigo-folio',
    name: 'Indigo Folio',
    backgroundColor: '#F8F9FC',
    surfaceColor: '#EEF1F8',
    textColor: '#141B34',
    mutedTextColor: '#5A6482',
    accentColor: '#344791',
    gridLineColor: '#CCD3E5',
    weekendBgColor: '#F0F3FA',
    outerBorderColor: '#344791',
  },
];

export interface StockPhoto {
  id: string;
  label: string;
  season: string;
  src: string;
}

export const SEASONAL_GALLERY_PHOTOS: StockPhoto[] = [
  {
    id: 'winter-alpine',
    label: 'Nordic Pine Ridge',
    season: 'Winter',
    src: '/src/assets/images/cal_winter_alpine_1796590007040.jpg',
  },
  {
    id: 'spring-botanical',
    label: 'Magnolia & Cherry Blossoms',
    season: 'Spring',
    src: '/src/assets/images/cal_spring_botanical_1796590007349.jpg',
  },
  {
    id: 'summer-coast',
    label: 'Mediterranean Limestone Cove',
    season: 'Summer',
    src: '/src/assets/images/cal_summer_coast_1796590008242.jpg',
  },
  {
    id: 'autumn-ginkgo',
    label: 'Golden Ginkgo Path',
    season: 'Autumn',
    src: '/src/assets/images/cal_autumn_ginkgo_1796590008864.jpg',
  },
  {
    id: 'late-autumn-mist',
    label: 'Misty Cedar Lake',
    season: 'Late Autumn',
    src: '/src/assets/images/cal_late_autumn_mist_1796590009992.jpg',
  },
  {
    id: 'winter-solstice',
    label: 'Solstice Timber Cabin',
    season: 'December',
    src: '/src/assets/images/cal_winter_solstice_1796590010498.jpg',
  },
];

export const DEFAULT_IMAGE_EFFECTS: ImageEffects = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  sepia: 0,
  hueRotate: 0,
  blur: 0,
};

export interface ImageFilterPreset {
  id: string;
  name: string;
  effects: ImageEffects;
}

export const IMAGE_FILTER_PRESETS: ImageFilterPreset[] = [
  { id: 'original', name: 'Original', effects: { ...DEFAULT_IMAGE_EFFECTS } },
  {
    id: 'archival-mono',
    name: 'Archival Mono',
    effects: { brightness: 104, contrast: 118, saturate: 0, grayscale: 100, sepia: 8, hueRotate: 0, blur: 0 },
  },
  {
    id: 'warm-film',
    name: 'Warm Film',
    effects: { brightness: 103, contrast: 106, saturate: 112, grayscale: 0, sepia: 24, hueRotate: -4, blur: 0 },
  },
  {
    id: 'nordic-cool',
    name: 'Nordic Cool',
    effects: { brightness: 102, contrast: 108, saturate: 86, grayscale: 0, sepia: 0, hueRotate: 12, blur: 0 },
  },
  {
    id: 'soft-matte',
    name: 'Soft Matte',
    effects: { brightness: 108, contrast: 88, saturate: 90, grayscale: 0, sepia: 10, hueRotate: 0, blur: 0 },
  },
  {
    id: 'editorial-crisp',
    name: 'Editorial Crisp',
    effects: { brightness: 100, contrast: 122, saturate: 116, grayscale: 0, sepia: 0, hueRotate: 0, blur: 0 },
  },
];

export interface OrnamentPreset {
  id: string;
  name: string;
  category: string;
  defaultColor: string;
  buildSvg: (color: string) => string;
}

export const ORNAMENT_PRESETS: OrnamentPreset[] = [
  {
    id: 'corner-deco',
    name: 'Art Deco Corner',
    category: 'Frames',
    defaultColor: '#1E3A5F',
    buildSvg: (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><path d="M12 148V12h136" stroke="${c}" stroke-width="3.5" stroke-linecap="square"/><path d="M26 132V26h106" stroke="${c}" stroke-width="1.5"/><path d="M12 46h34V12" stroke="${c}" stroke-width="1.5"/><rect x="20" y="20" width="12" height="12" fill="${c}"/></svg>`,
  },
  {
    id: 'botanical-sprig',
    name: 'Eucalyptus Sprig',
    category: 'Botanical',
    defaultColor: '#3B5E42',
    buildSvg: (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><path d="M24 142C52 108 86 72 136 22" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="64" cy="78" rx="18" ry="9" transform="rotate(-55 64 78)" stroke="${c}" stroke-width="1.8" fill="${c}" fill-opacity="0.16"/><ellipse cx="94" cy="86" rx="18" ry="9" transform="rotate(20 94 86)" stroke="${c}" stroke-width="1.8" fill="${c}" fill-opacity="0.16"/><ellipse cx="90" cy="48" rx="16" ry="8" transform="rotate(-52 90 48)" stroke="${c}" stroke-width="1.8" fill="${c}" fill-opacity="0.16"/><ellipse cx="118" cy="56" rx="15" ry="7.5" transform="rotate(18 118 56)" stroke="${c}" stroke-width="1.8" fill="${c}" fill-opacity="0.16"/><ellipse cx="44" cy="108" rx="16" ry="8" transform="rotate(-50 44 108)" stroke="${c}" stroke-width="1.8" fill="${c}" fill-opacity="0.16"/><ellipse cx="68" cy="116" rx="16" ry="8" transform="rotate(22 68 116)" stroke="${c}" stroke-width="1.8" fill="${c}" fill-opacity="0.16"/></svg>`,
  },
  {
    id: 'celestial-star',
    name: 'Solstice Starburst',
    category: 'Emblems',
    defaultColor: '#B8893A',
    buildSvg: (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><path d="M80 12L91 69L148 80L91 91L80 148L69 91L12 80L69 69L80 12Z" fill="${c}" fill-opacity="0.14" stroke="${c}" stroke-width="2"/><path d="M80 34L86 74L126 80L86 86L80 126L74 86L34 80L74 74L80 34Z" fill="${c}"/><circle cx="80" cy="80" r="34" stroke="${c}" stroke-width="1.2" stroke-dasharray="3 4"/></svg>`,
  },
  {
    id: 'laurel-arc',
    name: 'Laurel Wreath Arc',
    category: 'Botanical',
    defaultColor: '#2B5B84',
    buildSvg: (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><path d="M22 118C32 62 72 28 134 24" stroke="${c}" stroke-width="2" stroke-linecap="round"/><path d="M44 96C34 86 34 74 44 68C52 78 52 88 44 96Z" fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="1.5"/><path d="M68 68C60 56 64 44 74 40C80 52 78 62 68 68Z" fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="1.5"/><path d="M98 46C94 34 100 24 112 22C114 34 108 44 98 46Z" fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="1.5"/><path d="M56 106C68 106 78 100 80 90C68 90 60 96 56 106Z" fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="1.5"/><path d="M82 78C94 78 104 72 106 62C94 62 86 68 82 78Z" fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="1.5"/></svg>`,
  },
  {
    id: 'wax-seal',
    name: 'Atelier Press Seal',
    category: 'Emblems',
    defaultColor: '#A34828',
    buildSvg: (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><circle cx="80" cy="80" r="62" stroke="${c}" stroke-width="2.5" fill="${c}" fill-opacity="0.1"/><circle cx="80" cy="80" r="52" stroke="${c}" stroke-width="1.2" stroke-dasharray="4 3"/><circle cx="80" cy="80" r="36" stroke="${c}" stroke-width="1.5"/><path d="M80 52v56M52 80h56" stroke="${c}" stroke-width="1.5"/><circle cx="80" cy="80" r="7" fill="${c}"/></svg>`,
  },
  {
    id: 'floral-corner',
    name: 'Pressed Wildflower',
    category: 'Botanical',
    defaultColor: '#8E3E4E',
    buildSvg: (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><path d="M36 142C44 106 68 82 88 64" stroke="${c}" stroke-width="2" stroke-linecap="round"/><circle cx="96" cy="54" r="10" fill="${c}" fill-opacity="0.25" stroke="${c}" stroke-width="1.6"/><ellipse cx="96" cy="30" rx="8" ry="15" stroke="${c}" stroke-width="1.6" fill="${c}" fill-opacity="0.12"/><ellipse cx="120" cy="54" rx="15" ry="8" stroke="${c}" stroke-width="1.6" fill="${c}" fill-opacity="0.12"/><ellipse cx="96" cy="78" rx="8" ry="15" stroke="${c}" stroke-width="1.6" fill="${c}" fill-opacity="0.12"/><ellipse cx="72" cy="54" rx="15" ry="8" stroke="${c}" stroke-width="1.6" fill="${c}" fill-opacity="0.12"/><path d="M54 114C34 108 26 94 34 86C48 92 56 102 54 114Z" stroke="${c}" stroke-width="1.6" fill="${c}" fill-opacity="0.15"/></svg>`,
  },
  {
    id: 'geo-diamond',
    name: 'Geometric Filigree',
    category: 'Frames',
    defaultColor: '#1B1B19',
    buildSvg: (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><polygon points="80,14 146,80 80,146 14,80" stroke="${c}" stroke-width="2.2" fill="none"/><polygon points="80,32 128,80 80,128 32,80" stroke="${c}" stroke-width="1.2" fill="${c}" fill-opacity="0.06"/><circle cx="80" cy="14" r="4" fill="${c}"/><circle cx="146" cy="80" r="4" fill="${c}"/><circle cx="80" cy="146" r="4" fill="${c}"/><circle cx="14" cy="80" r="4" fill="${c}"/></svg>`,
  },
  {
    id: 'fine-rule-corner',
    name: 'Double Hairline Bracket',
    category: 'Frames',
    defaultColor: '#6D6A62',
    buildSvg: (c) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><path d="M16 144V16h128" stroke="${c}" stroke-width="2"/><path d="M24 144V24h120" stroke="${c}" stroke-width="1"/><circle cx="24" cy="24" r="3" fill="${c}"/></svg>`,
  },
];

export function buildOrnamentDataUrl(presetId: string, color?: string): string {
  const preset = ORNAMENT_PRESETS.find((p) => p.id === presetId) ?? ORNAMENT_PRESETS[0];
  const svg = preset.buildSvg(color || preset.defaultColor);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getDefaultTheme(paletteId = 'archival-linen'): ThemeStyle {
  const palette = COLOR_PALETTES.find((p) => p.id === paletteId) ?? COLOR_PALETTES[0];
  return {
    paletteId: palette.id,
    backgroundColor: palette.backgroundColor,
    surfaceColor: palette.surfaceColor,
    textColor: palette.textColor,
    mutedTextColor: palette.mutedTextColor,
    accentColor: palette.accentColor,
    gridLineColor: palette.gridLineColor,
    weekendBgColor: palette.weekendBgColor,
    headingFont: 'Fraunces',
    bodyFont: 'Plus Jakarta Sans',
    notesFont: 'Plus Jakarta Sans',
    headingScale: 1,
    dateFontSizePt: 11,
    gridStyle: 'full-grid',
    gridLineWidthPt: 0.5,
    outerBorderWidthPt: 1,
    outerBorderColor: palette.outerBorderColor,
    dateAlignH: 'right',
    dateAlignV: 'top',
    headerAlign: 'left',
  };
}

export interface PresetLayoutGeometry {
  id: LayoutPresetId;
  name: string;
  supportedFormats: CalendarFormat[];
  photo: { visible: boolean; x: number; y: number; w: number; h: number };
  header: { visible: boolean; x: number; y: number; w: number; h: number };
  grid: { x: number; y: number; w: number; h: number };
}

export const LAYOUT_PRESETS: PresetLayoutGeometry[] = [
  {
    id: 'editorial-top',
    name: 'Editorial Top Photo',
    supportedFormats: ['spiral-wall', 'spiral-desk'],
    photo: { visible: true, x: 0, y: 0, w: 100, h: 46 },
    header: { visible: true, x: 0, y: 48, w: 100, h: 9 },
    grid: { x: 0, y: 58, w: 100, h: 42 },
  },
  {
    id: 'split-left',
    name: 'Split Photo Left',
    supportedFormats: ['spiral-wall', 'spiral-desk'],
    photo: { visible: true, x: 0, y: 0, w: 46, h: 100 },
    header: { visible: true, x: 50, y: 0, w: 50, h: 15 },
    grid: { x: 50, y: 17, w: 50, h: 83 },
  },
  {
    id: 'split-right',
    name: 'Split Photo Right',
    supportedFormats: ['spiral-wall', 'spiral-desk'],
    photo: { visible: true, x: 54, y: 0, w: 46, h: 100 },
    header: { visible: true, x: 0, y: 0, w: 50, h: 15 },
    grid: { x: 0, y: 17, w: 50, h: 83 },
  },
  {
    id: 'gallery-frame',
    name: 'Framed Gallery',
    supportedFormats: ['spiral-wall', 'spiral-desk'],
    photo: { visible: true, x: 8, y: 3, w: 84, h: 42 },
    header: { visible: true, x: 8, y: 47, w: 84, h: 8 },
    grid: { x: 4, y: 57, w: 92, h: 41 },
  },
  {
    id: 'minimal-type',
    name: 'Typographic Grid',
    supportedFormats: ['spiral-wall', 'spiral-desk'],
    photo: { visible: false, x: 0, y: 0, w: 40, h: 30 },
    header: { visible: true, x: 0, y: 2, w: 100, h: 16 },
    grid: { x: 0, y: 21, w: 100, h: 79 },
  },
  {
    id: 'full-bleed-header',
    name: 'Cinema Banner',
    supportedFormats: ['spiral-wall', 'spiral-desk'],
    photo: { visible: true, x: 0, y: 0, w: 100, h: 36 },
    header: { visible: true, x: 0, y: 38, w: 100, h: 9 },
    grid: { x: 0, y: 49, w: 100, h: 51 },
  },
  {
    id: 'sheet-3x4',
    name: 'Year Poster 3×4',
    supportedFormats: ['single-sheet'],
    photo: { visible: true, x: 0, y: 0, w: 100, h: 20 },
    header: { visible: true, x: 0, y: 21.5, w: 100, h: 7.5 },
    grid: { x: 0, y: 30.5, w: 100, h: 69.5 },
  },
  {
    id: 'sheet-4x3',
    name: 'Wide Poster 4×3',
    supportedFormats: ['single-sheet'],
    photo: { visible: true, x: 0, y: 0, w: 30, h: 100 },
    header: { visible: true, x: 33, y: 0, w: 67, h: 12 },
    grid: { x: 33, y: 14, w: 67, h: 86 },
  },
  {
    id: 'sheet-banner',
    name: 'Typographic Year Sheet',
    supportedFormats: ['single-sheet'],
    photo: { visible: false, x: 0, y: 0, w: 100, h: 18 },
    header: { visible: true, x: 0, y: 0, w: 100, h: 12 },
    grid: { x: 0, y: 14, w: 100, h: 86 },
  },
];

const MONTH_CAPTIONS = [
  'Nordic Alpine Ridge · Winter Stillness',
  'Frost & Pale Dawn · Quiet Horizon',
  'Early Magnolia · Awakening Light',
  'Spring Blossoms · Soft Morning Sky',
  'Botanical Study · May Canopy',
  'Mediterranean Cove · Summer Solstice',
  'Azure Coastline · Golden Afternoon',
  'Limestone Cliffs · Late Summer',
  'Amber Ginkgo · Stone Garden Path',
  'Autumn Maple · Crisp October Air',
  'Misty Cedar Lake · November Dawn',
  'Winter Solstice · Timber Cabin Glow',
  'Annual Fine Art Edition',
];

const MONTH_PHOTO_MAP = [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 5, 2];

export function createMonthLayout(
  monthIndex: number,
  format: CalendarFormat,
  orientation: Orientation,
  theme: ThemeStyle
): MonthLayout {
  const isFlipWall = format === 'spiral-wall' && monthIndex < 12;
  const defaultPresetId: LayoutPresetId =
    format === 'single-sheet'
      ? orientation === 'horizontal'
        ? 'sheet-4x3'
        : 'sheet-3x4'
      : orientation === 'horizontal' && !isFlipWall
      ? 'split-left'
      : 'editorial-top';

  const preset = LAYOUT_PRESETS.find((p) => p.id === defaultPresetId) ?? LAYOUT_PRESETS[0];
  const photoAsset = SEASONAL_GALLERY_PHOTOS[MONTH_PHOTO_MAP[monthIndex] ?? 0];

  // For flip-style spiral-wall calendars, Photo occupies its own full sheet (back of prev leaf)
  // and Header + Grid occupy the full bottom sheet (front of current leaf).
  const photoCoords = isFlipWall
    ? { visible: true, x: 0, y: 0, w: 100, h: 94 }
    : preset.photo;
  const headerCoords = isFlipWall
    ? { visible: true, x: 0, y: 0, w: 100, h: 12 }
    : preset.header;
  const gridCoords = isFlipWall
    ? { x: 0, y: 14, w: 100, h: 86 }
    : preset.grid;

  return {
    monthIndex,
    layoutPreset: preset.id,
    useGlobalStyle: true,
    style: { ...theme },
    photoBlock: {
      visible: photoCoords.visible,
      x: photoCoords.x,
      y: photoCoords.y,
      w: photoCoords.w,
      h: photoCoords.h,
      src: photoAsset.src,
      caption: MONTH_CAPTIONS[monthIndex] ?? '',
      cropX: 50,
      cropY: 50,
      zoom: 1,
      borderRadiusMm: 0,
      effects: { ...DEFAULT_IMAGE_EFFECTS },
    },
    headerBlock: {
      visible: headerCoords.visible,
      x: headerCoords.x,
      y: headerCoords.y,
      w: headerCoords.w,
      h: headerCoords.h,
      subtitle: monthIndex === PAGE_SINGLE_SHEET ? 'Twelve-Month Archival Wall Edition' : MONTH_CAPTIONS[monthIndex] ?? '',
      showYear: true,
      showMonthNumber: true,
    },
    gridBlock: {
      x: gridCoords.x,
      y: gridCoords.y,
      w: gridCoords.w,
      h: gridCoords.h,
      showWeekNumbers: false,
      showAdjacentDays: true,
      showHolidays: true,
      weekdayFormat: 'short',
    },
    cellEntries: {},
    ornaments: [],
    customHolidays: [],
  };
}

export function createFrontCoverLayout(
  year: number,
  title: string,
  theme: ThemeStyle
): MonthLayout {
  const coverElements: CoverElement[] = [
    {
      id: 'cov_year',
      kind: 'text',
      role: 'year',
      label: 'Year',
      x: 6,
      y: 2,
      w: 88,
      h: 8,
      zIndex: 2,
      text: String(year),
      fontFamily: theme.bodyFont,
      fontSizePt: 14,
      fontWeight: 600,
      textAlign: 'center',
      verticalAlign: 'middle',
      color: theme.accentColor,
      letterSpacingEm: 0.28,
      lineHeight: 1.2,
    },
    {
      id: 'cov_title',
      kind: 'text',
      role: 'title',
      label: 'Calendar Title',
      x: 4,
      y: 10,
      w: 92,
      h: 11,
      zIndex: 3,
      text: title.replace(new RegExp(`^${year}\\s*`), '') || 'Archival Wall Calendar',
      fontFamily: theme.headingFont,
      fontSizePt: 30,
      fontWeight: 600,
      textAlign: 'center',
      verticalAlign: 'middle',
      color: theme.textColor,
      letterSpacingEm: -0.01,
      lineHeight: 1.12,
    },
    {
      id: 'cov_hero_img',
      kind: 'image',
      role: 'custom',
      label: 'Cover Artwork',
      x: 6,
      y: 23,
      w: 88,
      h: 53,
      zIndex: 1,
      src: SEASONAL_GALLERY_PHOTOS[2].src,
      objectFit: 'cover',
      borderRadiusMm: 0,
      opacity: 1,
    },
    {
      id: 'cov_subtitle',
      kind: 'text',
      role: 'subtitle',
      label: 'Subtitle',
      x: 10,
      y: 79,
      w: 80,
      h: 7,
      zIndex: 4,
      text: 'Twelve Seasons in Fine Art Medium-Format Photography',
      fontFamily: theme.notesFont,
      fontSizePt: 11,
      fontWeight: 400,
      textAlign: 'center',
      verticalAlign: 'middle',
      color: theme.mutedTextColor,
      letterSpacingEm: 0.02,
      lineHeight: 1.4,
    },
    {
      id: 'cov_designer',
      kind: 'text',
      role: 'designer',
      label: 'Designer Credit',
      x: 14,
      y: 89,
      w: 72,
      h: 6,
      zIndex: 5,
      text: 'Designed by FolioPress Studio',
      fontFamily: theme.bodyFont,
      fontSizePt: 9,
      fontWeight: 500,
      textAlign: 'center',
      verticalAlign: 'middle',
      color: theme.textColor,
      letterSpacingEm: 0.08,
      lineHeight: 1.3,
    },
  ];

  return {
    monthIndex: PAGE_FRONT_COVER,
    layoutPreset: 'cover-editorial',
    useGlobalStyle: true,
    style: { ...theme },
    photoBlock: {
      visible: false,
      x: 0,
      y: 0,
      w: 100,
      h: 50,
      src: SEASONAL_GALLERY_PHOTOS[2].src,
      caption: '',
      cropX: 50,
      cropY: 50,
      zoom: 1,
      borderRadiusMm: 0,
      effects: { ...DEFAULT_IMAGE_EFFECTS },
    },
    headerBlock: {
      visible: false,
      x: 0,
      y: 0,
      w: 100,
      h: 10,
      subtitle: '',
      showYear: true,
      showMonthNumber: false,
    },
    gridBlock: {
      x: 0,
      y: 50,
      w: 100,
      h: 50,
      showWeekNumbers: false,
      showAdjacentDays: false,
      showHolidays: false,
      weekdayFormat: 'short',
    },
    cellEntries: {},
    ornaments: [],
    customHolidays: [],
    coverElements,
  };
}

export function createBackCoverLayout(
  year: number,
  title: string,
  theme: ThemeStyle
): MonthLayout {
  const coverElements: CoverElement[] = [
    {
      id: 'back_desc',
      kind: 'text',
      role: 'description',
      label: 'Calendar Description',
      x: 4,
      y: 2,
      w: 92,
      h: 11,
      zIndex: 2,
      text: `${title} — A curated twelve-month archival wall edition celebrating quiet seasonal landscapes, crisp Swiss typography, and generous daily writing space.`,
      fontFamily: theme.notesFont,
      fontSizePt: 9.5,
      fontWeight: 400,
      textAlign: 'center',
      verticalAlign: 'middle',
      color: theme.textColor,
      letterSpacingEm: 0.01,
      lineHeight: 1.45,
    },
    {
      id: 'back_publisher',
      kind: 'text',
      role: 'publisher',
      label: 'Publisher Info',
      x: 6,
      y: 83,
      w: 88,
      h: 7,
      zIndex: 3,
      text: 'Published by FolioPress Editions · Printed on FSC-Certified 250gsm Archival Matte Stock · Twin-Loop Wire-O Bound',
      fontFamily: theme.bodyFont,
      fontSizePt: 8.5,
      fontWeight: 500,
      textAlign: 'center',
      verticalAlign: 'middle',
      color: theme.mutedTextColor,
      letterSpacingEm: 0.02,
      lineHeight: 1.4,
    },
    {
      id: 'back_copyright',
      kind: 'text',
      role: 'copyright',
      label: 'Copyright Info',
      x: 10,
      y: 92,
      w: 80,
      h: 5,
      zIndex: 4,
      text: `© ${year} FolioPress Studio. All rights reserved. ISBN 978-0-00000-000-0`,
      fontFamily: theme.notesFont,
      fontSizePt: 8,
      fontWeight: 400,
      textAlign: 'center',
      verticalAlign: 'middle',
      color: theme.mutedTextColor,
      letterSpacingEm: 0.03,
      lineHeight: 1.3,
    },
  ];

  return {
    monthIndex: PAGE_BACK_COVER,
    layoutPreset: 'back-overview',
    useGlobalStyle: true,
    style: { ...theme },
    photoBlock: {
      visible: false,
      x: 0,
      y: 0,
      w: 100,
      h: 30,
      src: SEASONAL_GALLERY_PHOTOS[0].src,
      caption: '',
      cropX: 50,
      cropY: 50,
      zoom: 1,
      borderRadiusMm: 0,
      effects: { ...DEFAULT_IMAGE_EFFECTS },
    },
    headerBlock: {
      visible: false,
      x: 0,
      y: 0,
      w: 100,
      h: 10,
      subtitle: '',
      showYear: true,
      showMonthNumber: false,
    },
    gridBlock: {
      x: 0,
      y: 50,
      w: 100,
      h: 50,
      showWeekNumbers: false,
      showAdjacentDays: false,
      showHolidays: false,
      weekdayFormat: 'narrow',
    },
    cellEntries: {},
    ornaments: [],
    customHolidays: [],
    coverElements,
    thumbnailGrid: {
      visible: true,
      x: 4,
      y: 15,
      w: 92,
      h: 65,
      columns: 3,
      showMonthNames: true,
      showMiniDates: false,
    },
  };
}

/** Ensures legacy saved projects receive Front Cover (13) and Back Cover (14) seamlessly */
export function ensureProjectPages(project: CalendarProject): CalendarProject {
  const months = { ...project.months };
  let changed = false;
  if (!months[PAGE_FRONT_COVER]) {
    months[PAGE_FRONT_COVER] = createFrontCoverLayout(
      project.year,
      project.title,
      project.globalTheme
    );
    changed = true;
  }
  if (!months[PAGE_BACK_COVER]) {
    months[PAGE_BACK_COVER] = createBackCoverLayout(
      project.year,
      project.title,
      project.globalTheme
    );
    changed = true;
  }
  return changed ? { ...project, months } : project;
}

export function createStarterProject(year = 2027, title = '2027 Archival Wall Calendar'): CalendarProject {
  const globalTheme = getDefaultTheme('archival-linen');
  const format: CalendarFormat = 'spiral-wall';
  const orientation: Orientation = 'vertical';
  const months: Record<number, MonthLayout> = {};

  for (let m = 0; m <= 12; m++) {
    months[m] = createMonthLayout(m, m === 12 ? 'single-sheet' : format, orientation, globalTheme);
  }
  months[PAGE_FRONT_COVER] = createFrontCoverLayout(year, title, globalTheme);
  months[PAGE_BACK_COVER] = createBackCoverLayout(year, title, globalTheme);

  return {
    id: `proj_${Date.now().toString(36)}`,
    title,
    year,
    format,
    orientation,
    paperSize: 'letter',
    customWidthMm: 215.9,
    customHeightMm: 279.4,
    weekStart: 'sunday',
    holidayRegion: 'US',
    marginMm: 14,
    bleedMm: 3,
    showCropMarks: true,
    showSpiralHoles: true,
    globalTheme,
    months,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}
