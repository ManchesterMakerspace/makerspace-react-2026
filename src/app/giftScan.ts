// Imported before the router and app bootstrap. A scan is never a navigation state,
// a login destination, or a stored credential. A blank value means "scan again".
let pending: string | undefined;
let account: string | undefined;
let expiry: number;
let revision = 0;
const listeners = new Set<() => void>();
export const scanRevision = () => revision;
export function subscribeToScans(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function clearGift() {
  pending = undefined;
  account = undefined;
  window.clearTimeout(expiry);
}

export function captureGift() {
  const { pathname, search, hash } = window.location;
  if (!hash.startsWith('#gift=')) return;
  window.history.replaceState(window.history.state, '', pathname + search);
  clearGift();
  if (pathname !== '/signup') return;
  rememberScan(hash);
  revision++;
  listeners.forEach(listener => listener());
}

function rememberScan(hash: string) {
  pending = /^#gift=([0-9]{14})$/.exec(hash)?.[1] ?? '';
  expiry = window.setTimeout(clearGift, 15 * 60 * 1000);
}

// In-app scans never put the fragment in history or the external-link prompt.
export function capturePortalQr(value: string, origin: string, memberId: string) {
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return false;
  }
  if (url.origin !== new URL(origin).origin || url.username || url.password ||
      url.pathname !== '/signup' || !url.hash.startsWith('#gift=')) return false;
  clearGift();
  rememberScan(url.hash);
  bindGiftAccount(memberId);
  return true;
}

export function bindGiftAccount(id?: string) {
  if (pending === undefined) return;
  if (account && id !== account) clearGift();
  else account = id;
}

export const scannedGift = () => pending;

captureGift();
// A second QR opened on /signup can navigate within the same document.
// Scrub before the router observes the URL, including browsers that emit both events.
window.addEventListener('popstate', captureGift, true);
window.addEventListener('hashchange', event => {
  if (event.newURL?.includes('#gift=') || event.oldURL?.includes('#gift=')) event.stopImmediatePropagation();
  captureGift();
}, true);
window.addEventListener('pagehide', clearGift);
