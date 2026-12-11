import { Redirect, Stack } from 'expo-router';

import { Loading } from '@/src/components/Loading';
import { useAuthStore } from '@/src/store/authStore';

export default function AuthLayout() {
  const status = useAuthStore((state) => state.status);

  if (status === 'loading') {
    return <Loading message="Carregando sua sessão..." />;
  }

  if (status === 'authenticated') {
    return <Redirect href="/home" />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}
