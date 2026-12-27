import * as React from 'react';
import { loadClientConfig } from 'api/clientConfig';
import { giftOptions, giftReadiness } from 'api/giftCertificates';

export function useGiftRequest<T>(load: () => Promise<T>) {
  const [data, setData] = React.useState<T>();
  const [failed, setFailed] = React.useState(false);
  const [revision, refresh] = React.useReducer(n => n + 1, 0);

  React.useEffect(() => {
    let current = true;
    setData(undefined);
    setFailed(false);
    load().then(value => { if (current) setData(value); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [load, revision]);

  return { data, failed, refresh };
}

export function useGiftFeature(refresh = false) {
  return useGiftRequest(React.useCallback(async () =>
    (await loadClientConfig({ refresh })).gift_certificates_enabled === true, [refresh]));
}

// Signup can begin before login. Read the current maintenance setting instead
// of using the app's cached startup configuration for a new signup.
export function useSignupGifts(canManageBilling: boolean) {
  return useGiftRequest(React.useCallback(async () => {
    const config = await loadClientConfig({ refresh: true });
    if (!config.gift_certificates_enabled) return false;
    if (config.gift_certificate_redemption_enabled) return true;
    // A staff member may bypass an off switch, but never a missing prerequisite.
    return canManageBilling && (await giftReadiness()).redemption.blockers.length === 0;
  }, [canManageBilling]));
}

export function useGiftOptions(memberId?: string) {
  return useGiftRequest(React.useCallback(() => giftOptions(memberId), [memberId]));
}
