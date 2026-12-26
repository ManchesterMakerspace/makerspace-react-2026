import * as React from 'react';
import { loadClientConfig } from 'api/clientConfig';
import { giftOptions } from 'api/giftCertificates';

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

const enabled = async () => (await loadClientConfig()).gift_certificates_enabled === true;
export const useGiftFeature = () => useGiftRequest(enabled);

export function useGiftOptions(memberId?: string) {
  return useGiftRequest(React.useCallback(() => giftOptions(memberId), [memberId]));
}
