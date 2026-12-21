export const dynamic = 'force-dynamic';
// src/app/api/users/route.ts
import { NextResponse } from "next/server";
import { listUsersWithoutPasswords } from "@/lib/repositories/users";
import { authenticate } from "@/lib/auth-utils";

export async function GET() {
  try {
    // Authenticate and check if admin or IT admin
    const user = await authenticate(["admin", "it_admin"]);
    
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }
    
    // Get all users without password info
    const users = await listUsersWithoutPasswords();
    
    return NextResponse.json(users);
    
  } catch (error) {
    console.error("GET /api/users error:", error);
    return NextResponse.json(
      { error: "Failed to fetch users" },
      { status: 500 }
    );
  }
}
