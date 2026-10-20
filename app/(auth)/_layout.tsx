import { Href, Stack, router } from 'expo-router';
import { useEffect } from 'react';

import { Loading } from '@/src/components/Loading';
import { citizenAddressService } from '@/src/services/citizenAddressService';
import { useAuthStore } from '@/src/store/authStore';

export default function AuthLayout() {
  const { status, user } = useAuthStore();

  useEffect(() => {
    let isMounted = true;

    async function redirectAuthenticatedUser() {
      if (status !== 'authenticated' || !user) {
        return;
      }

      const address = await citizenAddressService.getMyAddress();

      if (!isMounted) {
        return;
      }

      router.replace(
        (address ? '/home' : '/address-setup/map') as Href,
      );
    }

    redirectAuthenticatedUser();

    return () => {
      isMounted = false;
    };
  }, [status, user]);

  if (status === 'loading' || user) {
    return <Loading message="Carregando sua sessão..." />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}
