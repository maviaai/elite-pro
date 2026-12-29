import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/bits";

export const Route = createFileRoute("/_app/help")({ component: HelpPage });

function HelpPage() {
  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Help center</PageTitle>
      <div className="mt-5 space-y-4 text-sm leading-6 text-muted">
        <p>Elite Pro Trading is a market analysis and practice workspace. Prices come from public market prints. If a feed fails, the symbol shows no quote instead of a made-up number.</p>
        <p>Create an account with email and a password of at least 8 characters. When enabled, Google and X open the provider sign-in outside the page. Log out ends the session on this device.</p>
        <p>Nothing on this desk is financial advice, and no order is sent to a broker.</p>
      </div>
      <a className="mt-5 block text-sm text-muted underline" href="/policies">Privacy, terms and risk</a>
    </main>
  );
}
