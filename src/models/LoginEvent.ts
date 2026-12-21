export type LoginDeviceType = "desktop" | "mobile" | "tablet";

export interface ILoginEvent {
  _id: string;
  userId: string;
  timestamp: Date;
  ipAddress: string;
  userAgent: string;
  browser: string;
  deviceType: LoginDeviceType;
  location: string;
  success: boolean;
  failureReason?: string;
  createdAt: Date;
  updatedAt: Date;
}
