import * as SecureStore from 'expo-secure-store';

import type { User } from '@/src/types/user';

const AUTH_TOKEN_KEY = 'urbanize.authToken';
const AUTH_REFRESH_TOKEN_KEY = 'urbanize.authRefreshToken';
const AUTH_USER_KEY = 'urbanize.authUser';

const secureStoreOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export async function saveAuthToken(token: string) {
  await SecureStore.setItemAsync(
    AUTH_TOKEN_KEY,
    token,
    secureStoreOptions,
  );
}

export async function getAuthToken() {
  return SecureStore.getItemAsync(
    AUTH_TOKEN_KEY,
    secureStoreOptions,
  );
}

export async function removeAuthToken() {
  await SecureStore.deleteItemAsync(
    AUTH_TOKEN_KEY,
    secureStoreOptions,
  );
}

export async function saveAuthRefreshToken(
  refreshToken: string,
) {
  await SecureStore.setItemAsync(
    AUTH_REFRESH_TOKEN_KEY,
    refreshToken,
    secureStoreOptions,
  );
}

export async function getAuthRefreshToken() {
  return SecureStore.getItemAsync(
    AUTH_REFRESH_TOKEN_KEY,
    secureStoreOptions,
  );
}

export async function removeAuthRefreshToken() {
  await SecureStore.deleteItemAsync(
    AUTH_REFRESH_TOKEN_KEY,
    secureStoreOptions,
  );
}

export async function saveAuthTokens(
  token: string,
  refreshToken: string,
) {
  try {
    // O refresh rotativo é persistido primeiro. Assim, uma
    // interrupção não deixa apenas o refresh antigo já revogado.
    await saveAuthRefreshToken(refreshToken);
    await saveAuthToken(token);
  } catch (error) {
    await Promise.allSettled([
      removeAuthToken(),
      removeAuthRefreshToken(),
    ]);

    throw error;
  }
}

export async function removeAuthTokens() {
  await Promise.all([
    removeAuthToken(),
    removeAuthRefreshToken(),
  ]);
}

export async function saveAuthUser(user: User) {
  await SecureStore.setItemAsync(
    AUTH_USER_KEY,
    JSON.stringify(user),
    secureStoreOptions,
  );
}

export async function getAuthUser() {
  const storedUser = await SecureStore.getItemAsync(
    AUTH_USER_KEY,
    secureStoreOptions,
  );

  if (!storedUser) {
    return null;
  }

  try {
    const user = JSON.parse(storedUser) as User;

    if (!user?.id || !user.role) {
      await removeAuthUser();
      return null;
    }

    return user;
  } catch {
    await removeAuthUser();
    return null;
  }
}

export async function removeAuthUser() {
  await SecureStore.deleteItemAsync(
    AUTH_USER_KEY,
    secureStoreOptions,
  );
}
