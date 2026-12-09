import { NativeModule, requireNativeModule } from "expo";

// The Kotlin module in android/. A rejected promise's error has a `code`:
// "CANCELLED" when the user closes the sheet, "FAILED" for anything else.
declare class GoogleSignInModule extends NativeModule {
  // Resolves with the ID token of the Google account the user picks.
  // `serverClientId` is the web client id, which becomes the token's audience.
  signIn(serverClientId: string): Promise<string>;
  // Clears Credential Manager's record of the signed-in account.
  signOut(): Promise<void>;
}

// Throws on import in a build without the module (Expo Go, or a development
// build older than Mobile Stage M1); the tests mock this file.
export default requireNativeModule<GoogleSignInModule>("GoogleSignIn");
