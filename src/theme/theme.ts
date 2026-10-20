import { DefaultTheme } from 'expo-router/react-navigation';

export const colors = {
  primary: '#15803D',
  primaryDark: '#166534',
  primaryLight: '#DCFCE7',
  secondary: '#0F766E',
  background: '#F7FAF7',
  surface: '#FFFFFF',
  surfaceMuted: '#F0FDF4',
  text: '#102016',
  textMuted: '#647067',
  border: '#D9E7DC',
  danger: '#B42318',
  dangerLight: '#FEE4E2',
  warning: '#B54708',
  warningLight: '#FEF0C7',
  info: '#175CD3',
  infoLight: '#D1E9FF',
  success: '#027A48',
  successLight: '#D1FADF',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
};

export const UrbanizeNavigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.primary,
  },
};
