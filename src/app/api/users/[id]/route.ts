export const dynamic = 'force-dynamic';
// src/app/api/users/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import {
  deleteUser,
  findUserById,
  toPublicUser,
  updateUser,
  type UserUpdate,
} from "@/lib/repositories/users";
import { createActivityLog } from "@/lib/repositories/activity-logs";
import { authenticate } from "@/lib/auth-utils";
import { hash } from "bcryptjs";
import { ValidationError } from "@/lib/postgres";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    // Authenticate user
    const currentUser = await authenticate();
    
    if (!currentUser) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }
    
    // Only allow users to access their own data unless they're admins
    if (
      params.id !== currentUser.id && 
      !["admin", "it_admin"].includes(currentUser.role)
    ) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }
    
    const userRecord = await findUserById(params.id);

    if (!userRecord) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }
    
    return NextResponse.json(toPublicUser(userRecord));
    
  } catch (error) {
    console.error(`GET /api/users/${params.id} error:`, error);
    return NextResponse.json(
      { error: "Failed to fetch user" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    // Authenticate user
    const currentUser = await authenticate();
    
    if (!currentUser) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }
    
    // Only allow users to update their own data unless they're IT admins
    if (
      params.id !== currentUser.id && 
      currentUser.role !== "it_admin"
    ) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }
    
    // Get original user data for logging changes
    const originalUser = await findUserById(params.id);
    
    if (!originalUser) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }
    
    const body = await req.json();
    
    // Track changes for activity log
    const changes = [];
    if (body.name && body.name !== originalUser.name) {
      changes.push(`nombre: "${originalUser.name}" ➔ "${body.name}"`);
    }
    
    if (body.role && body.role !== originalUser.role && currentUser.role === "it_admin") {
      changes.push(`rol: "${originalUser.role}" ➔ "${body.role}"`);
    }
    
    if (body.password) {
      changes.push("contraseña");
    }
    
    // Don't allow changing role or apartment unless IT admin
    if (currentUser.role !== "it_admin") {
      delete body.role;
      delete body.apartmentNumber;
    } else if (body.apartmentNumber && body.apartmentNumber !== originalUser.apartmentNumber) {
      changes.push(`apartamento: ${originalUser.apartmentNumber || 'N/A'} ➔ ${body.apartmentNumber}`);
    }
    
    // Hash password if provided
    if (body.password) {
      body.hashedPassword = await hash(body.password, 12);
      delete body.password;
    }
    
    // Prevent email changing if not IT admin
    if (currentUser.role !== "it_admin" && body.email) {
      delete body.email;
    } else if (body.email && body.email !== originalUser.email) {
      changes.push(`correo: "${originalUser.email}" ➔ "${body.email}"`);
    }
    
    const update: UserUpdate = {};
    if (body.name !== undefined) update.name = body.name;
    if (body.role !== undefined) update.role = body.role;
    if (body.apartmentNumber !== undefined) update.apartmentNumber = body.apartmentNumber;
    if (body.hashedPassword !== undefined) update.hashedPassword = body.hashedPassword;
    if (body.email !== undefined) update.email = body.email;

    const updatedUser = await updateUser(params.id, update);
    
    if (!updatedUser) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }
    
    // Log the activity if there were changes
    if (changes.length > 0) {
      let logDetails = '';
      
      if (currentUser.id === params.id) {
        // User updating their own profile
        logDetails = `Usuario ${originalUser.name} actualizó su perfil (${changes.join(', ')})`;
      } else {
        // Admin updating another user
        logDetails = `Admin ${currentUser.name} actualizó la información de ${originalUser.name} (${changes.join(', ')})`;
      }
      
      await createActivityLog({
        action: 'user_update',
        userId: currentUser.id,
        targetUserId: params.id,
        apartmentNumber: updatedUser.apartmentNumber,
        details: logDetails
      });
    }
    
    return NextResponse.json(updatedUser);
    
  } catch (error) {
    console.error(`PUT /api/users/${params.id} error:`, error);
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}

// Only IT admins can delete users
export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    // Authenticate as IT admin
    const currentUser = await authenticate(["it_admin"]);
    
    if (!currentUser) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }
    
    // Get user data before deletion for logging
    const userToDelete = await findUserById(params.id);
    
    if (!userToDelete) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }
    
    // Delete the user
    await deleteUser(params.id);
    
    // Log the deletion
    await createActivityLog({
      action: 'user_delete',
      userId: currentUser.id,
      targetUserId: params.id,
      apartmentNumber: userToDelete.apartmentNumber,
      details: `Admin ${currentUser.name} ha eliminado el usuario ${userToDelete.name}${userToDelete.apartmentNumber ? ` (Apto. #${userToDelete.apartmentNumber})` : ''}`
    });
    
    return NextResponse.json({ message: "User deleted successfully" });
    
  } catch (error) {
    console.error(`DELETE /api/users/${params.id} error:`, error);
    return NextResponse.json(
      { error: "Failed to delete user" },
      { status: 500 }
    );
  }
}
