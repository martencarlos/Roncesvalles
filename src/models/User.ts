export type UserRole = "user" | "admin" | "it_admin" | "conserje";

export interface IUser {
  _id: string;
  email: string;
  name: string;
  apartmentNumber?: number;
  hashedPassword: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}
