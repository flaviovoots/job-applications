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

  it("throws on an unknown variant (a typo in eas.json)", () => {
    expect(() => configFor("prod")).toThrow('Unknown APP_VARIANT "prod"');
  });
});
