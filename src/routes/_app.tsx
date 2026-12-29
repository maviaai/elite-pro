import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const { user, isPending } = useCurrentUserState();
  if (isPending)
    return (
      <div
        role="status"
        className="grid min-h-screen place-items-center bg-bg text-sm text-muted"
      >
        Loading your workspace…
      </div>
    );
  if (!user) return <RedirectToSignIn />;
  return (
    <Shell key={user.id}>
      <Outlet />
    </Shell>
  );
}
