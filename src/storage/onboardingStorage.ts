import AsyncStorage from "@react-native-async-storage/async-storage";

const ONBOARDING_COMPLETED_KEY = "@urbanize:onboarding_completed";

/**
 * Verifica se o onboarding já foi concluído nesta instalação.
 */
export async function hasCompletedOnboarding(): Promise<boolean> {
  const value = await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY);

  return value === "true";
}

/**
 * Registra que o usuário concluiu ou pulou o onboarding.
 *
 * A preferência é local e independente da conta do cidadão.
 */
export async function markOnboardingCompleted(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, "true");
}
