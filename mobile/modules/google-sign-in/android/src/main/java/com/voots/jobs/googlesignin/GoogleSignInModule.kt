package com.voots.jobs.googlesignin

import android.content.MutableContextWrapper
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// JavaScript reads these codes from the rejected promise's error.
private class SignInCancelledException :
  CodedException("CANCELLED", "Sign-in was cancelled", null)

private class SignInFailedException(message: String, cause: Throwable? = null) :
  CodedException("FAILED", message, cause)

class GoogleSignInModule : Module() {
  private val credentialManager: CredentialManager
    get() = CredentialManager.create(
      appContext.reactContext ?: throw Exceptions.ReactContextLost()
    )

  override fun definition() = ModuleDefinition {
    Name("GoogleSignIn")

    // Shows the "Sign in with Google" sheet, which lists the Google accounts
    // on the phone, and resolves with the chosen account's ID token. The
    // server client id is the web client's, so the token's audience is the
    // one the server already checks.
    AsyncFunction("signIn") Coroutine { serverClientId: String ->
      val request = GetCredentialRequest.Builder()
        .addCredentialOption(GetSignInWithGoogleOption.Builder(serverClientId).build())
        .build()
      // The sheet needs an Activity. The wrapper lets Credential Manager swap
      // in the new Activity after a rotation without holding on to the old one.
      val context = MutableContextWrapper(appContext.throwingActivity)

      // On the UI thread, as in Google's sample.
      val credential = withContext(Dispatchers.Main) {
        try {
          credentialManager.getCredential(context = context, request = request).credential
        } catch (e: GetCredentialCancellationException) {
          throw SignInCancelledException()
        } catch (e: GetCredentialException) {
          throw SignInFailedException("Sign-in failed (${e.type})", e)
        }
      }

      if (credential !is CustomCredential ||
        credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
      ) {
        throw SignInFailedException("Unexpected credential type (${credential.type})")
      }
      try {
        GoogleIdTokenCredential.createFrom(credential.data).idToken
      } catch (e: GoogleIdTokenParsingException) {
        throw SignInFailedException("Unreadable Google ID token", e)
      }
    }

    // Clears Credential Manager's record of the signed-in account, as
    // Google's guide asks at sign-out.
    AsyncFunction("signOut") Coroutine { ->
      try {
        credentialManager.clearCredentialState(ClearCredentialStateRequest())
      } catch (e: ClearCredentialException) {
        throw SignInFailedException("Sign-out failed (${e.type})", e)
      }
    }
  }
}
