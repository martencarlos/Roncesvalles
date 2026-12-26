export const dynamic = "force-dynamic";
// src/app/api/blocked-dates/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { deleteBlockedDate, findBlockedDateById } from "@/lib/repositories/blocked-dates";
import { createActivityLog } from "@/lib/repositories/activity-logs";
import { formatActivityDate } from "@/lib/activity-format";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    if (session.user.role !== "it_admin") {
      return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
    }

    const block = await findBlockedDateById(params.id);
    if (!block) {
      return NextResponse.json(
        { error: "Bloqueo no encontrado" },
        { status: 404 }
      );
    }

    await deleteBlockedDate(params.id);

    const mealLabel =
      block.mealType === "lunch"
        ? "comida"
        : block.mealType === "dinner"
        ? "cena"
        : "comida y cena";
    await createActivityLog({
      action: "delete",
      userId: session.user.id,
      details: `Admin IT ${session.user.name} eliminó bloqueo de ${mealLabel} el ${formatActivityDate(block.date)} (${block.reason})`,
    });

    return NextResponse.json({ message: "Bloqueo eliminado correctamente" });
  } catch (error) {
    console.error("DELETE /api/blocked-dates/[id] error:", error);
    return NextResponse.json(
      { error: "Error al eliminar el bloqueo" },
      { status: 500 }
    );
  }
}
