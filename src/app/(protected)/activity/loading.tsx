import { PageContainer } from "@/components/layout/PageShell";
import ActivitySkeleton from "@/components/activity/ActivitySkeleton";
import "@/styles/activity.css";

export default function ActivityLoading() {
  return (
    <PageContainer className="activity-world pb-16 pt-6 sm:pt-8">
      <ActivitySkeleton />
    </PageContainer>
  );
}
