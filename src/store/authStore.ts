import { create } from "zustand";

import {
  ApiRequestError,
  configureApiAuthSession,
  isApiRequestError,
} from "@/src/lib/api";
import {
  clearPushNotificationsForLogout,
  expirePushNotificationSession,
  suspendPushNotificationSession,
} from "@/src/lib/pushNotifications";
import { queryClient } from "@/src/lib/queryClient";
import { authService } from "@/src/services/authService";
import { clearGoogleSignInSession } from "@/src/services/googleSignInService";
import {
  getAuthRefreshToken,
  getAuthToken,
  getAuthUser,
  removeAuthTokens,
  removeAuthUser,
  saveAuthTokens,
  saveAuthUser,
} from "@/src/storage/authTokenStorage";
import {
  AuthResponse,
  CitizenEmailVerificationResponse,
  LoginPayload,
  RegisterCitizenResponse,
  RegisterPayload,
  User,
  VerifyCitizenEmailPayload,
} from "@/src/types";

const CITIZEN_ONLY_MESSAGE =
  "Este aplicativo é exclusivo para cidadãos. Acesse pelo portal adequado ao seu perfil.";

const SESSION_EXPIRED_MESSAGE = "Sessão expirada. Faça login novamente.";

const REFRESH_TOKEN_PATTERN = /^[A-Fa-f0-9]{128}$/;

type AuthUserProfileUpdate = Partial<
  Pick<User, "name" | "email" | "phone" | "cpf" | "birthDate">
>;

export type AuthStatus = "loading" | "anonymous" | "authenticated";

type AuthState = {
  status: AuthStatus;
  token: string | null;
  user: User | null;
  isLoading: boolean;
  isSigningOut: boolean;
  signIn: (payload: LoginPayload) => Promise<void>;
  signUp: (payload: RegisterPayload) => Promise<RegisterCitizenResponse>;
  verifyEmail: (
    payload: VerifyCitizenEmailPayload,
  ) => Promise<CitizenEmailVerificationResponse>;
  signOut: () => Promise<void>;
  finishSignOutNavigation: () => void;
  loadSession: () => Promise<void>;
  updateUser: (payload: AuthUserProfileUpdate) => Promise<User>;
  refreshUser: () => Promise<User>;
};

let storedSessionRefreshPromise: Promise<{
  token: string;
  refreshToken: string;
  user: User;
}> | null = null;

let userSyncQueue: Promise<void> = Promise.resolve();
let authSessionRevision = 0;

type QueuedAuthSession = {
  revision: number;
  userId: string;
};

function markAuthSessionChanged() {
  authSessionRevision += 1;
}

async function clearAuthSession() {
  markAuthSessionChanged();
  await queryClient.cancelQueries();
  queryClient.clear();

  await Promise.allSettled([removeAuthTokens(), removeAuthUser()]);
}

function assertCitizen(user: User) {
  if (user.role !== "CITIZEN") {
    throw new Error(CITIZEN_ONLY_MESSAGE);
  }
}

export async function establishCitizenAuthSession(auth: AuthResponse) {
  assertCitizen(auth.user);

  try {
    await saveAuthTokens(auth.token, auth.refreshToken);

    await saveAuthUser(auth.user);
  } catch (error) {
    await Promise.allSettled([removeAuthTokens(), removeAuthUser()]);

    throw error;
  }

  queryClient.clear();
  markAuthSessionChanged();

  useAuthStore.setState({
    status: "authenticated",
    token: auth.token,
    user: auth.user,
    isLoading: false,
    isSigningOut: false,
  });
}

function mergeStoredUserWithRemoteUser(
  storedUser: User | null,
  remoteUser: User,
) {
  return {
    ...storedUser,
    ...remoteUser,
    name: remoteUser.name ?? storedUser?.name ?? "Cidadão",
  };
}

