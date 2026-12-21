export type BlockedMealType = "lunch" | "dinner" | "both";
export type JuntaReason =
  | "Junta general ordinaria"
  | "Junta general extraordinaria";

export interface IBlockedDate {
  _id: string;
  date: Date;
  mealType: BlockedMealType;
  reason: JuntaReason;
  prepararFuego: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}
