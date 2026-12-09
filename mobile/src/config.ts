export type AppConfig = {
  /** The API's address, without a trailing slash. */
  apiUrl: string;
  /** The Google OAuth web client id, the audience of the ID tokens. */
  googleClientId: string;
};

// Expo's Babel preset finds the variables only in the literal form
// process.env.EXPO_PUBLIC_<NAME> (and writes their values into release
// builds), so they can't be read by a computed key or from a copy of
// process.env.
export function getConfig(): AppConfig {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  const googleClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;

  if (!apiUrl || !googleClientId) {
    const missing = [
      ...(apiUrl ? [] : ["EXPO_PUBLIC_API_URL"]),
      ...(googleClientId ? [] : ["EXPO_PUBLIC_GOOGLE_CLIENT_ID"]),
    ];
    throw new Error(`Missing ${missing.join(", ")}: see mobile/.env.example.`);
  }

  return { apiUrl: apiUrl.replace(/\/+$/, ""), googleClientId };
}
