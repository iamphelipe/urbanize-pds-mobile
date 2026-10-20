import type { AppleAuthenticationPayload, SocialAuthProvider } from "@/src/types";
import { api, sessionApi } from "@/src/lib/api";
import {
  AuthResponse,
  CitizenEmailVerificationResponse,
  CompleteGoogleRegistrationPayload,
  CompleteGoogleRegistrationResponse,
  GoogleAccountLinkCodeResendResponse,
  GoogleAuthenticatedResponse,
  GoogleAuthenticationPayload,
  GoogleAuthenticationResponse,
  LoginPayload,
  PasswordRecoveryMessageResponse,
  PendingGoogleAccountLinkResponse,
  PendingGoogleRegistrationResponse,
  RegisterCitizenResponse,
  RegisterPayload,
  RequestPasswordRecoveryPayload,
  ResetPasswordWithRecoveryPayload,
  ResendCitizenEmailVerificationPayload,
  ResendGoogleAccountLinkCodePayload,
  User,
  VerifyCitizenEmailPayload,
  VerifyPasswordRecoveryPayload,
  VerifyPasswordRecoveryResponse,
  VerifyGoogleAccountLinkPayload,
} from "@/src/types";

const REFRESH_TOKEN_PATTERN =
  /^[A-Fa-f0-9]{128}$/;

const SOCIAL_AUTH_CONTINUATION_TOKEN_PATTERN =
  /^[a-f0-9]{64}$/;

const PASSWORD_RECOVERY_RESET_TOKEN_PATTERN =
  /^[a-f0-9]{64}$/;

const EMAIL_PATTERN =
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null
  );
}

function unwrapResponseData(data: unknown) {
  if (
    isRecord(data) &&
    data.data !== undefined &&
    data.data !== null
  ) {
    return data.data;
  }

  return data;
}

function isPositiveInteger(
  value: unknown,
): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0
  );
}

function isValidEmail(
  value: unknown,
): value is string {
  return (
    typeof value === "string" &&
    value.length <= 180 &&
    EMAIL_PATTERN.test(value)
  );
}

function normalizeAuthResponse(
  data: unknown,
): AuthResponse {
  const payload = unwrapResponseData(data);

  if (!isRecord(payload)) {
    throw new Error(
      "Resposta de autenticação inválida.",
    );
  }

  const token =
    typeof payload.token === "string"
      ? payload.token
      : typeof payload.accessToken === "string"
        ? payload.accessToken
        : undefined;

  const refreshToken =
    typeof payload.refreshToken === "string"
      ? payload.refreshToken
      : undefined;

  const user = payload.user;

  if (
    !token ||
    !refreshToken ||
    !REFRESH_TOKEN_PATTERN.test(refreshToken) ||
    !isRecord(user) ||
    typeof user.id !== "string" ||
    !user.id ||
    typeof user.role !== "string" ||
    !user.role
  ) {
    throw new Error(
      "Resposta de autenticação inválida.",
    );
  }

  return {
    token,
    refreshToken,
    user: user as User,
  };
}

function normalizeUserResponse(
  data: unknown,
): User {
  const payload = unwrapResponseData(data);

  if (!isRecord(payload)) {
    throw new Error(
      "Resposta de usuário inválida.",
    );
  }

  const user = isRecord(payload.user)
    ? payload.user
    : payload;

  if (
    typeof user.id !== "string" ||
    !user.id ||
    typeof user.role !== "string" ||
    !user.role
  ) {
    throw new Error(
      "Resposta de usuário inválida.",
    );
  }

  return user as User;
}

function normalizeCodeDeliveryResponse(
  data: unknown,
  errorMessage: string,
) {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    typeof payload.message !== "string" ||
    !isValidEmail(payload.email) ||
    !isPositiveInteger(
      payload.expiresInSeconds,
    ) ||
    !isPositiveInteger(
      payload.resendAvailableInSeconds,
    )
  ) {
    throw new Error(errorMessage);
  }

  return {
    message: payload.message,
    email: payload.email,
    expiresInSeconds:
      payload.expiresInSeconds,
    resendAvailableInSeconds:
      payload.resendAvailableInSeconds,
  };
}

function normalizeRegisterCitizenResponse(
  data: unknown,
): RegisterCitizenResponse {
  return normalizeCodeDeliveryResponse(
    data,
    "Resposta de cadastro inválida.",
  );
}

function normalizeAddressSetupAuthResponse(
  data: unknown,
  errorMessage: string,
): AuthResponse & {
  nextStep: "ADDRESS_SETUP";
} {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    payload.nextStep !== "ADDRESS_SETUP"
  ) {
    throw new Error(errorMessage);
  }

  return {
    ...normalizeAuthResponse(data),
    nextStep: "ADDRESS_SETUP",
  };
}

