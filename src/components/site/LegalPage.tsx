import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { SitePage } from "./SiteLayout";
import { siteHead, useLang, type Lang } from "./i18n";

export function LegalPage({ title, updated, lang, children }: { title: string; updated: string; lang: Lang; children: ReactNode }) {
  return (
    <SitePage lang={lang}>
      <div className="mx-auto max-w-3xl px-5 py-16">
        <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {lang === "fr" ? "Dernière mise à jour : " : "Last updated: "}
          {updated}
        </p>
        <div className="site-prose mt-8">{children}</div>
      </div>
    </SitePage>
  );
}

function SiteA({ to, children }: { to: string; children: ReactNode }) {
  const { href } = useLang();
  return <Link to={href(to) as never}>{children}</Link>;
}

const Mail = () => <a href="mailto:contact@karios.ca">contact@karios.ca</a>;

// ---------------------------------------------------------------- privacy

export function privacyHead(lang: Lang) {
  return siteHead({
    lang,
    image: false,
    path: lang === "fr" ? "/fr/legal/confidentialite" : "/legal/privacy",
    title: lang === "fr" ? "Politique de confidentialité — Karios" : "Privacy policy — Karios",
    description:
      lang === "fr"
        ? "Comment Karios recueille, utilise et protège les renseignements personnels."
        : "How Karios collects, uses and protects personal information.",
  });
}

