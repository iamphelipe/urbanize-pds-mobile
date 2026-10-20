import { requestAppleAuthentication } from "@/src/services/appleSignInService";
import type { SocialAuthProvider } from "@/src/types";
import { create } from "zustand";

import { authService } from "@/src/services/authService";
import {
  clearGoogleSignInSession,
  requestGoogleIdToken,
} from "@/src/services/googleSignInService";
import { establishCitizenAuthSession } from "@/src/store/authStore";
import {
  CompleteGoogleRegistrationPayload,
  GoogleAccountLinkCodeResendResponse,
  GoogleAuthenticationResponse,
  PendingGoogleAccountLinkResponse,
  PendingGoogleRegistrationResponse,
} from "@/src/types";

type PendingGoogleAuthenticationResponse = Exclude<
  GoogleAuthenticationResponse,
  { nextStep: "AUTHENTICATED" }
>;

export type PendingGoogleRegistrationFlow = Omit<
  PendingGoogleRegistrationResponse,
  "expiresInSeconds"
> & {
  expiresAt: number;
  provider: SocialAuthProvider;
};

export type PendingGoogleAccountLinkFlow = Omit<
  PendingGoogleAccountLinkResponse,
  "expiresInSeconds" | "resendAvailableInSeconds"
> & {
  expiresAt: number;
  provider: SocialAuthProvider;
  resendAvailableAt: number;
};

export type GoogleAuthFlow =
  | PendingGoogleRegistrationFlow
  | PendingGoogleAccountLinkFlow;

type CompleteGoogleRegistrationData = Omit<
  CompleteGoogleRegistrationPayload,
  "continuationToken"
>;

type GoogleAuthenticationNextStep = GoogleAuthenticationResponse["nextStep"];

type GoogleAuthState = {
  flow: GoogleAuthFlow | null;
  isLoading: boolean;
  startSocialAuthentication: (provider?: SocialAuthProvider) => Promise<GoogleAuthenticationNextStep>;
  completeSocialRegistration: (
    payload: CompleteGoogleRegistrationData,
  ) => Promise<void>;
  verifySocialAccountLink: (code: string) => Promise<void>;
  resendSocialAccountLinkCode: () => Promise<GoogleAccountLinkCodeResendResponse>;
  cancelSocialAuthentication: () => Promise<void>;
};

function getFutureTimestamp(seconds: number, now = Date.now()) {
  return now + seconds * 1000;
}

function createGoogleAuthFlow(
  response: PendingGoogleAuthenticationResponse,
  provider: SocialAuthProvider,
): GoogleAuthFlow {
  const now = Date.now();

  if (response.nextStep === "COMPLETE_REGISTRATION") {
    return {
      provider,
      nextStep: response.nextStep,
      continuationToken: response.continuationToken,
      profile: response.profile,
      expiresAt: getFutureTimestamp(response.expiresInSeconds, now),
    };
  }

  return {
    provider,
    nextStep: response.nextStep,
    continuationToken: response.continuationToken,
    email: response.email,
    expiresAt: getFutureTimestamp(response.expiresInSeconds, now),
    resendAvailableAt: getFutureTimestamp(
      response.resendAvailableInSeconds,
      now,
    ),
  };
}

async function revokeIssuedSession(refreshToken: string | null) {
  if (!refreshToken) {
    return;
  }

  await authService.logout(refreshToken).catch(() => undefined);
}

