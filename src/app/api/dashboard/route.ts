export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { authenticate } from "@/lib/auth-utils";
import { getDashboardData } from "@/lib/dashboard-data";

export async function GET() {
  try {
    const user = await authenticate(["it_admin"]);

    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const dashboard = await getDashboardData();

    return NextResponse.json(dashboard, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("Error in dashboard API:", error);
    return NextResponse.json(
      { error: "No se pudieron cargar los datos del panel" },
      { status: 500 }
    );
  }
}
