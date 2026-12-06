import type { Metadata } from "next";
import { PageLegale } from "@/components/page-legale";

export const metadata: Metadata = {
  title: "Conditions générales d'utilisation — Diagnostic Parkours",
};

export default function PageCGU() {
  return (
    <PageLegale
      titre="Conditions générales d'utilisation"
      maj="6 décembre 2026"
    >
      <h2>1. Objet</h2>
      <p>
        Les présentes conditions régissent l&apos;utilisation du service{" "}
        <strong>diagnostic.parkours.fr</strong>, qui permet de faire passer à un
        élève un test de positionnement en mathématiques ou en français, et
        d&apos;en consulter les résultats et la correction.
      </p>

      <h2>2. Un service gratuit, destiné aux parents</h2>
      <p>
        Le service est gratuit. Il s&apos;adresse aux <strong>parents</strong>{" "}
        et aux représentants légaux : ce sont eux qui ouvrent un diagnostic pour
        leur enfant, ou qui reçoivent de l&apos;équipe Parkours un lien à lui
        transmettre. Un élève mineur ne crée pas de compte et n&apos;a pas à en
        créer.
      </p>
      <p>
        En créant un compte ou en ouvrant un lien de diagnostic, vous déclarez
        être le parent ou le représentant légal de l&apos;enfant concerné, et
        accepter que ses réponses et ses résultats soient traités dans les
        conditions décrites par notre{" "}
        <a href="/confidentialite">politique de confidentialité</a>.
      </p>

      <h2>3. Ce que le diagnostic est, et ce qu&apos;il n&apos;est pas</h2>
      <p>
        Le diagnostic est un <strong>outil de positionnement</strong>{" "}: il
        repère les notions acquises et celles qui demandent à être retravaillées,
        à un moment donné, sur un échantillon de questions. Il ne constitue ni
        une évaluation scolaire officielle, ni un diagnostic médical ou
        psychologique, ni un bilan orthophonique, ni un avis sur les capacités
        de l&apos;enfant.
      </p>
      <p>
        Les résultats dépendent des conditions de passation. Un enfant aidé,
        fatigué ou interrompu obtiendra un bilan moins fidèle ; la consigne
        demande donc qu&apos;il réponde seul, sans aide et sans document.
      </p>

      <h2>4. Comportement attendu</h2>
      <ul>
        <li>
          ne pas reproduire, diffuser ni publier les sujets, les corrigés ou les
          grilles de compétences ;
        </li>
        <li>
          ne pas tenter d&apos;accéder aux réponses attendues avant la
          soumission, ni de contourner les contrôles du service ;
        </li>
        <li>
          ne pas créer de compte au nom d&apos;un tiers, ni renseigner les
          données d&apos;un enfant dont vous n&apos;êtes pas le représentant
          légal ;
        </li>
        <li>
          ne pas transmettre un lien de diagnostic reçu à une autre famille : il
          est personnel et donne accès à un bilan nominatif.
        </li>
      </ul>

      <h2>5. Liens de diagnostic</h2>
      <p>
        Un lien envoyé par l&apos;équipe Parkours est <strong>personnel</strong>.
        Il permet une seule passation, puis l&apos;accès au bilan. Sa validité
        est de 60 jours pour commencer le diagnostic et de 12 mois pour
        consulter les résultats. Passé ce délai, écrivez à{" "}
        <a href="mailto:stages@parkours.fr">stages@parkours.fr</a>.
      </p>

      <h2>6. Disponibilité et évolutions</h2>
      <p>
        Le service est fourni en l&apos;état. Parkours peut le faire évoluer,
        corriger un sujet, ajouter ou retirer un niveau, ou interrompre
        momentanément l&apos;accès pour maintenance. Les bilans déjà produits ne
        sont pas réécrits par une correction ultérieure du corrigé : ce qui vous
        a été communiqué reste consultable tel quel.
      </p>

      <h2>7. Suppression</h2>
      <p>
        Vous pouvez à tout moment demander la suppression de votre compte et des
        données de vos enfants en écrivant à{" "}
        <a href="mailto:stages@parkours.fr">stages@parkours.fr</a>. La
        suppression est définitive et emporte celle des passations et des
        bilans.
      </p>

      <h2>8. Responsabilité</h2>
      <p>
        Parkours ne saurait être tenu responsable des décisions
        d&apos;orientation ou de scolarité prises sur la seule base d&apos;un
        diagnostic, ni d&apos;une indisponibilité temporaire du service, ni de
        l&apos;usage fait d&apos;un lien transmis par la famille à un tiers.
      </p>

      <h2>9. Droit applicable</h2>
      <p>
        Les présentes conditions sont soumises au droit français. En cas de
        litige, et à défaut de résolution amiable, vous pouvez saisir à votre
        choix l&apos;une des juridictions territorialement compétentes au sens
        du code de procédure civile, ou la juridiction du lieu où vous demeuriez
        lors de la conclusion du contrat ou de la survenance du fait
        dommageable.
      </p>
      <p>
        Nous n&apos;imposons volontairement aucun tribunal : une clause
        désignant par avance le ressort du siège de Parkours serait réputée
        non écrite à l&apos;égard d&apos;un particulier.
      </p>
    </PageLegale>
  );
}
