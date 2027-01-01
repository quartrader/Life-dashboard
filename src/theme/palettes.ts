export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  successSoft: string;
  overlay: string;
}

export interface Palette {
  id: string;
  name: string;
  pro: boolean;
  swatch: string;
  light: ThemeColors;
  dark: ThemeColors;
}

const baseLight = {
  danger: '#C2554D',
  dangerSoft: '#F6E3E0',
  warning: '#C48A2C',
  warningSoft: '#F7EBD5',
  success: '#4F9A78',
  successSoft: '#E0F0E8',
  overlay: 'rgba(20,24,22,0.35)',
  onPrimary: '#FFFFFF',
};
const baseDark = {
  danger: '#E07A70',
  dangerSoft: '#3A2422',
  warning: '#E0AE5A',
  warningSoft: '#3A3020',
  success: '#6FC19A',
  successSoft: '#1F3329',
  overlay: 'rgba(0,0,0,0.55)',
  onPrimary: '#0F1412',
};

function make(id: string, name: string, pro: boolean, accentLight: string, accentDark: string, tintLight: string, tintDark: string, bgLight: string, bgDark: string): Palette {
  return {
    id,
    name,
    pro,
    swatch: accentLight,
    light: {
      ...baseLight,
      bg: bgLight,
      surface: '#FFFFFF',
      surfaceAlt: tintLight,
      border: 'rgba(30,40,35,0.08)',
      text: '#1F2622',
      textMuted: '#5D6762',
      textFaint: '#98A19C',
      primary: accentLight,
      primarySoft: tintLight,
    },
    dark: {
      ...baseDark,
      bg: bgDark,
      surface: '#1A1F1D',
      surfaceAlt: tintDark,
      border: 'rgba(255,255,255,0.08)',
      text: '#EEF1EF',
      textMuted: '#A7B0AB',
      textFaint: '#6C7570',
      primary: accentDark,
      primarySoft: tintDark,
    },
  };
}

const midnight = make('midnight', 'Midnight', false, '#2F8F8A', '#6CC5C0', '#E6F1F0', '#10201F', '#F6F7F8', '#000000');
midnight.dark = { ...midnight.dark, surface: '#070809', surfaceAlt: '#17191C', border: 'rgba(255,255,255,0.2)', text: '#F4F5F6', textMuted: '#A4A9AE', textFaint: '#737A80' };

/** Accents of the home screen cards, tuned for both the black and the light background. */
export const ACCENTS = {
  dark: { blue: '#7FA6F0', teal: '#6CC5C0', amber: '#E5AE5A', purple: '#A892EA', green: '#9CC58A' },
  light: { blue: '#3E68BE', teal: '#237C77', amber: '#9A6614', purple: '#6C54B8', green: '#4C7A39' },
};

export const PALETTES: Palette[] = [
  midnight,
  make('calm', 'Calm Sage', false, '#5B7B6F', '#8DB5A5', '#E8EFEB', '#22302B', '#F5F3EE', '#111513'),
  make('ocean', 'Ocean', true, '#3F6E8C', '#7FB0D0', '#E3EDF3', '#1E2B34', '#F2F5F7', '#0F1418'),
  make('sand', 'Desert Sand', true, '#A0703F', '#D7A574', '#F4EADF', '#33281E', '#F8F4EE', '#15120F'),
  make('lavender', 'Lavender', true, '#76649E', '#B2A2D8', '#ECE8F4', '#2A2536', '#F6F4F8', '#131118'),
  make('rose', 'Rosewood', true, '#A0566A', '#D98EA2', '#F5E5EA', '#36222A', '#F9F4F5', '#161012'),
  make('graphite', 'Graphite', true, '#3E4A52', '#A9B6BF', '#E7EAEC', '#262C30', '#F3F4F5', '#0E1012'),
];

export function getPalette(id: string): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}

/** The palette actually in use: Pro palettes need the entitlement. */
export function resolvePaletteId(id: string, isPro: boolean): string {
  const p = getPalette(id);
  return p.pro && !isPro ? PALETTES[0].id : p.id;
}

/** Colors offered when creating habits/categories. */
export const SWATCHES = ['#7C9A8E', '#5FA38A', '#6B83A6', '#3F8FB0', '#9583B8', '#C98A9E', '#C27E6A', '#C9A15A', '#8C9A5B', '#7A8590'];
