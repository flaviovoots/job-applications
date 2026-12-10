import { Observe, ObserveRoot } from "expo-observe";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";

import { AuthProvider, useAuth } from "../auth/AuthProvider";

// Per-route timings in Expo Observe. The integration must be on before any
// screen mounts, and can't change after.
Observe.configure({ integrations: { "expo-router": true } });

// The splash screen stays up until the stored session is checked, so a
// signed-in phone never flashes the sign-in screen.
void SplashScreen.preventAutoHideAsync();

// ObserveRoot measures the time to the first render.
export default function RootLayout() {
  return (
    <ObserveRoot>
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </ObserveRoot>
  );
}

// A guarded screen sends the app to the first screen open: the sign-in
// screen when signed out (under the splash screen while loading), the
// signed-in screen when signed in. The runtime check is always open.
function RootStack() {
  const { state } = useAuth();
  const loading = state.kind === "loading";
  const signedIn = state.kind === "signedIn";

  useEffect(() => {
    if (!loading) SplashScreen.hide();
  }, [loading]);

  return (
    <Stack>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen
          name="index"
          options={{ title: "Job Applications Tracker" }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ title: "Sign in" }} />
      </Stack.Protected>
      <Stack.Screen name="runtime-check" options={{ title: "Runtime check" }} />
    </Stack>
  );
}
