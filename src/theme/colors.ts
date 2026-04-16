/**
 * Centralized color tokens — light blue theme.
 * Prefer importing `theme` from `./theme` for semantic names; `colors` keeps
 * legacy keys used across screens so existing components update together.
 *
 * To swap palettes later: change values here (or replace `colors` in theme.ts).
 */

export const colors = {
  /** App canvas */
  bgPrimary: '#EAF4FB',
  /** Cards / panels */
  bgSurface: '#FFFFFF',
  bgSurface2: '#DCECF7',
  bgSurface3: '#C9E2F2',
  bgCard: '#F5FAFE',

  /**
   * Primary interactive — buttons, links, icons, focus rings.
   * Darker than accentLightBlue for contrast on white / light blue.
   */
  accentCyan: '#2180C4',
  /** Soft light blue — highlights, selected backgrounds, secondary emphasis */
  accentLightBlue: '#ADD8E6',
  accentGreen: '#0D9F6E',
  accentPurple: '#6D4BD9',
  accentPurpleDark: '#5B38C7',
  accentWarn: '#D97706',
  accentDanger: '#DC2626',

  textPrimary: '#15283A',
  textSecondary: '#4A6578',
  textTertiary: '#6B8299',
  textWhite: '#FFFFFF',

  borderCyan: '#9EC5E8',
  borderFocus: '#2180C4',
  borderPurple: '#B8A6F0',
  borderDanger: '#F9A8A8',

  chipIssuedBg: '#FFF7E6',
  chipIssuedText: '#B45309',
  chipReturnedBg: '#E8F8F0',
  chipReturnedText: '#047857',
  chipMissingBg: '#FEF0F2',
  chipMissingText: '#BE123C',
  chipPurpleBg: '#EDE9FE',

  navActiveInfra: '#6D4BD9',
  navActiveTl: '#2180C4',
  navInactive: '#94A3B8',

  black: '#000000',
  white: '#FFFFFF',
};