function pickAllowedUserProfileUpdates(payload: AuthUserProfileUpdate) {
  const allowedUpdates: AuthUserProfileUpdate = {};

  if (payload.name !== undefined) {
    allowedUpdates.name = payload.name;
  }

  if (payload.email !== undefined) {
    allowedUpdates.email = payload.email;
  }

  if (payload.phone !== undefined) {
    allowedUpdates.phone = payload.phone;
  }

  if (payload.cpf !== undefined) {
    allowedUpdates.cpf = payload.cpf;
  }

  if (payload.birthDate !== undefined) {
    allowedUpdates.birthDate = payload.birthDate;
  }

  return allowedUpdates;
}

async function enqueueUserSyncOperation<T>(
  operation: () => Promise<T>,
) {
  const previousOperation = userSyncQueue;

  let releaseOperation: () => void = () => undefined;

  userSyncQueue = new Promise<void>((resolve) => {
    releaseOperation = resolve;
  });

  await previousOperation.catch(() => undefined);

  try {
    return await operation();
  } finally {
    releaseOperation();
  }
}

async function getActiveQueuedSessionUser(
  get: () => AuthState,
  session: QueuedAuthSession,
) {
  const currentUser = get().user;
  const currentRefreshToken = await getAuthRefreshToken().catch(() => null);

  if (
    currentUser?.id !== session.userId ||
    authSessionRevision !== session.revision ||
    !currentRefreshToken
  ) {
    throw createSessionExpiredError();
  }

  return currentUser;
}

async function restorePersistedUserForLatestSession(
  latestUser: User | null,
  hasRefreshToken: boolean,
) {
  if (latestUser && hasRefreshToken) {
    await saveAuthUser(latestUser);
    return;
  }

  await removeAuthUser();
}

async function persistQueuedUserAndCommit(
  get: () => AuthState,
  set: (state: Partial<AuthState>) => void,
  session: QueuedAuthSession,
  user: User,
) {
  await saveAuthUser(user);

  const latestRefreshToken = await getAuthRefreshToken().catch(() => null);
  const latestUser = get().user;

  if (
    latestUser?.id === session.userId &&
    authSessionRevision === session.revision &&
    latestRefreshToken
  ) {
    set({ user });
    return user;
  }

  await restorePersistedUserForLatestSession(
    latestUser,
    Boolean(latestRefreshToken),
  );

  throw createSessionExpiredError();
}

function createSessionExpiredError() {
  return new ApiRequestError({
    message: SESSION_EXPIRED_MESSAGE,
    status: 401,
  });
}

function isRecoverableSessionError(error: unknown) {
  return (
    isApiRequestError(error) &&
    (error.status === undefined ||
      error.status === 429 ||
      (error.status >= 500 && error.status <= 599))
  );
}

