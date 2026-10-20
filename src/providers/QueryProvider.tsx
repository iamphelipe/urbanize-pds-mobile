import { QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';

import { usePendingServiceRequestSync } from '@/hooks/usePendingServiceRequestSync';
import { useReactQueryAppState } from '@/hooks/useReactQueryAppState';
import { useReactQueryOnlineManager } from '@/hooks/useReactQueryOnlineManager';
import { queryClient } from '@/src/lib/queryClient';

export function QueryProvider({
  children,
}: PropsWithChildren) {
  useReactQueryAppState();
  useReactQueryOnlineManager();
  usePendingServiceRequestSync();

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}
