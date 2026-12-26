import { PageContainer } from "@/components/layout/PageShell";
import DashboardSkeleton from "@/components/admin/dashboard/DashboardSkeleton";
import "@/styles/dashboard.css";

export default function DashboardLoading() {
  return (
    <PageContainer className="dash-world pb-16 pt-6 sm:pt-8">
      <DashboardSkeleton />
    </PageContainer>
  );
}
