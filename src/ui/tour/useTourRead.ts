import * as React from "react";

// Keep personalized details local to the open dialog. Closing it or changing
// sessions discards the result, even if a previous read completes late.
export default function useTourRead<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = React.useState<T>();
  const [failed, setFailed] = React.useState(false);
  const [attempt, retry] = React.useReducer(n => n + 1, 0);

  React.useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setData(undefined);
    setFailed(false);
    load(signal).then(value => {
      if (!signal.aborted) setData(value);
    }).catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [load, attempt]);

  return { data, failed, retry };
}
