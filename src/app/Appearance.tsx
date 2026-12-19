import * as React from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { loadClientConfig } from 'api/clientConfig';
import { Mode, portalTheme, validHue } from './theme';
import BaseStyles from './BaseStyles';

export type Preference = Mode | 'system';
const preferenceKey = 'makerspace.appearance';
const hueKey = 'makerspace.backgroundHue';
const systemQuery = '(prefers-color-scheme: dark)';

function preference(value: string | null): Preference {
  return value === 'light' || value === 'dark' ? value : 'system';
}
function initialPreference() {
  try { return preference(localStorage.getItem(preferenceKey)); } catch { return 'system'; }
}
function initialHue() {
  let raw = document.querySelector<HTMLMetaElement>('meta[name="background-hue"]')?.content;
  if (raw === undefined) {
    try { raw = localStorage.getItem(hueKey) ?? undefined; } catch { /* Optional. */ }
  }
  return raw && /^\d{1,3}$/.test(raw) && validHue(Number(raw)) ? Number(raw) : undefined;
}

export const AppearanceContext = React.createContext<{
  choice: Preference; choose: (value: Preference) => void;
}>({ choice: 'system', choose: () => {} });

export function AppearanceProvider({ children }: React.PropsWithChildren) {
  const [choice, setChoice] = React.useState(initialPreference);
  const [hue, setHue] = React.useState(initialHue);
  const media = React.useMemo(() => window.matchMedia?.(systemQuery), []);
  const [systemDark, setSystemDark] = React.useState(!!media?.matches);
  const mode = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
  const theme = React.useMemo(() => portalTheme(mode, hue), [mode, hue]);
  const choose = React.useCallback((value: Preference) => {
    setChoice(value);
    try { localStorage.setItem(preferenceKey, value); } catch { /* Session-only choice. */ }
  }, []);

  React.useEffect(() => {
    let active = true;
    loadClientConfig().then(config => {
      if (!active) return;
      const next = validHue(config.background_hue) ? config.background_hue : undefined;
      setHue(next);
      try {
        if (next === undefined) localStorage.removeItem(hueKey);
        else localStorage.setItem(hueKey, String(next));
      } catch { /* Offline tint is optional. */ }
    }).catch(() => { /* Keep the server-rendered hue when offline. */ });
    return () => { active = false; };
  }, []);

  React.useEffect(() => {
    const refresh = () => setSystemDark(!!media?.matches);
    const storage = (e: StorageEvent) => {
      try { if (e.storageArea && e.storageArea !== window.localStorage) return; } catch { return; }
      if (e.key === preferenceKey || e.key === null) setChoice(preference(e.newValue));
    };
    refresh();
    if (media?.addEventListener) media.addEventListener('change', refresh);
    else media?.addListener?.(refresh);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      if (media?.removeEventListener) media.removeEventListener('change', refresh);
      else media?.removeListener?.(refresh);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [media]);

  React.useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.appearance = mode;
    root.style.colorScheme = mode;
    root.style.backgroundColor = theme.palette.background.default;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = theme.palette.background.default;
  }, [theme, mode]);

  return <AppearanceContext.Provider value={{ choice, choose }}>
    <ThemeProvider theme={theme}>
      <BaseStyles />
      {children}
    </ThemeProvider>
  </AppearanceContext.Provider>;
}
