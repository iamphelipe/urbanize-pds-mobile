import { create } from 'zustand';

export type AccountDeletionNotice = {
  recoveryPeriodDays: number;
  scheduledFor: string;
};

type AccountDeletionNoticeState = {
  notice: AccountDeletionNotice | null;
  clearNotice: () => void;
  showNotice: (notice: AccountDeletionNotice) => void;
};

export const useAccountDeletionNoticeStore =
  create<AccountDeletionNoticeState>((set) => ({
    notice: null,
    clearNotice: () => set({ notice: null }),
    showNotice: (notice) => set({ notice }),
  }));
