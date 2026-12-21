export type MealType = "lunch" | "dinner";
export type BookingStatus = "pending" | "completed" | "cancelled";

export interface IBooking {
  apartmentNumber: number;
  date: Date;
  mealType: MealType;
  numberOfPeople: number;
  tables: number[];
  prepararFuego: boolean;
  reservaHorno: boolean;
  status: BookingStatus;
  internalNotes?: string;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  noCleaningService?: boolean;
  cleaningHours?: number | null;
  _id: string;
}
