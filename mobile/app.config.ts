import type { ExpoConfig } from "expo/config";

// Each variant installs as its own app, so both can sit on the phone side by
// side. Only the development variant may use plain HTTP, to reach the
// computer's server on the LAN; the preview variant talks to production over
// HTTPS.
const variants = {
  development: {
    package: "com.voots.jobs.dev",
    name: "Jobs (dev)",
    scheme: "jobs-dev",
    plainHttp: true,
  },
  preview: {
    package: "com.voots.jobs",
    name: "Jobs",
    scheme: "jobs",
    plainHttp: false,
  },
};

type VariantName = keyof typeof variants;

function isVariantName(name: string): name is VariantName {
  return Object.hasOwn(variants, name);
}

const allowPlainHttp: [string, unknown] = [
  "expo-build-properties",
  { android: { usesCleartextTraffic: true } },
];

// APP_VARIANT comes from the EAS build profile in eas.json. Unset means the
// development variant, so `pnpm mobile:start` needs no variable.
export default function appConfig(): ExpoConfig {
  const name = process.env.APP_VARIANT ?? "development";
  if (!isVariantName(name)) {
    throw new Error(
      `Unknown APP_VARIANT "${name}" (expected development or preview)`,
    );
  }
  const variant = variants[name];

  return {
    name: variant.name,
    slug: "jobs",
    // Both variants build in one EAS project (from `eas init`; not secrets).
    owner: "flaviovoots",
    extra: {
      eas: { projectId: "71138390-0310-496f-af97-f2d65cd37906" },
    },
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: variant.scheme,
    userInterfaceStyle: "light",
    android: {
      package: variant.package,
      adaptiveIcon: {
        backgroundColor: "#E6F4FE",
        foregroundImage: "./assets/images/android-icon-foreground.png",
        backgroundImage: "./assets/images/android-icon-background.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
      },
      predictiveBackGestureEnabled: false,
      // A database restored from the backup would bring back a queue already
      // sent, under a new device id the server has no sequence number for.
      allowBackup: false,
    },
    plugins: [
      "expo-router",
      [
        "expo-splash-screen",
        {
          backgroundColor: "#208AEF",
          image: "./assets/images/splash-icon.png",
          imageWidth: 76,
        },
      ],
      // Keeps SecureStore's entries out of a phone-to-phone transfer, which
      // Android 12 and later make even with the backup off (see the test).
      ["expo-secure-store", { configureAndroidBackup: true }],
      // Expo Observe's app metrics (consent granted, its default).
      "expo-observe",
      // The local database. Its options (FTS, SQLCipher) stay off.
      "expo-sqlite",
      ...(variant.plainHttp ? [allowPlainHttp] : []),
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
  };
}
