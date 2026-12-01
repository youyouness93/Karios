import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/site/LegalPage";

export const Route = createFileRoute("/legal/privacy")({
  head: () => ({
    meta: [{ title: "Privacy policy — Karios" }, { name: "description", content: "How Karios collects, uses and protects personal information." }],
    links: [{ rel: "canonical", href: "https://karios.ca/legal/privacy" }],
  }),
  component: () => (
    <LegalPage title="Privacy policy" updated="November 30, 2026">
      <p>
        This policy explains how Karios ("we") collects, uses and protects personal information when you visit karios.ca or
        use the Karios platform. Karios is operated from Canada and follows the <em>Personal Information Protection and
        Electronic Documents Act</em> (PIPEDA) and applicable provincial laws, including Quebec's Law 25.
      </p>
      <h2>Information we collect</h2>
      <ul>
        <li><strong>Demo requests</strong>: name, work email, company, role, number of machines, country and your message.</li>
        <li><strong>Account information</strong>: name, email address and role of each user of the platform.</li>
        <li><strong>Operational data</strong> entered by our customers: machines, breakdowns, work orders, maintenance plans, technician schedules and statuses.</li>
        <li><strong>Technical data</strong>: device and browser information and logs needed to run and secure the service, and push notification subscriptions you enable.</li>
      </ul>
      <p>We do not use advertising trackers and we do not sell personal information.</p>
      <h2>How we use it</h2>
      <ul>
        <li>To provide, secure and support the service.</li>
        <li>To answer demo requests and communicate with customers about their account.</li>
        <li>To improve the product, using aggregated information.</li>
      </ul>
      <h2>Customer data</h2>
      <p>
        For operational data, our customer (the company using Karios) decides what is collected and how it is used; we
        process it on their behalf and only to provide the service. Each company's data is isolated from every other
        customer.
      </p>
      <h2>Service providers and storage</h2>
      <p>
        We use reputable cloud providers for hosting, database and email delivery. Data may be stored or processed outside
        your province or Canada; in that case it remains protected by contractual and technical safeguards.
      </p>
      <h2>Retention</h2>
      <p>
        We keep personal information as long as needed for the purposes above. Customer data is deleted on request at the
        end of the subscription, after a final export is offered. Demo requests are kept for up to 24 months.
      </p>
      <h2>Security</h2>
      <p>
        Connections are encrypted (HTTPS), data is encrypted at rest, access is limited by role and shop-floor devices are
        locked by PIN.
      </p>
      <h2>Your rights</h2>
      <p>
        You may request access to, correction of, or deletion of your personal information, and withdraw your consent. Write to
        us at <a href="mailto:contact@karios.ca">contact@karios.ca</a> with the subject "Privacy request". We answer within 30 days.
      </p>
      <h2>Contact</h2>
      <p>Questions about this policy: <a href="mailto:contact@karios.ca">contact@karios.ca</a>.</p>
      <h2>Changes</h2>
      <p>We may update this policy. The date at the top shows the latest version.</p>
    </LegalPage>
  ),
});
