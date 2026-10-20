export type UpdateCitizenProfilePayload = {
  name: string;
};

export type CitizenEmailChangeRequestPayload = {
  email: string;
};

export type CitizenEmailChangeConfirmationPayload = {
  code: string;
};

export type CitizenEmailChangeCodeResponse = {
  message: string;
  email: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
};

export type CitizenEmailChangeConfirmationResponse = {
  message: string;
  email: string;
};