function normalizeCitizenEmailVerificationResponse(
  data: unknown,
): CitizenEmailVerificationResponse {
  return normalizeAddressSetupAuthResponse(
    data,
    "Resposta de verificação de e-mail inválida.",
  );
}

function normalizeGoogleAuthenticatedResponse(
  data: unknown,
): GoogleAuthenticatedResponse {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    payload.nextStep !== "AUTHENTICATED"
  ) {
    throw new Error(
      "Resposta de autenticação social inválida.",
    );
  }

  return {
    ...normalizeAuthResponse(data),
    nextStep: "AUTHENTICATED",
  };
}

function normalizePendingGoogleRegistrationResponse(
  data: unknown,
): PendingGoogleRegistrationResponse {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    payload.nextStep !==
      "COMPLETE_REGISTRATION" ||
    typeof payload.continuationToken !==
      "string" ||
    !SOCIAL_AUTH_CONTINUATION_TOKEN_PATTERN.test(
      payload.continuationToken,
    ) ||
    !isPositiveInteger(
      payload.expiresInSeconds,
    ) ||
    !isRecord(payload.profile) ||
    typeof payload.profile.name !== "string" ||
    payload.profile.name.length > 120 ||
    !isValidEmail(payload.profile.email)
  ) {
    throw new Error(
      "Resposta de cadastro social inválida.",
    );
  }

  return {
    nextStep: "COMPLETE_REGISTRATION",
    continuationToken:
      payload.continuationToken,
    expiresInSeconds:
      payload.expiresInSeconds,
    profile: {
      name: payload.profile.name,
      email: payload.profile.email,
    },
  };
}

function normalizePendingGoogleAccountLinkResponse(
  data: unknown,
): PendingGoogleAccountLinkResponse {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    payload.nextStep !==
      "VERIFY_ACCOUNT_LINK" ||
    typeof payload.continuationToken !==
      "string" ||
    !SOCIAL_AUTH_CONTINUATION_TOKEN_PATTERN.test(
      payload.continuationToken,
    ) ||
    !isValidEmail(payload.email) ||
    !isPositiveInteger(
      payload.expiresInSeconds,
    ) ||
    !isPositiveInteger(
      payload.resendAvailableInSeconds,
    )
  ) {
    throw new Error(
      "Resposta de vinculação social inválida.",
    );
  }

  return {
    nextStep: "VERIFY_ACCOUNT_LINK",
    continuationToken:
      payload.continuationToken,
    email: payload.email,
    expiresInSeconds:
      payload.expiresInSeconds,
    resendAvailableInSeconds:
      payload.resendAvailableInSeconds,
  };
}

function normalizeGoogleAuthenticationResponse(
  data: unknown,
): GoogleAuthenticationResponse {
  const payload = unwrapResponseData(data);

  if (!isRecord(payload)) {
    throw new Error(
      "Resposta de autenticação social inválida.",
    );
  }

  switch (payload.nextStep) {
    case "AUTHENTICATED":
      return normalizeGoogleAuthenticatedResponse(
        data,
      );

    case "COMPLETE_REGISTRATION":
      return normalizePendingGoogleRegistrationResponse(
        data,
      );

    case "VERIFY_ACCOUNT_LINK":
      return normalizePendingGoogleAccountLinkResponse(
        data,
      );

    default:
      throw new Error(
        "Resposta de autenticação social inválida.",
      );
  }
}

function normalizeCompleteGoogleRegistrationResponse(
  data: unknown,
): CompleteGoogleRegistrationResponse {
  return normalizeAddressSetupAuthResponse(
    data,
    "Resposta de conclusão do cadastro social inválida.",
  );
}

function normalizeGoogleAccountLinkCodeResendResponse(
  data: unknown,
): GoogleAccountLinkCodeResendResponse {
  return normalizeCodeDeliveryResponse(
    data,
    "Resposta de reenvio do código social inválida.",
  );
}

function normalizePasswordRecoveryMessageResponse(
  data: unknown,
): PasswordRecoveryMessageResponse {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    typeof payload.message !== "string" ||
    !payload.message.trim()
  ) {
    throw new Error(
      "Resposta de recuperação de senha inválida.",
    );
  }

  return {
    message: payload.message,
  };
}

function normalizePasswordRecoveryVerifyResponse(
  data: unknown,
): VerifyPasswordRecoveryResponse {
  const payload = unwrapResponseData(data);

  if (
    !isRecord(payload) ||
    typeof payload.resetToken !== "string" ||
    !PASSWORD_RECOVERY_RESET_TOKEN_PATTERN.test(
      payload.resetToken,
    ) ||
    !isPositiveInteger(
      payload.expiresInSeconds,
    )
  ) {
    throw new Error(
      "Resposta de verificação do código inválida.",
    );
  }

  return {
    resetToken: payload.resetToken,
    expiresInSeconds:
      payload.expiresInSeconds,
  };
}

