import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/bits";

export const Route = createFileRoute("/_app/inbox")({ component: InboxPage });

function InboxPage() {
  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Inbox</PageTitle>
      <p className="mt-4 text-sm text-muted">No messages. Alerts you set stay on the Price alerts page.</p>
    </main>
  );
}