async function refreshStoredSession() {
  if (storedSessionRefreshPromise) {
    return storedSessionRefreshPromise;
  }

  const pendingRefresh = (async () => {
    const currentRefreshToken = await getAuthRefreshToken();

    if (
      !currentRefreshToken ||
      !REFRESH_TOKEN_PATTERN.test(currentRefreshToken)
    ) {
      throw createSessionExpiredError();
    }

    const auth = await authService.refresh(currentRefreshToken);

    if (auth.user.role !== "CITIZEN") {
      await authService.logout(auth.refreshToken).catch(() => undefined);

      throw new ApiRequestError({
        message: CITIZEN_ONLY_MESSAGE,
        status: 403,
      });
    }

    /**
     * Se o token armazenado mudou enquanto a renovação estava
     * em andamento, ocorreu logout ou entrada em outra conta.
     * A resposta antiga não pode recriar essa sessão.
     */
    const latestRefreshToken = await getAuthRefreshToken();

    if (latestRefreshToken !== currentRefreshToken) {
      await authService.logout(auth.refreshToken).catch(() => undefined);

      throw createSessionExpiredError();
    }

    await saveAuthTokens(auth.token, auth.refreshToken);
    await saveAuthUser(auth.user);

    useAuthStore.setState({
      token: auth.token,
      user: auth.user,
    });

    return auth;
  })();

  storedSessionRefreshPromise = pendingRefresh;

  try {
    return await pendingRefresh;
  } finally {
    if (storedSessionRefreshPromise === pendingRefresh) {
      storedSessionRefreshPromise = null;
    }
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: "loading",
  token: null,
  user: null,
  isLoading: true,
  isSigningOut: false,

  async signIn(payload) {
    markAuthSessionChanged();
    // Keep the auth screen mounted so it can display a failed attempt.
    set({
      isLoading: true,
      isSigningOut: false,
    });

    try {
      const auth = await authService.login(payload);

      if (auth.user.role !== "CITIZEN") {
        await authService.logout(auth.refreshToken).catch(() => undefined);

        throw new Error(CITIZEN_ONLY_MESSAGE);
      }

      await saveAuthTokens(auth.token, auth.refreshToken);
      await saveAuthUser(auth.user);

      queryClient.clear();
      markAuthSessionChanged();

      set({
        status: "authenticated",
        token: auth.token,
        user: auth.user,
        isLoading: false,
        isSigningOut: false,
      });
    } catch (error) {
      await clearAuthSession();

      set({
        status: "anonymous",
        token: null,
        user: null,
        isLoading: false,
        isSigningOut: false,
      });

      throw error;
    }
  },

  async signUp(payload) {
    set({ isLoading: true });

    try {
      const registration = await authService.register(payload);

      set({ isLoading: false });

      return registration;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  async verifyEmail(payload) {
    markAuthSessionChanged();
    set({
      isLoading: true,
      isSigningOut: false,
    });

    let issuedRefreshToken: string | null = null;

    try {
      const auth = await authService.verifyEmail(payload);

      issuedRefreshToken = auth.refreshToken;

      assertCitizen(auth.user);

      await saveAuthTokens(auth.token, auth.refreshToken);
      await saveAuthUser(auth.user);

      queryClient.clear();
      markAuthSessionChanged();

      set({
        status: "authenticated",
        token: auth.token,
        user: auth.user,
        isLoading: false,
        isSigningOut: false,
      });

      return auth;
    } catch (error) {
      await clearAuthSession();

      if (issuedRefreshToken) {
        await authService.logout(issuedRefreshToken).catch(() => undefined);
      }

      set({
        status: "anonymous",
        token: null,
        user: null,
        isLoading: false,
        isSigningOut: false,
      });

      throw error;
    }
  },

  async signOut() {
    markAuthSessionChanged();
    const sessionUserId = get().user?.id ?? null;
    set({ isLoading: true, isSigningOut: true });

    const pendingPushToken =
      await suspendPushNotificationSession(sessionUserId).catch(
        () => null,
      );

    const refreshToken = await getAuthRefreshToken().catch(() => null);

    await clearPushNotificationsForLogout(
      sessionUserId,
      pendingPushToken,
    ).catch(() => undefined);

    await clearAuthSession();

    set({
      status: "anonymous",
      token: null,
      user: null,
      isLoading: false,
      isSigningOut: true,
    });

    if (refreshToken) {
      await authService.logout(refreshToken).catch(() => undefined);
    }

    await clearGoogleSignInSession();
  },

  finishSignOutNavigation() {
    set({ isSigningOut: false });
  },

  async loadSession() {
    markAuthSessionChanged();
    set({
      status: "loading",
      isLoading: true,
      isSigningOut: false,
    });

    let storedToken: string | null = null;
    let storedRefreshToken: string | null = null;
    let storedUser: User | null = null;

    try {
      [storedToken, storedRefreshToken, storedUser] = await Promise.all([
        getAuthToken(),
        getAuthRefreshToken(),
        getAuthUser(),
      ]);

      if (
        !storedRefreshToken ||
        !REFRESH_TOKEN_PATTERN.test(storedRefreshToken)
      ) {
        await clearAuthSession();

        set({
          status: "anonymous",
          token: null,
          user: null,
          isLoading: false,
          isSigningOut: false,
        });

        return;
      }

      if (!storedToken) {
        const auth = await refreshStoredSession();

        set({
          status: "authenticated",
          token: auth.token,
          user: auth.user,
          isLoading: false,
          isSigningOut: false,
        });

        return;
      }

      const remoteUser = await authService.me();

      if (remoteUser.role !== "CITIZEN") {
        await authService.logout(storedRefreshToken).catch(() => undefined);

        throw new Error(CITIZEN_ONLY_MESSAGE);
      }

      const user = mergeStoredUserWithRemoteUser(storedUser, remoteUser);

      await saveAuthUser(user);

      const currentToken = await getAuthToken();

      if (!currentToken) {
        throw createSessionExpiredError();
      }

      set({
        status: "authenticated",
        token: currentToken,
        user,
        isLoading: false,
        isSigningOut: false,
      });
    } catch (error) {
      if (
        storedToken &&
        storedRefreshToken &&
        storedUser?.role === "CITIZEN" &&
        isRecoverableSessionError(error)
      ) {
        try {
          const [latestToken, latestRefreshToken, latestUser] =
            await Promise.all([
              getAuthToken(),
              getAuthRefreshToken(),
              getAuthUser(),
            ]);

          if (
            latestToken &&
            latestRefreshToken &&
            REFRESH_TOKEN_PATTERN.test(latestRefreshToken) &&
            latestUser?.role === "CITIZEN"
          ) {
            set({
              status: "authenticated",
              token: latestToken,
              user: latestUser,
              isLoading: false,
              isSigningOut: false,
            });

            return;
          }

          // A sessão foi removida enquanto a validação estava
          // em andamento, por exemplo durante um logout.
          await clearAuthSession();

          set({
            status: "anonymous",
            token: null,
            user: null,
            isLoading: false,
            isSigningOut: false,
          });

          return;
        } catch {
          // Se somente a leitura segura falhar temporariamente,
          // preserva a sessão que já havia sido carregada.
          set({
            status: "authenticated",
            token: storedToken,
            user: storedUser,
            isLoading: false,
            isSigningOut: false,
          });

          return;
        }
      }

      await clearAuthSession();

      set({
        status: "anonymous",
        token: null,
        user: null,
        isLoading: false,
        isSigningOut: false,
      });
    }
  },

  async updateUser(payload) {
    const sessionUserId = get().user?.id;

    if (!sessionUserId) {
      throw createSessionExpiredError();
    }

    const session = {
      revision: authSessionRevision,
      userId: sessionUserId,
    };

    return enqueueUserSyncOperation(async () => {
      const currentUser = await getActiveQueuedSessionUser(
        get,
        session,
      );

      const user = {
        ...currentUser,
        ...pickAllowedUserProfileUpdates(payload),
      };

      return persistQueuedUserAndCommit(get, set, session, user);
    });
  },

  async refreshUser() {
    const sessionUserId = get().user?.id;

    if (!sessionUserId) {
      throw createSessionExpiredError();
    }

    const session = {
      revision: authSessionRevision,
      userId: sessionUserId,
    };

    return enqueueUserSyncOperation(async () => {
      await getActiveQueuedSessionUser(get, session);

      const remoteUser = await authService.me();

      assertCitizen(remoteUser);

      if (remoteUser.id !== session.userId) {
        throw createSessionExpiredError();
      }

      const latestUser = await getActiveQueuedSessionUser(
        get,
        session,
      );

      const user = mergeStoredUserWithRemoteUser(latestUser, remoteUser);

      return persistQueuedUserAndCommit(get, set, session, user);
    });
  },
}));

configureApiAuthSession({
  async refreshAccessToken() {
    const auth = await refreshStoredSession();
    return auth.token;
  },

  async handleSessionExpired() {
    const authState = useAuthStore.getState();
    const sessionUserId = authState.user?.id ?? null;

    if (authState.isSigningOut) {
      void suspendPushNotificationSession(sessionUserId).catch(
        () => undefined,
      );
      return;
    }

    markAuthSessionChanged();

    await expirePushNotificationSession(sessionUserId).catch(
      () => undefined,
    );

    await clearAuthSession();

    useAuthStore.setState({
      status: "anonymous",
      token: null,
      user: null,
      isLoading: false,
      isSigningOut: false,
    });
  },
});
