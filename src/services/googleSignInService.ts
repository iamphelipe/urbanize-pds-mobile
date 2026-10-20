import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isErrorWithCode,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
  statusCodes,
} from "react-native-nitro-google-signin";

const GOOGLE_OAUTH_CLIENT_ID_PATTERN =
  /^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;

const GOOGLE_ID_TOKEN_PATTERN =
  /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

const googleWebClientId =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();

const googleIosClientId =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();

let isGoogleSignInConfigured = false;

export class GoogleSignInCancelledError extends Error {
  constructor() {
    super("Login com Google cancelado");
    this.name = "GoogleSignInCancelledError";
  }
}

export function isGoogleSignInCancelledError(
  error: unknown,
): error is GoogleSignInCancelledError {
  return error instanceof GoogleSignInCancelledError;
}

function configureGoogleSignIn() {
  if (isGoogleSignInConfigured) {
    return;
  }

  if (
    !googleWebClientId ||
    !GOOGLE_OAUTH_CLIENT_ID_PATTERN.test(
      googleWebClientId,
    )
  ) {
    throw new Error(
      "Login com Google não está configurado corretamente.",
    );
  }

  if (
    !googleIosClientId ||
    !GOOGLE_OAUTH_CLIENT_ID_PATTERN.test(
      googleIosClientId,
    )
  ) {
    throw new Error(
      "Login com Google não está configurado corretamente.",
    );
  }

  GoogleOneTapSignIn.configure({
    webClientId: googleWebClientId,
    iosClientId: googleIosClientId,
    offlineAccess: false,
    hostedDomain: null,
    scopes: null,
    autoSelectOnSignIn: false,
  });

  isGoogleSignInConfigured = true;
}

function assertValidGoogleIdToken(
  idToken: string,
) {
  if (
    idToken.length < 100 ||
    idToken.length > 8192 ||
    !GOOGLE_ID_TOKEN_PATTERN.test(idToken)
  ) {
    throw new Error(
      "O Google não forneceu uma credencial válida.",
    );
  }

  return idToken;
}

export async function requestGoogleIdToken() {
  configureGoogleSignIn();

  try {
    await GoogleOneTapSignIn.checkPlayServices();

    let response =
      await GoogleOneTapSignIn.createAccount();

    if (
      isNoSavedCredentialFoundResponse(response)
    ) {
      response =
        await GoogleOneTapSignIn.presentExplicitSignIn();
    }

    if (isCancelledResponse(response)) {
      throw new GoogleSignInCancelledError();
    }

    if (!isSuccessResponse(response)) {
      throw new Error(
        "Não foi possível concluir o login com Google.",
      );
    }

    return assertValidGoogleIdToken(
      response.data.idToken,
    );
  } catch (error) {
    if (
      isGoogleSignInCancelledError(error)
    ) {
      throw error;
    }

    if (
      isErrorWithCode(error) &&
      error.code ===
        statusCodes.SIGN_IN_CANCELLED
    ) {
      throw new GoogleSignInCancelledError();
    }

    throw error;
  }
}

export async function clearGoogleSignInSession() {
  try {
    await GoogleOneTapSignIn.signOut();
  } catch {
    // A sessão Urbanize não depende da limpeza local do Google.
  }
}
