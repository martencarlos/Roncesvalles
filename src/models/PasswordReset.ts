export type PasswordResetStatus = "pending" | "completed" | "expired";

export interface IPasswordReset {
  _id?: string;
  userId: string;
  token: string;
  expiresAt: Date;
  status: PasswordResetStatus;
  createdAt: Date;
  updatedAt: Date;
}
