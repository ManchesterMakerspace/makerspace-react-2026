import { createTheme, Theme } from '@mui/material/styles';

declare module '@mui/material/styles' {
  interface TypeBackground { elevated?: string }
}

export type Mode = 'light' | 'dark';
export const validHue = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 360;

// Keep these page values in sync with the pre-paint scripts in both HTML shells.
export function surfaces(mode: Mode, hue?: number) {
  const dark = mode === 'dark';
  if (!validHue(hue)) return dark
    ? { default: '#121212', paper: '#1e1e1e', elevated: '#272727' }
    : { default: '#ffffff', paper: '#ffffff', elevated: '#ffffff' };
  const tint = (s: number, l: number) => `hsl(${hue}, ${s}%, ${l}%)`;
  return dark
    ? { default: tint(22, 9), paper: tint(9, 13), elevated: tint(6, 16) }
    : { default: tint(55, 97), paper: tint(45, 99), elevated: tint(45, 99) };
}

export function portalTheme(mode: Mode, hue?: number): Theme {
  const dark = mode === 'dark';
  const background = surfaces(mode, hue);
  const { elevated } = background;
  const ink = '#121212';
  const link = dark ? '#90caf9' : validHue(hue) ? '#1565c0' : '#1976d2';
  const focus = dark ? '#90caf9' : '#0d47a1';
  const raised = { backgroundColor: elevated, backgroundImage: 'none' };
  return createTheme({
    palette: {
      mode, background,
      primary: dark ? { main: link, contrastText: ink } : { main: link, contrastText: '#fff' },
      secondary: dark
        ? { main: '#ffb4a5', light: '#ffdad3', dark: '#e89788', contrastText: ink }
        : { main: '#791100', light: '#9e3321', dark: '#510b00', contrastText: '#fff' },
      text: dark ? { primary: '#f5f5f5', secondary: '#bdbdbd' } : { secondary: 'rgba(0,0,0,.65)' },
      // Both the main foreground and its contrastText must be readable. The dark
      // shade also serves as the foreground for translucent notices and chips.
      error: dark ? { main: '#ff9992', dark: '#ff8a80', contrastText: ink }
        : { main: '#c62828', dark: '#a31515', contrastText: '#fff' },
      warning: dark ? { main: '#ffb74d', dark: '#ffa726', contrastText: ink }
        : { main: '#a44800', dark: '#823900', contrastText: '#fff' },
      info: dark ? { main: '#81d4fa', dark: '#64c7f2', contrastText: ink }
        : { main: '#01649b', dark: '#015184', contrastText: '#fff' },
      success: dark ? { main: '#81c784', dark: '#74bf79', contrastText: ink }
        : { main: '#2e7d32', dark: '#1b5e20', contrastText: '#fff' },
    },
    components: {
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none', overflowWrap: 'anywhere' } } },
      // Cards break text anywhere so long values fit. In a table that also lets a
      // column shrink below its longest word, splitting prices and headings.
      MuiTableCell: { styleOverrides: { root: { overflowWrap: 'break-word' } } },
      MuiAppBar: { styleOverrides: { root: { backgroundColor: dark ? elevated : background.paper } } },
      MuiDialog: { styleOverrides: { paper: { ...raised, '@media (max-width:599.95px)': {
        margin: 12, maxWidth: 'calc(100% - 24px)', '&.MuiDialog-paperFullWidth': { width: 'calc(100% - 24px)' },
        '&.MuiDialog-paperFullScreen': { margin: 0, maxWidth: '100%', width: '100%' },
      } } } },
      MuiPopover: { styleOverrides: { paper: raised } },
      MuiDialogActions: { defaultProps: { disableSpacing: true }, styleOverrides: { root: { gap: 8, flexWrap: 'wrap' } } },
      MuiButtonBase: { styleOverrides: { root: { '&.Mui-focusVisible': { outline: '3px solid ' + focus, outlineOffset: 2 } } } },
      MuiButton: { styleOverrides: { root: { overflowWrap: 'anywhere' } } },
      MuiLink: { styleOverrides: { root: ({ ownerState }) => !ownerState.color || ownerState.color === 'primary'
        ? { color: link } : {} } },
      MuiTabs: { defaultProps: { allowScrollButtonsMobile: true } },
      MuiTab: { styleOverrides: { root: { '&.Mui-selected': { color: link } } } },
      MuiOutlinedInput: { styleOverrides: { notchedOutline: { borderColor: dark ? '#999' : '#777' } } },
    },
  });
}

// Standalone fixtures and the untinted default use the same theme factory.
export const theme = portalTheme('light');
