import { colors } from './colors';

/**
 * Semantic theme — use this for navigation, status bar, and new UI.
 * Swapping `colors` (or pointing `theme.colors` at another palette) updates the app.
 */
export const theme = {
  colors,

  statusBar: {
    barStyle: 'dark-content' as const,
    backgroundColor: colors.bgPrimary,
  },

  navigation: {
    headerBackground: colors.bgSurface2,
    headerTint: colors.accentCyan,
    /** Admin stack keeps a distinct header tint */
    adminHeaderTint: colors.accentWarn,
    contentBackground: colors.bgPrimary,
  },

  input: {
    border: colors.borderCyan,
    borderFocused: colors.borderFocus,
    placeholder: colors.textTertiary,
    background: colors.bgSurface,
  },

  button: {
    primaryBg: colors.accentCyan,
    primaryText: colors.textWhite,
    secondaryBg: colors.accentLightBlue,
    secondaryText: colors.textPrimary,
  },
} as const;

export type AppTheme = typeof theme;
