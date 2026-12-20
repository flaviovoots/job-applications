import type { ExpoConfig } from "expo/config";

import appConfig from "./app.config";

const originalVariant = process.env.APP_VARIANT;

afterEach(() => {
  if (originalVariant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = originalVariant;
});

function configFor(variant: string | undefined): ExpoConfig {
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  return appConfig();
}

// Android blocks plain HTTP unless the expo-build-properties plugin allows it.
function allowsPlainHttp(config: ExpoConfig): boolean {
  return (config.plugins ?? []).some(
    (plugin) =>
      Array.isArray(plugin) &&
      plugin.length === 2 &&
      plugin[0] === "expo-build-properties" &&
      plugin[1].android?.usesCleartextTraffic === true,
  );
}

// The options given to the expo-secure-store plugin, or undefined without it.
function secureStoreOptions(config: ExpoConfig): unknown {
  for (const plugin of config.plugins ?? []) {
    if (
      Array.isArray(plugin) &&
      plugin.length === 2 &&
      plugin[0] === "expo-secure-store"
    ) {
      return plugin[1];
    }
  }
  return undefined;
}

describe("app config", () => {
  it("gives the preview variant its package name, name and HTTPS only", () => {
    const config = configFor("preview");

    expect(config.android?.package).toBe("com.voots.jobs");
    expect(config.name).toBe("Jobs");
    expect(config.scheme).toBe("jobs");
    expect(allowsPlainHttp(config)).toBe(false);
  });

  it.each([undefined, "development"])(
    "gives APP_VARIANT=%s the development variant, with plain HTTP",
    (variant) => {
      const config = configFor(variant);

      expect(config.android?.package).toBe("com.voots.jobs.dev");
      expect(config.name).toBe("Jobs (dev)");
      expect(config.scheme).toBe("jobs-dev");
      expect(allowsPlainHttp(config)).toBe(true);
    },
  );

  // A SecureStore entry restored on another phone can't be decrypted: its
  // key stays in the old phone's Android Keystore. The backup is off, but
  // Android 12 and later still copy app data in a phone-to-phone transfer.
  it.each(["preview", "development"])(
    "keeps SecureStore out of Android's backup in the %s variant",
    (variant) => {
      expect(secureStoreOptions(configFor(variant))).toEqual({
        configureAndroidBackup: true,
      });
    },
  );

  // A database restored from the backup would bring back a queue already
  // sent, under a new device id the server has no sequence number for.
  it.each(["preview", "development"])(
    "turns off Android's backup in the %s variant",
    (variant) => {
      expect(configFor(variant).android?.allowBackup).toBe(false);
    },
  );

  // `expo install expo-sqlite` asks for it but can't write a config written
  // in TypeScript. Without options it changes nothing in the build.
  it.each(["preview", "development"])(
    "has the expo-sqlite plugin in the %s variant",
    (variant) => {
      expect(configFor(variant).plugins).toContain("expo-sqlite");
    },
  );

  it("throws on an unknown variant (a typo in eas.json)", () => {
    expect(() => configFor("prod")).toThrow('Unknown APP_VARIANT "prod"');
  });
});
