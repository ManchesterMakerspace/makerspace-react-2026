import * as React from 'react';
import GlobalStyles from '@mui/material/GlobalStyles';
import { alpha, useTheme } from '@mui/material/styles';

// Publish the active theme for SCSS, embedded controls and plain HTML. The
// application stylesheet owns the safe-area insets and the Rails banner.
const BaseStyles: React.FC = () => {
  const { palette, typography, shadows } = useTheme();
  const dark = palette.mode === 'dark';
  return <GlobalStyles styles={{
    ':root': {
      '--color-primary': palette.primary.main,
      '--color-success': palette.success.main,
      '--color-error': palette.error.main,
      '--color-warning': palette.warning.main,
      '--color-warning-contrast': palette.warning.contrastText,
      '--color-subtle': palette.action.hover,
      '--color-info': palette.info.main,
      '--color-text': palette.text.primary,
      '--color-text-secondary': palette.text.secondary,
      '--color-paper': palette.background.paper,
      '--color-elevated': palette.background.elevated ?? palette.background.paper,
      '--color-divider': palette.divider,
      '--color-shadow': shadows[3],
      '--color-backdrop': alpha(palette.common.black, dark ? 0.68 : 0.48),
      '--color-overlay': alpha(palette.background.paper, 0.8),
      '--color-focus': dark ? palette.primary.main : palette.primary.dark,
    },
    body: {
      backgroundColor: palette.background.default,
      fontFamily: typography.fontFamily,
      color: palette.text.primary,
    },
    'a:not([class]), a:not([class]):visited': { color: palette.primary.main },
    'a:focus-visible, button:focus-visible, [tabindex]:focus-visible': {
      outline: '3px solid var(--color-focus)', outlineOffset: 2,
    },
  }} />;
};

export default BaseStyles;
