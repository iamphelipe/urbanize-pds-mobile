import * as SecureStore from 'expo-secure-store';

const PUSH_REGISTRATION_KEY = 'urbanize.pushRegistration';

const secureStoreOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export type StoredPushRegistration = {
  expoPushToken: string;
  userId: string;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStoredPushRegistration(
  value: unknown,
): value is StoredPushRegistration {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const registration = value as Record<string, unknown>;

  return (
    isNonEmptyString(registration.expoPushToken) &&
    isNonEmptyString(registration.userId)
  );
}

export async function getStoredPushRegistration() {
  const storedRegistration = await SecureStore.getItemAsync(
    PUSH_REGISTRATION_KEY,
    secureStoreOptions,
  );

  if (!storedRegistration) {
    return null;
  }

  try {
    const registration: unknown = JSON.parse(storedRegistration);

    if (!isStoredPushRegistration(registration)) {
      await clearPushRegistration();
      return null;
    }

    return registration;
  } catch {
    await clearPushRegistration();
    return null;
  }
}

export async function savePushRegistration(
  registration: StoredPushRegistration,
) {
  await SecureStore.setItemAsync(
    PUSH_REGISTRATION_KEY,
    JSON.stringify(registration),
    secureStoreOptions,
  );
}

export async function clearPushRegistration() {
  await SecureStore.deleteItemAsync(
    PUSH_REGISTRATION_KEY,
    secureStoreOptions,
  );
}
