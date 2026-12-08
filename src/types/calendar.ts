export type CalendarFormat = 'spiral-wall' | 'spiral-desk' | 'single-sheet';
export type Orientation = 'vertical' | 'horizontal';
export type PaperSizeId = 'letter' | 'a4' | 'tabloid' | 'a3' | 'square-12' | 'custom';
export type WeekStart = 'sunday' | 'monday';
export type HolidayRegion = 'US' | 'UK' | 'CA' | 'AU' | 'INTL' | 'NONE';
export type GridStyle = 'full-grid' | 'horizontal-lines' | 'boxed-cells' | 'minimal';
export type AlignH = 'left' | 'center' | 'right';
export type AlignV = 'top' | 'middle' | 'bottom';
export type WeekdayFormat = 'short' | 'full' | 'narrow';
export type DuplexFlipEdge = 'short-edge' | 'long-edge';
export type SpiralWallViewMode = 'spread' | 'photo-side' | 'dates-side';

export type LayoutPresetId =
  | 'editorial-top'
  | 'split-left'
  | 'split-right'
  | 'gallery-frame'
  | 'minimal-type'
  | 'full-bleed-header'
  | 'sheet-3x4'
  | 'sheet-4x3'
  | 'sheet-banner'
  | 'cover-editorial'
  | 'back-overview';

export const PAGE_SINGLE_SHEET = 12;
export const PAGE_FRONT_COVER = 13;
export const PAGE_BACK_COVER = 14;

export interface BlockRect {
  /** Percentage of trim/printable area width (0 - 100) */
  x: number;
  /** Percentage of trim/printable area height (0 - 100) */
  y: number;
  /** Percentage of trim/printable area width (5 - 100) */
  w: number;
  /** Percentage of trim/printable area height (5 - 100) */
  h: number;
}

export interface ImageEffects {
  brightness: number; // 50 - 150 (100 default)
  contrast: number;   // 50 - 150 (100 default)
  saturate: number;   // 0 - 200 (100 default)
  grayscale: number;  // 0 - 100 (0 default)
  sepia: number;      // 0 - 100 (0 default)
  hueRotate: number;  // -180 - 180 (0 default)
  blur: number;       // 0 - 5 (0 default)
}

export interface PhotoBlockConfig extends BlockRect {
  visible: boolean;
  src: string;
  caption: string;
  cropX: number; // 0 - 100 (50 center)
  cropY: number; // 0 - 100 (50 center)
  zoom: number;  // 1 - 2.5 (1 default)
  borderRadiusMm: number;
  effects: ImageEffects;
}

export interface HeaderBlockConfig extends BlockRect {
  visible: boolean;
  subtitle: string;
  showYear: boolean;
  showMonthNumber: boolean;
}

export interface GridBlockConfig extends BlockRect {
  showWeekNumbers: boolean;
  showAdjacentDays: boolean;
  showHolidays: boolean;
  weekdayFormat: WeekdayFormat;
}

export interface ThemeStyle {
  paletteId: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  accentColor: string;
  gridLineColor: string;
  weekendBgColor: string;
  headingFont: string;
  bodyFont: string;
  notesFont: string;
  headingScale: number; // 0.7 - 1.5
  dateFontSizePt: number; // 7 - 24
  gridStyle: GridStyle;
  gridLineWidthPt: number; // 0 - 3
  outerBorderWidthPt: number; // 0 - 4
  outerBorderColor: string;
  dateAlignH: AlignH;
  dateAlignV: AlignV;
  headerAlign: AlignH;
}

export interface CellEventItem {
  id: string;
  title: string;
  kind: 'event' | 'holiday' | 'birthday' | 'reminder';
  color?: string;
}

export interface CellEntry {
  day: number;
  label: string;
  events?: CellEventItem[];
  imageSrc?: string;
  imageFit: 'cover' | 'badge';
  imageScale: number; // 0.3 - 1.2
  imageOpacity: number; // 0.15 - 1
  accentColor?: string;
}

export interface BorderOrnament {
  id: string;
  name: string;
  src: string; // Transparent PNG data URL or built-in SVG data URL
  isVectorPreset?: boolean;
  presetId?: string;
  tintColor?: string;
  x: number; // % of page width (center anchor)
  y: number; // % of page height (center anchor)
  width: number; // % of page width
  height: number; // % of page height
  rotation: number; // degrees -180 to 180
  opacity: number; // 0.1 to 1
  flipX?: boolean;
  flipY?: boolean;
  zIndex: number;
  /** For spiral-wall two-page spreads: place on top photo side or bottom dates side */
  side?: 'photo' | 'dates';
}

export interface CustomHoliday {
  id: string;
  day: number;
  name: string;
}

export interface CoverElement {
  id: string;
  kind: 'text' | 'image';
  role?: 'title' | 'subtitle' | 'designer' | 'year' | 'description' | 'publisher' | 'copyright' | 'custom';
  label: string;
  x: number; // % of printable area (top-left)
  y: number;
  w: number;
  h: number;
  zIndex: number;
  // Text properties
  text?: string;
  fontFamily?: string;
  fontSizePt?: number;
  fontWeight?: number;
  textAlign?: AlignH;
  verticalAlign?: AlignV;
  color?: string;
  backgroundColor?: string;
  letterSpacingEm?: number;
  lineHeight?: number;
  // Image properties
  src?: string;
  objectFit?: 'cover' | 'contain';
  borderRadiusMm?: number;
  opacity?: number;
}

export interface BackThumbnailGridConfig extends BlockRect {
  visible: boolean;
  columns: 3 | 4;
  showMonthNames: boolean;
  showMiniDates: boolean;
}

export interface MonthLayout {
  monthIndex: number; // 0..11 monthly, 12 single-sheet, 13 front cover, 14 back cover
  layoutPreset: LayoutPresetId;
  useGlobalStyle: boolean;
  style: ThemeStyle;
  photoBlock: PhotoBlockConfig;
  headerBlock: HeaderBlockConfig;
  gridBlock: GridBlockConfig;
  cellEntries: Record<string, CellEntry>; // keyed by day string "1".."31"
  ornaments: BorderOrnament[];
  customHolidays: CustomHoliday[];
  coverElements?: CoverElement[];
  thumbnailGrid?: BackThumbnailGridConfig;
}

export interface CalendarProject {
  id: string;
  ownerId?: string;
  title: string;
  year: number;
  format: CalendarFormat;
  orientation: Orientation;
  paperSize: PaperSizeId;
  customWidthMm: number;
  customHeightMm: number;
  weekStart: WeekStart;
  holidayRegion: HolidayRegion;
  marginMm: number;
  bleedMm: number;
  showCropMarks: boolean;
  showSpiralHoles: boolean;
  globalTheme: ThemeStyle;
  months: Record<number, MonthLayout>; // 0..14
  createdAt?: number;
  updatedAt?: number;
}

export interface HolidayItem {
  day: number;
  name: string;
  isCustom?: boolean;
}

export type SelectedElement =
  | { type: 'none' }
  | { type: 'photo' }
  | { type: 'header' }
  | { type: 'grid' }
  | { type: 'ornament'; id: string }
  | { type: 'cell'; day: number; monthIndex: number }
  | { type: 'cover-element'; id: string }
  | { type: 'back-thumbs' };

export type InspectorTab = 'layout' | 'style' | 'photo' | 'ornaments' | 'cell' | 'cover';