export function Privacy({ lang }: { lang: Lang }) {
  if (lang === "fr") {
    return (
      <LegalPage lang="fr" title="Politique de confidentialité" updated="2 décembre 2026">
        <p>
          Cette politique explique comment Karios (« nous ») recueille, utilise et protège les renseignements personnels lorsque
          vous visitez karios.ca ou utilisez la plateforme Karios. Karios est exploité au Canada et respecte la <em>Loi sur la
          protection des renseignements personnels et les documents électroniques</em> (LPRPDE) ainsi que les lois provinciales
          applicables, dont la Loi 25 au Québec.
        </p>
        <h2>Renseignements recueillis</h2>
        <ul>
          <li><strong>Demandes de démo</strong> : nom, courriel professionnel, entreprise, poste, nombre de machines, pays, langue et votre message.</li>
          <li><strong>Comptes</strong> : nom, adresse courriel et rôle de chaque utilisateur de la plateforme.</li>
          <li><strong>Données d'exploitation</strong> saisies par nos clients : machines, pannes, bons de travail, plans de maintenance, horaires et statuts des techniciens.</li>
          <li><strong>Données techniques</strong> : informations sur l'appareil et le navigateur, et journaux nécessaires au fonctionnement et à la sécurité du service, ainsi que les abonnements aux notifications que vous activez.</li>
        </ul>
        <p>Nous n'utilisons aucun traceur publicitaire et ne vendons aucun renseignement personnel.</p>
        <h2>Utilisation</h2>
        <ul>
          <li>Fournir, sécuriser et soutenir le service.</li>
          <li>Répondre aux demandes de démo et communiquer avec nos clients au sujet de leur compte.</li>
          <li>Améliorer le produit, à partir de données agrégées.</li>
        </ul>
        <h2>Données des clients</h2>
        <p>
          Pour les données d'exploitation, c'est notre client (l'entreprise qui utilise Karios) qui décide de ce qui est recueilli et
          de son utilisation ; nous les traitons pour son compte, uniquement pour fournir le service. Les données de chaque entreprise
          sont isolées de celles des autres clients.
        </p>
        <h2>Fournisseurs et lieu de stockage</h2>
        <p>
          Nous faisons appel à des fournisseurs infonuagiques reconnus pour l'hébergement, la base de données et l'envoi de courriels.
          Les données peuvent être conservées ou traitées à l'extérieur de votre province ou du Canada ; elles restent alors protégées
          par des mesures contractuelles et techniques.
        </p>
        <h2>Conservation</h2>
        <p>
          Nous conservons les renseignements personnels le temps nécessaire aux fins décrites ci-dessus. Les données d'un client sont
          supprimées sur demande à la fin de l'abonnement, après lui avoir offert une exportation finale. Les demandes de démo sont
          conservées au plus 24 mois.
        </p>
        <h2>Sécurité</h2>
        <p>
          Les connexions sont chiffrées (HTTPS), les données sont chiffrées au repos, l'accès est limité selon le rôle et les appareils
          du plancher sont verrouillés par NIP.
        </p>
        <h2>Vos droits</h2>
        <p>
          Vous pouvez demander l'accès à vos renseignements personnels, leur rectification ou leur suppression, et retirer votre
          consentement. Écrivez-nous à <Mail /> avec l'objet « Demande de confidentialité ». Nous répondons dans un délai de 30 jours.
        </p>
        <h2>Responsable de la protection des renseignements personnels</h2>
        <p>
          Le fondateur de Karios est responsable de la protection des renseignements personnels. Vous pouvez le joindre à <Mail />.
        </p>
        <h2>Modifications</h2>
        <p>Nous pouvons mettre cette politique à jour. La date en haut de la page indique la version en vigueur.</p>
        <p>
          Voir aussi nos <SiteA to="/legal/terms">conditions d'utilisation</SiteA>.
        </p>
      </LegalPage>
    );
  }
  return (
    <LegalPage lang="en" title="Privacy policy" updated="December 2, 2026">
      <p>
        This policy explains how Karios ("we") collects, uses and protects personal information when you visit karios.ca or use
        the Karios platform. Karios is operated from Canada and follows the <em>Personal Information Protection and Electronic
        Documents Act</em> (PIPEDA) and applicable provincial laws, including Quebec's Law 25.
      </p>
      <h2>Information we collect</h2>
      <ul>
        <li><strong>Demo requests</strong>: name, work email, company, role, number of machines, country, language and your message.</li>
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
        For operational data, our customer (the company using Karios) decides what is collected and how it is used; we process it
        on their behalf and only to provide the service. Each company's data is isolated from every other customer.
      </p>
      <h2>Service providers and storage</h2>
      <p>
        We use reputable cloud providers for hosting, database and email delivery. Data may be stored or processed outside your
        province or Canada; in that case it remains protected by contractual and technical safeguards.
      </p>
      <h2>Retention</h2>
      <p>
        We keep personal information as long as needed for the purposes above. Customer data is deleted on request at the end of the
        subscription, after a final export is offered. Demo requests are kept for up to 24 months.
      </p>
      <h2>Security</h2>
      <p>
        Connections are encrypted (HTTPS), data is encrypted at rest, access is limited by role and shop-floor devices are locked by
        PIN.
      </p>
      <h2>Your rights</h2>
      <p>
        You may request access to, correction of, or deletion of your personal information, and withdraw your consent. Write to us
        at <Mail /> with the subject "Privacy request". We answer within 30 days.
      </p>
      <h2>Person in charge of personal information</h2>
      <p>The founder of Karios is responsible for the protection of personal information and can be reached at <Mail />.</p>
      <h2>Changes</h2>
      <p>We may update this policy. The date at the top shows the latest version.</p>
      <p>
        See also our <SiteA to="/legal/terms">terms of service</SiteA>.
      </p>
    </LegalPage>
  );
}

// ---------------------------------------------------------------- terms

export function termsHead(lang: Lang) {
  return siteHead({
    lang,
    image: false,
    path: lang === "fr" ? "/fr/legal/conditions" : "/legal/terms",
    title: lang === "fr" ? "Conditions d'utilisation — Karios" : "Terms of service — Karios",
    description: lang === "fr" ? "Conditions qui encadrent l'utilisation de la plateforme Karios." : "Terms that govern the use of the Karios platform.",
  });
}

export function Terms({ lang }: { lang: Lang }) {
  if (lang === "fr") {
    return (
      <LegalPage lang="fr" title="Conditions d'utilisation" updated="2 décembre 2026">
        <p>
          Les présentes conditions encadrent l'utilisation de la plateforme et du site Karios (« le service »). En créant un compte ou
          en utilisant le service, l'organisation cliente et ses utilisateurs acceptent ces conditions. Un bon de commande ou une
          entente signée prévaut sur ces conditions en cas de divergence.
        </p>
        <h2>1. Le service</h2>
        <p>
          Karios est une plateforme web de réponse aux pannes, de bons de travail, de maintenance préventive et de rapports de
          maintenance. Nous pouvons améliorer et modifier les fonctionnalités au fil du temps, sans réduire le service essentiel
          pendant un abonnement payé.
        </p>
        <h2>2. Comptes</h2>
        <p>
          Le client est responsable de ses utilisateurs, de la confidentialité des mots de passe et des NIP, et de l'activité sur son
          compte. Il doit nous aviser sans délai de toute utilisation non autorisée.
        </p>
        <h2>3. Utilisation acceptable</h2>
        <p>
          Il est interdit de tenter d'accéder aux données d'autres clients, de perturber le service, d'en faire l'ingénierie inverse ou
          de l'utiliser à des fins illégales.
        </p>
        <h2>4. Sécurité au travail</h2>
        <p>
          Karios aide à organiser le travail de maintenance. Il ne remplace ni les procédures de sécurité du client, ni les règles de
          cadenassage, ni le jugement du personnel qualifié, et ne doit pas être utilisé comme système de sécurité.
        </p>
        <h2>5. Frais et facturation</h2>
        <p>
          Les frais sont établis selon le nombre de sites et de machines, comme indiqué sur la page des tarifs ou dans le bon de
          commande. Les forfaits annuels sont facturés d'avance ; les forfaits au mois comportent une majoration de 15 %. Les prix
          excluent les taxes applicables. Les factures impayées peuvent entraîner une suspension après avis.
        </p>
        <h2>6. Pilote</h2>
        <p>
          Un pilote dure 30 jours sur une portée convenue. Si le client s'abonne à la fin du pilote, les frais du pilote sont déduits
          de la première facture.
        </p>
        <h2>7. Données du client</h2>
        <p>
          Le client est propriétaire de ses données. Nous les traitons uniquement pour fournir le service, comme décrit dans la{" "}
          <SiteA to="/legal/privacy">politique de confidentialité</SiteA>. Le client peut exporter ses données en tout temps.
        </p>
        <h2>8. Disponibilité et soutien</h2>
        <p>
          Nous visons une haute disponibilité et annonçons les entretiens planifiés à l'avance lorsque c'est possible. Le soutien est
          offert par courriel à <Mail /> les jours ouvrables.
        </p>
        <h2>9. Durée et résiliation</h2>
        <p>
          Les abonnements se renouvellent pour la même durée sauf résiliation avant le renouvellement. Chaque partie peut résilier en
          cas de manquement important non corrigé dans les 30 jours suivant un avis. Après la résiliation, les données restent
          exportables pendant 30 jours, puis sont supprimées.
        </p>
        <h2>10. Responsabilité</h2>
        <p>
          Dans la mesure permise par la loi, le service est fourni « tel quel » et notre responsabilité totale est limitée aux frais
          payés au cours des douze mois précédant la réclamation. Nous ne sommes pas responsables des dommages indirects, y compris
          les pertes de production ou de profit.
        </p>
        <h2>11. Droit applicable</h2>
        <p>Ces conditions sont régies par les lois de la province de Québec et les lois fédérales du Canada qui s'y appliquent.</p>
        <h2>12. Langue</h2>
        <p>
          Ces conditions sont offertes en français et en anglais. Les parties ont expressément souhaité que la version française soit
          disponible ; en cas de divergence, la version française prévaut pour les clients du Québec.
        </p>
      </LegalPage>
    );
  }
  return (
    <LegalPage lang="en" title="Terms of service" updated="December 2, 2026">
      <p>
        These terms govern the use of the Karios platform and website ("the service"). By creating an account or using the service,
        the customer organization and its users accept these terms. A signed order form or agreement prevails over these terms where
        they differ.
      </p>
      <h2>1. The service</h2>
      <p>
        Karios is a web platform for breakdown response, work orders, preventive maintenance and maintenance reporting. We may improve
        and change features over time without reducing the core service during a paid subscription.
      </p>
      <h2>2. Accounts</h2>
      <p>
        The customer is responsible for its users, for keeping passwords and PINs confidential, and for activity under its account.
        Notify us without delay of any unauthorized use.
      </p>
      <h2>3. Acceptable use</h2>
      <p>Do not attempt to access other customers' data, disrupt the service, reverse engineer it, or use it for unlawful purposes.</p>
      <h2>4. Safety</h2>
      <p>
        Karios helps organize maintenance work. It does not replace the customer's safety procedures, lockout/tagout rules, or the
        judgment of qualified personnel, and must not be used as a safety system.
      </p>
      <h2>5. Fees and billing</h2>
      <p>
        Fees are based on the number of sites and machines, as shown on the pricing page or in the order form. Annual plans are
        invoiced in advance; month-to-month plans carry a 15% surcharge. Prices exclude applicable taxes. Unpaid invoices may lead to
        suspension after notice.
      </p>
      <h2>6. Pilot</h2>
      <p>
        A pilot runs for 30 days on an agreed scope. If the customer subscribes at the end of the pilot, the pilot fee is deducted from
        the first invoice.
      </p>
      <h2>7. Customer data</h2>
      <p>
        The customer owns its data. We process it only to provide the service, as described in the{" "}
        <SiteA to="/legal/privacy">privacy policy</SiteA>. The customer can export its data at any time.
      </p>
      <h2>8. Availability and support</h2>
      <p>
        We aim for high availability and announce planned maintenance in advance when possible. Support is provided by email at{" "}
        <Mail /> on business days.
      </p>
      <h2>9. Term and termination</h2>
      <p>
        Subscriptions renew for the same period unless cancelled before renewal. Either party may terminate for a material breach not
        cured within 30 days of notice. After termination, data is available for export for 30 days, then deleted.
      </p>
      <h2>10. Liability</h2>
      <p>
        To the extent permitted by law, the service is provided "as is", and our total liability is limited to the fees paid in the
        twelve months before the claim. We are not liable for indirect damages, including lost production or profit.
      </p>
      <h2>11. Governing law</h2>
      <p>These terms are governed by the laws of the Province of Quebec and the federal laws of Canada that apply there.</p>
      <h2>12. Language</h2>
      <p>
        These terms are available in English and French. The parties have expressly requested that a French version be available;
        for customers in Quebec, the French version prevails in case of discrepancy.
      </p>
    </LegalPage>
  );
}
