import type { User } from './user';

export type LoginPayload = {
  email: string;
  password: string;
};

export type RegisterPayload = {
  name: string;
  email: string;
  password: string;
  cpf?: string;
  phone?: string;
  birthDate?: string;
};

export type AuthResponse = {
  token: string;
  refreshToken: string;
  user: User;
};

export type RegisterCitizenResponse = {
  message: string;
  email: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
};

export type VerifyCitizenEmailPayload = {
  email: string;
  code: string;
};

export type ResendCitizenEmailVerificationPayload = {
  email: string;
};

export type CitizenEmailVerificationResponse =
  AuthResponse & {
    nextStep: 'ADDRESS_SETUP';
  };

export type GoogleAuthenticationPayload = {
  idToken: string;
};

export type GoogleAuthenticatedResponse =
  AuthResponse & {
    nextStep: 'AUTHENTICATED';
  };

export type PendingGoogleRegistrationResponse = {
  nextStep: 'COMPLETE_REGISTRATION';
  continuationToken: string;
  expiresInSeconds: number;
  profile: {
    name: string;
    email: string;
  };
};

export type PendingGoogleAccountLinkResponse = {
  nextStep: 'VERIFY_ACCOUNT_LINK';
  continuationToken: string;
  email: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
};

export type GoogleAuthenticationResponse =
  | GoogleAuthenticatedResponse
  | PendingGoogleRegistrationResponse
  | PendingGoogleAccountLinkResponse;

export type CompleteGoogleRegistrationPayload = {
  continuationToken: string;
  name: string;
  cpf?: string;
  birthDate: string;
  phone?: string;
};

export type CompleteGoogleRegistrationResponse =
  AuthResponse & {
    nextStep: 'ADDRESS_SETUP';
  };

export type VerifyGoogleAccountLinkPayload = {
  continuationToken: string;
  code: string;
};

export type ResendGoogleAccountLinkCodePayload = {
  continuationToken: string;
};

export type GoogleAccountLinkCodeResendResponse = {
  message: string;
  email: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
};

export type PasswordRecoveryMessageResponse = {
  message: string;
};

export type RequestPasswordRecoveryPayload = {
  email: string;
};

export type VerifyPasswordRecoveryPayload = {
  email: string;
  code: string;
};

export type VerifyPasswordRecoveryResponse = {
  resetToken: string;
  expiresInSeconds: number;
};

export type ResetPasswordWithRecoveryPayload = {
  resetToken: string;
  newPassword: string;
  confirmPassword: string;
};

export type SocialAuthProvider = 'GOOGLE' | 'APPLE';
export type AppleAuthenticationPayload = {
  idToken: string;
  authorizationCode: string;
  challengeToken: string;
  name?: string;
};
