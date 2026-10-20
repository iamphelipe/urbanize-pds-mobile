import * as AppleAuthentication from "expo-apple-authentication";
import { Platform } from "react-native";
import { authService } from "./authService";
import type { AppleAuthenticationPayload } from "../types";

export function isAppleSignInCancelledError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ERR_REQUEST_CANCELED";
}

export async function requestAppleAuthentication(): Promise<AppleAuthenticationPayload> {
  if (Platform.OS !== "ios" || !await AppleAuthentication.isAvailableAsync()) {
    throw new Error("Login com Apple indisponível neste dispositivo.");
  }
  const challenge = await authService.createAppleAuthenticationChallenge();
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    nonce: challenge.nonce,
    state: challenge.challengeToken,
  });
  if (!credential.identityToken || !credential.authorizationCode || credential.state !== challenge.challengeToken) {
    throw new Error("A Apple não forneceu uma credencial válida. Tente novamente.");
  }
  const name = credential.fullName ? AppleAuthentication.formatFullName(credential.fullName).trim() : "";
  return {
    idToken: credential.identityToken,
    authorizationCode: credential.authorizationCode,
    challengeToken: challenge.challengeToken,
    ...(name && name.length <= 120 ? { name } : {}),
  };
}
