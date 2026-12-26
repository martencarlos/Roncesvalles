import { Metadata } from "next";
import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { PageContainer } from "@/components/layout/PageShell";
import AdminDashboard from "@/components/admin/AdminDashboard";
import "@/styles/dashboard.css";

export const metadata: Metadata = {
  title: "Panel de control | Administración",
  description:
    "Resumen operativo de la actividad, las reservas y la comunidad de Roncesvalles.",
};

export default async function AdminDashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin/dashboard");
  }

  if (session.user.role !== "it_admin") {
    redirect("/unauthorized");
  }

  const todayLabel = new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
    .format(new Date())
    .replace(",", "");

  return (
    <PageContainer className="dash-world pb-16 pt-6 sm:pt-8">
      <AdminDashboard
        adminName={session.user.name}
        todayLabel={todayLabel}
      />
    </PageContainer>
  );
}