export const authService = {
  async requestPasswordRecovery(
    payload: RequestPasswordRecoveryPayload,
  ) {
    const response = await sessionApi.post(
      "/auth/password-recovery/request",
      payload,
    );

    return normalizePasswordRecoveryMessageResponse(
      response.data,
    );
  },

  async verifyPasswordRecoveryCode(
    payload: VerifyPasswordRecoveryPayload,
  ) {
    const response = await sessionApi.post(
      "/auth/password-recovery/verify",
      payload,
    );

    return normalizePasswordRecoveryVerifyResponse(
      response.data,
    );
  },

  async resetPasswordWithRecovery(
    payload: ResetPasswordWithRecoveryPayload,
  ) {
    const response = await sessionApi.post(
      "/auth/password-recovery/reset",
      payload,
    );

    return normalizePasswordRecoveryMessageResponse(
      response.data,
    );
  },

  async login(payload: LoginPayload) {
    const response = await sessionApi.post(
      "/auth/mobile/login",
      payload,
    );

    return normalizeAuthResponse(
      response.data,
    );
  },

  async createAppleAuthenticationChallenge() {
    const response = await sessionApi.post("/auth/mobile/apple/challenge");
    const payload = unwrapResponseData(response.data);
    if (!isRecord(payload) || typeof payload.challengeToken !== "string" || typeof payload.nonce !== "string" ||
      !SOCIAL_AUTH_CONTINUATION_TOKEN_PATTERN.test(payload.challengeToken) || !SOCIAL_AUTH_CONTINUATION_TOKEN_PATTERN.test(payload.nonce)) {
      throw new Error("Resposta de login com Apple inválida.");
    }
    return { challengeToken: payload.challengeToken, nonce: payload.nonce };
  },

  async authenticateWithApple(payload: AppleAuthenticationPayload) {
    const response = await sessionApi.post("/auth/mobile/apple", payload);
    return normalizeGoogleAuthenticationResponse(response.data);
  },

  async authenticateWithGoogle(
    payload: GoogleAuthenticationPayload,
  ) {
    const response = await sessionApi.post(
      "/auth/mobile/google",
      payload,
    );

    return normalizeGoogleAuthenticationResponse(
      response.data,
    );
  },

  async completeSocialRegistration(
    payload: CompleteGoogleRegistrationPayload,
    provider: SocialAuthProvider = "GOOGLE",
  ) {
    const response = await sessionApi.post(
      `/auth/mobile/${provider.toLowerCase()}/complete-registration`,
      payload,
    );

    return normalizeCompleteGoogleRegistrationResponse(
      response.data,
    );
  },

  async verifySocialAccountLink(
    payload: VerifyGoogleAccountLinkPayload,
    provider: SocialAuthProvider = "GOOGLE",
  ) {
    const response = await sessionApi.post(
      `/auth/mobile/${provider.toLowerCase()}/verify-link`,
      payload,
    );

    return normalizeGoogleAuthenticatedResponse(
      response.data,
    );
  },

  async resendSocialAccountLinkCode(
    payload: ResendGoogleAccountLinkCodePayload,
    provider: SocialAuthProvider = "GOOGLE",
  ) {
    const response = await sessionApi.post(
      `/auth/mobile/${provider.toLowerCase()}/resend-link-code`,
      payload,
    );

    return normalizeGoogleAccountLinkCodeResendResponse(
      response.data,
    );
  },

  async refresh(refreshToken: string) {
    const response = await sessionApi.post(
      "/auth/mobile/refresh",
      {
        refreshToken,
      },
    );

    return normalizeAuthResponse(
      response.data,
    );
  },

  async logout(refreshToken: string) {
    await sessionApi.post(
      "/auth/mobile/logout",
      {
        refreshToken,
      },
    );
  },

  async register(payload: RegisterPayload) {
    const response = await sessionApi.post(
      "/auth/register",
      payload,
    );

    return normalizeRegisterCitizenResponse(
      response.data,
    );
  },

  async verifyEmail(
    payload: VerifyCitizenEmailPayload,
  ) {
    const response = await sessionApi.post(
      "/auth/mobile/verify-email",
      payload,
    );

    return normalizeCitizenEmailVerificationResponse(
      response.data,
    );
  },

  async resendVerificationCode(
    payload: ResendCitizenEmailVerificationPayload,
  ) {
    const response = await sessionApi.post(
      "/auth/mobile/resend-verification-code",
      payload,
    );

    return normalizeRegisterCitizenResponse(
      response.data,
    );
  },

  async me() {
    const response = await api.get("/me");

    return normalizeUserResponse(
      response.data,
    );
  },
};
