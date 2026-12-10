import { useObserve } from "expo-observe";
import { useEffect } from "react";

/**
 * Tells Expo Observe that the screen can be used, once `ready` is true.
 * With the Expo Router integration on, only a screen can do this, not a
 * layout. Only the first call per screen counts, so a repeat is harmless.
 */
export function useMarkInteractive(ready: boolean): void {
  const { markInteractive } = useObserve();

  useEffect(() => {
    if (ready) markInteractive();
  }, [ready, markInteractive]);
}
