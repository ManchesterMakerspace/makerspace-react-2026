import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { getContrastRatio, useTheme } from '@mui/material/styles';
import { AppearanceContext, AppearanceProvider } from 'app/Appearance';
import { portalTheme, surfaces, validHue } from 'app/theme';
import { loadClientConfig } from 'api/clientConfig';

jest.mock('api/clientConfig', () => ({ loadClientConfig: jest.fn() }));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const config = loadClientConfig as jest.Mock;
const key = 'makerspace.appearance';
const hueKey = 'makerspace.backgroundHue';

describe('device appearance', () => {
  const originalMedia = window.matchMedia;
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let appearance: React.ContextType<typeof AppearanceContext>;
  let media: { matches: boolean; addEventListener: jest.Mock; removeEventListener: jest.Mock };
  const Probe = () => {
    appearance = React.useContext(AppearanceContext);
    return <span>{useTheme().palette.background.paper}</span>;
  };
  const render = async () => {
    await act(async () => root.render(<AppearanceProvider><Probe /></AppearanceProvider>));
  };
  beforeEach(() => {
    localStorage.clear();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    media = { matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() };
    window.matchMedia = jest.fn(() => media as unknown as MediaQueryList);
    config.mockResolvedValue({ background_hue: 0 });
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    window.matchMedia = originalMedia;
    jest.restoreAllMocks();
    localStorage.clear();
    delete document.documentElement.dataset.appearance;
    document.documentElement.removeAttribute('style');
    document.head.querySelectorAll('meta[name="theme-color"],meta[name="background-hue"]').forEach(el => el.remove());
  });
  it('tracks the OS in System, syncs explicit choices and returns to System after clearing storage', async () => {
    localStorage.setItem(key, 'corrupt');
    await render();
    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    expect(appearance.choice).toBe('system');
    expect(host.textContent).toBe(surfaces('dark', 0).paper);
    expect(localStorage.getItem(hueKey)).toBe('0');
    const refresh = media.addEventListener.mock.calls.find(([event]) => event === 'change')[1];
    act(() => { media.matches = false; refresh(); });
    expect(document.documentElement.dataset.appearance).toBe('light');
    act(() => appearance.choose('dark'));
    expect(localStorage.getItem(key)).toBe('dark');
    act(() => { refresh(); });
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(surfaces('dark', 0).default);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'light' })); });
    act(() => { media.matches = true; refresh(); });
    expect(document.documentElement.style.colorScheme).toBe('light');
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: null })); });
    expect(document.documentElement.style.colorScheme).toBe('dark');
    act(() => root.render(null));
    expect(media.removeEventListener).toHaveBeenCalledWith('change', refresh);
  });
  it('uses the server hue on failed config and tolerates inaccessible storage and missing media queries', async () => {
    const meta = document.createElement('meta');
    meta.name = 'background-hue';
    meta.content = '359';
    document.head.appendChild(meta);
    window.matchMedia = undefined;
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('blocked'); });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('blocked'); });
    config.mockRejectedValue(new Error('offline'));
    await render();
    expect(host.textContent).toBe(surfaces('light', 359).paper);
    act(() => appearance.choose('dark'));
    expect(host.textContent).toBe(surfaces('dark', 359).paper);
  });
  it('discards a previous cached hue on an untinted response', async () => {
    localStorage.setItem(key, 'light');
    localStorage.setItem(hueKey, '57');
    config.mockResolvedValue({});
    await render();
    expect(host.textContent).toBe(surfaces('light').paper);
    expect(localStorage.getItem(hueKey)).toBeNull();
  });
});

describe('palette', () => {
  it('accepts only integer hue values from 0 through 359', () => {
    for (const hue of [360, -1, 240.6, null, '90', Infinity, NaN, undefined]) expect(validHue(hue)).toBe(false);
    expect(surfaces('dark', 360)).toEqual(surfaces('dark'));
  });
  it.each(['light', 'dark'] as const)('keeps enabled %s mode colors legible across all deployment hues', mode => {
    const { palette } = portalTheme(mode, 0);
    const roles = [palette.primary, palette.secondary, palette.info, palette.error, palette.warning, palette.success];
    let minimum = Infinity;
    for (let hue = 0; hue < 360; hue++) {
      for (const surface of Object.values(surfaces(mode, hue))) {
        for (const color of roles) minimum = Math.min(minimum, getContrastRatio(color.main, surface));
      }
    }
    expect(minimum).toBeGreaterThanOrEqual(4.5);
    for (const color of roles) expect(getContrastRatio(color.main, color.contrastText)).toBeGreaterThanOrEqual(4.5);
  });
});
