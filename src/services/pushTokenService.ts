import type { AxiosRequestConfig } from 'axios';

import { api } from '@/src/lib/api';

export type PushTokenPlatform = 'IOS' | 'ANDROID';

type RegisterPushTokenParams = {
  expoPushToken: string;
  platform: PushTokenPlatform;
};

export const pushTokenService = {
  async registerPushToken({
    expoPushToken,
    platform,
  }: RegisterPushTokenParams) {
    const response = await api.post('/push-tokens', {
      expoPushToken,
      platform,
    });

    return response.data;
  },

  async unregisterPushToken(expoPushToken: string) {
    const config: AxiosRequestConfig & {
      _skipAuthRefresh: true;
    } = {
      data: { expoPushToken },
      _skipAuthRefresh: true,
    };
    const response = await api.delete('/push-tokens', config);

    return response.data;
  },
};
