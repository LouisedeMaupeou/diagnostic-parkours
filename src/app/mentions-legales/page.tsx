import type { Metadata } from "next";
import { ACompleter, PageLegale } from "@/components/page-legale";

export const metadata: Metadata = {
  title: "Mentions légales — Diagnostic Parkours",
};

export default function PageMentionsLegales() {
  return (
    <PageLegale titre="Mentions légales" maj="2 décembre 2026">
      <h2>Éditeur du site</h2>
      <p>
        Le site <strong>diagnostic.parkours.fr</strong> est édité par{" "}
        <ACompleter>dénomination sociale de Parkours</ACompleter>,{" "}
        <ACompleter>forme juridique</ACompleter> au capital de{" "}
        <ACompleter>montant</ACompleter> euros, immatriculée au RCS de{" "}
        <ACompleter>ville</ACompleter> sous le numéro{" "}
        <ACompleter>SIREN</ACompleter>, dont le siège social est situé{" "}
        <ACompleter>adresse complète</ACompleter>.
      </p>
      <ul>
        <li>
          Numéro de TVA intracommunautaire : <ACompleter>n° TVA</ACompleter>
        </li>
        <li>
          Directeur de la publication : <ACompleter>nom du dirigeant</ACompleter>
        </li>
        <li>
          Contact : <a href="mailto:stages@parkours.fr">stages@parkours.fr</a>
        </li>
        <li>
          Téléphone : <ACompleter>numéro</ACompleter>
        </li>
      </ul>

      <h2>Hébergement</h2>
      <p>
        Le site est hébergé par <strong>Vercel Inc.</strong>, 440 N Barranca
        Ave #4133, Covina, CA 91723, États-Unis —{" "}
        <a href="https://vercel.com">vercel.com</a>.
      </p>
      <p>
        Les données applicatives (comptes, diagnostics, réponses et résultats)
        sont conservées chez <strong>Supabase</strong>, sur une infrastructure
        située dans l&apos;Union européenne — région{" "}
        <strong>eu-central-1 (Francfort, Allemagne)</strong>.
      </p>
      <p>
        Les emails transactionnels sont acheminés par <strong>Resend</strong>{" "}
        (Plus Five Five, Inc., San Francisco, États-Unis).
      </p>

      <h2>Propriété intellectuelle</h2>
      <p>
        Les sujets de diagnostic, leurs corrigés, les grilles de compétences et
        les textes du site sont la propriété de Parkours. Leur reproduction ou
        leur diffusion, totale ou partielle, sans autorisation écrite
        préalable, est interdite. Les familles et les professeurs disposant
        d&apos;un accès peuvent librement imprimer et conserver les bilans
        relatifs à leur propre enfant ou à leurs élèves.
      </p>

      <h2>Signaler une erreur</h2>
      <p>
        Une question mal formulée, une réponse attendue discutable, une
        correction inexacte : écrivez à{" "}
        <a href="mailto:stages@parkours.fr">stages@parkours.fr</a>. Un
        diagnostic n&apos;a d&apos;intérêt que s&apos;il est juste, et les
        signalements sont traités au cas par cas.
      </p>

      <h2>Accessibilité</h2>
      <p>
        Le site vise la conformité au niveau AA des règles WCAG 2.1. Les
        niveaux de maîtrise ne sont jamais indiqués par la seule couleur, et
        toute l&apos;interface est utilisable au clavier. Si une difficulté
        d&apos;accès vous empêche de passer un diagnostic, signalez-la à
        l&apos;adresse ci-dessus : une alternative sera trouvée.
      </p>
    </PageLegale>
  );
}
