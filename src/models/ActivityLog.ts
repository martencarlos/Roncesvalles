export type ActivityAction =
  | "create"
  | "update"
  | "delete"
  | "confirm"
  | "user_create"
  | "user_update"
  | "user_delete";

export interface IActivityLog {
  _id: string;
  action: ActivityAction;
  apartmentNumber?: number;
  userId: string;
  targetUserId?: string;
  details: string;
  timestamp: Date;
}
