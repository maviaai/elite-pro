import { createFileRoute, Link } from "@tanstack/react-router";
export const Route = createFileRoute("/policies")({ component: Policies });
function Policies() {
  return (
    <main className="mx-auto max-w-xl space-y-5 px-5 py-10 leading-7">
      <Link to="/" className="text-accent">
        Elite Pro Trading
      </Link>
      <h1 className="text-3xl font-semibold">Privacy, terms & risk</h1>
      <p className="text-muted">
        Preview draft · 29 December 2026. Use test information only. Preview
        records can disappear on restart.
      </p>
      <h2 className="text-xl font-semibold">Privacy</h2>
      <p>
        We process your account details, password hash, session cookies and
        security settings to sign you in. We store your lists, alerts, layouts,
        drawings, posts, simulated trades and journal to provide the workspace.
        Community content is visible to other users. Keep sensitive information
        out of posts.
      </p>
      <p>
        Hosting and database providers process app requests and records. When
        enabled, identity and email services handle sign-in or recovery. Market
        services may receive your IP address and requested instruments when your
        browser connects directly. For troubleshooting, we may store the last
        failed page path and time with your profile.
      </p>
      <p>
        Use Settings to review security, sign out other devices or delete your
        account and associated workspace. Copies in service logs and backups may
        persist under provider retention policies.
      </p>
      <h2 className="text-xl font-semibold">Terms of use</h2>
      <p>
        Use the preview for personal evaluation. Keep login codes private. Do
        not impersonate others, misuse the service, distribute market data
        without permission or post material you have no right to share. Features
        may change or become unavailable. Paid purchases are disabled.
      </p>
      <h2 className="text-xl font-semibold">Risk disclosure</h2>
      <p>
        Prices may be delayed, incomplete or unavailable. Gold uses futures and
        crypto charts may use USDT pairs. Alerts can miss events. Indicators and
        historical comparisons cannot guarantee returns. This service provides
        education only. Paper orders use virtual funds and never reach a broker.
        Simulated fills omit trading costs and may differ substantially from
        real execution. You can lose money trading.
      </p>
      <Link className="text-accent" to="/login">
        Back to login
      </Link>
    </main>
  );
}
