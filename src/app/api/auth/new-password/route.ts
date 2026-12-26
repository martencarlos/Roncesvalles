export const dynamic = 'force-dynamic';
// src/app/api/auth/new-password/route.ts
import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, updateUser } from "@/lib/repositories/users";
import {
  completePasswordReset,
  findValidPasswordReset,
} from "@/lib/repositories/password-resets";
import crypto from "crypto";
import { hash } from "bcryptjs";
import { createActivityLog } from "@/lib/repositories/activity-logs";

// This endpoint handles setting a new password using a valid reset token
export async function POST(req: NextRequest) {
  try {
    const { token, email, password } = await req.json();
    
    // Validate inputs
    if (!token || !email || !password) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }
    
    // Validate password length
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long" },
        { status: 400 }
      );
    }
    
    // Find user by email
    const user = await findUserByEmail(email);
    
    if (!user) {
      return NextResponse.json(
        { error: "Invalid reset request" },
        { status: 400 }
      );
    }
    
    // Hash the provided token for comparison
    const hashedToken = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");
    
    // Find valid reset token
    const resetRequest = await findValidPasswordReset(user._id, hashedToken);
    
    if (!resetRequest) {
      return NextResponse.json(
        { error: "Invalid or expired reset link" },
        { status: 400 }
      );
    }
    
    // Hash the new password
    const hashedPassword = await hash(password, 12);
    
    // Update user's password
    await updateUser(user._id, { hashedPassword });
    
    // Mark the reset token as completed instead of deleting it
    await completePasswordReset(resetRequest._id);

    await createActivityLog({
      action: "user_update",
      userId: user._id,
      targetUserId: user._id,
      apartmentNumber: user.apartmentNumber,
      details: `Usuario ${user.name} restableció su contraseña`,
    });
    
    return NextResponse.json(
      { success: true, message: "Password updated successfully" },
      { status: 200 }
    );
    
  } catch (error) {
    console.error("New password error:", error);
    
    return NextResponse.json(
      { error: "Failed to update password" },
      { status: 500 }
    );
  }
}