export const useSocialAuthStore = create<GoogleAuthState>((set, get) => ({
  flow: null,
  isLoading: false,

  async startSocialAuthentication(provider = "GOOGLE") {
    if (get().isLoading) throw new Error("Já existe um login em andamento.");
    set({
      flow: null,
      isLoading: true,
    });

    let issuedRefreshToken: string | null = null;

    try {
      const result = provider === "APPLE"
        ? await authService.authenticateWithApple(await requestAppleAuthentication())
        : await authService.authenticateWithGoogle({ idToken: await requestGoogleIdToken() });

      if (result.nextStep === "AUTHENTICATED") {
        issuedRefreshToken = result.refreshToken;

        await establishCitizenAuthSession(result);

        set({
          flow: null,
          isLoading: false,
        });

        return result.nextStep;
      }

      set({
        flow: createGoogleAuthFlow(result, provider),
        isLoading: false,
      });

      return result.nextStep;
    } catch (error) {
      await revokeIssuedSession(issuedRefreshToken);

      await clearGoogleSignInSession();

      set({
        flow: null,
        isLoading: false,
      });

      throw error;
    }
  },

  async completeSocialRegistration(payload) {
    const flow = get().flow;

    if (
      !flow ||
      flow.nextStep !== "COMPLETE_REGISTRATION" ||
      flow.expiresAt <= Date.now()
    ) {
      set({
        flow: null,
        isLoading: false,
      });

      await clearGoogleSignInSession();

      throw new Error(
        "A sessão de cadastro social expirou. Inicie novamente.",
      );
    }

    set({ isLoading: true });

    let issuedRefreshToken: string | null = null;

    try {
      const result = await authService.completeSocialRegistration({
        continuationToken: flow.continuationToken,
        ...payload,
      }, flow.provider);

      issuedRefreshToken = result.refreshToken;

      await establishCitizenAuthSession(result);

      set({
        flow: null,
        isLoading: false,
      });
    } catch (error) {
      await revokeIssuedSession(issuedRefreshToken);

      if (issuedRefreshToken) {
        await clearGoogleSignInSession();

        set({
          flow: null,
          isLoading: false,
        });
      } else {
        set({
          isLoading: false,
        });
      }

      throw error;
    }
  },

  async verifySocialAccountLink(code) {
    const flow = get().flow;

    if (
      !flow ||
      flow.nextStep !== "VERIFY_ACCOUNT_LINK" ||
      flow.expiresAt <= Date.now()
    ) {
      set({
        flow: null,
        isLoading: false,
      });

      await clearGoogleSignInSession();

      throw new Error(
        "A sessão de vinculação social expirou. Inicie novamente.",
      );
    }

    set({ isLoading: true });

    let issuedRefreshToken: string | null = null;

    try {
      const result = await authService.verifySocialAccountLink({
        continuationToken: flow.continuationToken,
        code,
      }, flow.provider);

      issuedRefreshToken = result.refreshToken;

      await establishCitizenAuthSession(result);

      set({
        flow: null,
        isLoading: false,
      });
    } catch (error) {
      await revokeIssuedSession(issuedRefreshToken);

      if (issuedRefreshToken) {
        await clearGoogleSignInSession();

        set({
          flow: null,
          isLoading: false,
        });
      } else {
        set({
          isLoading: false,
        });
      }

      throw error;
    }
  },

  async resendSocialAccountLinkCode() {
    const flow = get().flow;

    if (
      !flow ||
      flow.nextStep !== "VERIFY_ACCOUNT_LINK" ||
      flow.expiresAt <= Date.now()
    ) {
      set({
        flow: null,
        isLoading: false,
      });

      await clearGoogleSignInSession();

      throw new Error(
        "A sessão de vinculação social expirou. Inicie novamente.",
      );
    }

    set({ isLoading: true });

    try {
      const result = await authService.resendSocialAccountLinkCode({
        continuationToken: flow.continuationToken,
      }, flow.provider);

      const now = Date.now();

      set({
        flow: {
          ...flow,
          email: result.email,
          expiresAt: getFutureTimestamp(result.expiresInSeconds, now),
          resendAvailableAt: getFutureTimestamp(
            result.resendAvailableInSeconds,
            now,
          ),
        },
        isLoading: false,
      });

      return result;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  async cancelSocialAuthentication() {
    set({
      flow: null,
      isLoading: false,
    });

    await clearGoogleSignInSession();
  },
}));
