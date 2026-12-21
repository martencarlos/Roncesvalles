export type FeedbackType = "bug" | "feature" | "question" | "other";
export type FeedbackStatus = "new" | "in-progress" | "resolved";

export interface IFeedback {
  _id: string;
  name: string;
  apartmentNumber?: number;
  email: string;
  type: FeedbackType;
  content: string;
  status: FeedbackStatus;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}
