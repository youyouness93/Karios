import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/site/LegalPage";

export const Route = createFileRoute("/legal/terms")({
  head: () => ({
    meta: [{ title: "Terms of service — Karios" }, { name: "description", content: "Terms that govern the use of the Karios platform." }],
    links: [{ rel: "canonical", href: "https://karios.ca/legal/terms" }],
  }),
  component: () => (
    <LegalPage title="Terms of service" updated="November 30, 2026">
      <p>
        These terms govern the use of the Karios platform and website ("the service"). By creating an account or using the
        service, the customer organization and its users accept these terms. A signed order form or agreement prevails over
        these terms where they differ.
      </p>
      <h2>1. The service</h2>
      <p>
        Karios is a web platform for breakdown response, work orders, preventive maintenance and maintenance reporting. We
        may improve and change features over time without reducing the core service during a paid subscription.
      </p>
      <h2>2. Accounts</h2>
      <p>
        The customer is responsible for its users, for keeping passwords and PINs confidential, and for activity under its
        account. Notify us without delay of any unauthorized use.
      </p>
      <h2>3. Acceptable use</h2>
      <p>
        Do not attempt to access other customers' data, disrupt the service, reverse engineer it, or use it for unlawful
        purposes.
      </p>
      <h2>4. Safety</h2>
      <p>
        Karios helps organize maintenance work. It does not replace the customer's safety procedures, lockout/tagout rules,
        or the judgment of qualified personnel, and must not be used as a safety system.
      </p>
      <h2>5. Fees and billing</h2>
      <p>
        Fees are based on the number of sites and machines, as shown on the pricing page or in the order form. Annual plans
        are invoiced in advance; month-to-month plans carry a 15% surcharge. Prices exclude applicable taxes. Unpaid invoices
        may lead to suspension after notice.
      </p>
      <h2>6. Pilot</h2>
      <p>
        A pilot runs for 30 days on an agreed scope. If the customer subscribes at the end of the pilot, the pilot fee is
        deducted from the first invoice.
      </p>
      <h2>7. Customer data</h2>
      <p>
        The customer owns its data. We process it only to provide the service, as described in the{" "}
        <a href="/legal/privacy">privacy policy</a>. The customer can export its data at any time.
      </p>
      <h2>8. Availability and support</h2>
      <p>
        We aim for high availability and announce planned maintenance in advance when possible. Support is provided by email at{" "}
        <a href="mailto:contact@karios.ca">contact@karios.ca</a> on business days.
      </p>
      <h2>9. Term and termination</h2>
      <p>
        Subscriptions renew for the same period unless cancelled before renewal. Either party may terminate for a material
        breach not cured within 30 days of notice. After termination, data is available for export for 30 days, then deleted.
      </p>
      <h2>10. Liability</h2>
      <p>
        To the extent permitted by law, the service is provided "as is", and our total liability is limited to the fees paid
        in the twelve months before the claim. We are not liable for indirect damages, including lost production or profit.
      </p>
      <h2>11. Governing law</h2>
      <p>These terms are governed by the laws of the Province of Quebec and the federal laws of Canada that apply there.</p>
    </LegalPage>
  ),
});
