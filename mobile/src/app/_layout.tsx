import { QueryClientProvider } from "@tanstack/react-query";
import { Observe, ObserveRoot } from "expo-observe";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";

import { AuthProvider, useAuth } from "../auth/AuthProvider";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { makeQueryClient } from "../store/queries";
import { SyncProvider } from "../sync/SyncProvider";

// Per-route timings in Expo Observe. The integration must be on before any
// screen mounts, and can't change after.
Observe.configure({ integrations: { "expo-router": true } });

// The splash screen stays up until the database is open and the stored
// session is checked, so a signed-in phone never flashes the sign-in screen.
void SplashScreen.preventAutoHideAsync();

// ObserveRoot measures the time to the first render. AuthProvider claims and
// erases the local data, so it sits under the database and the query cache.
// SyncProvider syncs only while signed in, so it sits under AuthProvider.
export default function RootLayout() {
  const [queryClient] = useState(makeQueryClient);

  return (
    <ObserveRoot>
      <DatabaseProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <SyncProvider>
              <RootStack />
            </SyncProvider>
          </AuthProvider>
        </QueryClientProvider>
      </DatabaseProvider>
    </ObserveRoot>
  );
}

// A guarded screen sends the app to the first screen open: the sign-in
// screen when signed out (under the splash screen while loading), the list
// when signed in. The runtime check is always open.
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
        <Stack.Screen
          name="applications/[id]/index"
          options={{ title: "Application" }}
        />
        <Stack.Screen name="new" options={{ title: "New application" }} />
        <Stack.Screen
          name="applications/[id]/edit"
          options={{ title: "Edit application" }}
        />
        <Stack.Screen
          name="sync-problems"
          options={{ title: "Sync problems" }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ title: "Sign in" }} />
      </Stack.Protected>
      <Stack.Screen name="runtime-check" options={{ title: "Runtime check" }} />
    </Stack>
  );
}
