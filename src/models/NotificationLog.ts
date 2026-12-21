export interface INotificationLog {
  _id: string;
  title: string;
  body: string;
  tag?: string;
  sentAt: Date;
}
