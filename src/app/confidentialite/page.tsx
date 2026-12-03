import type { Metadata } from "next";
import { ACompleter, PageLegale } from "@/components/page-legale";

export const metadata: Metadata = {
  title: "Politique de confidentialité — Diagnostic Parkours",
};

export default function PageConfidentialite() {
  return (
    <PageLegale titre="Politique de confidentialité" maj="2 décembre 2026">
      <p>
        Ce service traite les données d&apos;<strong>enfants mineurs</strong>.
        Nous n&apos;en collectons que ce dont le bilan a besoin, et rien de
        plus : ni date de naissance, ni adresse postale, ni photo, ni donnée de
        santé.
      </p>

      <h2>Qui est responsable</h2>
      <p>
        Le responsable du traitement est{" "}
        <ACompleter>dénomination sociale de Parkours</ACompleter>,{" "}
        <ACompleter>adresse du siège</ACompleter>. Pour toute question ou pour
        exercer vos droits :{" "}
        <a href="mailto:stages@parkours.fr">stages@parkours.fr</a>.
      </p>

      <h2>Ce que nous collectons, et pourquoi</h2>
      <ul>
        <li>
          <strong>Prénom et nom de l&apos;élève, classe, établissement</strong> —
          pour identifier le bilan et permettre au professeur de le retrouver
          avant un cours ou un stage.
        </li>
        <li>
          <strong>Réponses au diagnostic, score, niveaux de maîtrise, temps
          passé</strong>{" "}— c&apos;est l&apos;objet même du service.
        </li>
        <li>
          <strong>Réponses rédigées</strong> (les « explique ta méthode ») —
          conservées telles quelles et lues par un humain, car aucune machine ne
          sait les corriger.
        </li>
        <li>
          <strong>Email, prénom et nom du parent</strong>, et le cas échéant son
          téléphone — pour envoyer le lien de diagnostic, confirmer le compte et
          transmettre le bilan.
        </li>
        <li>
          <strong>Mot de passe</strong>{" "}— jamais en clair : il est conservé sous
          forme chiffrée par notre prestataire d&apos;authentification et nous
          n&apos;y avons pas accès.
        </li>
      </ul>

      <h2>Sur quelle base légale</h2>
      <ul>
        <li>
          <strong>Exécution du service</strong> à votre demande : la passation du
          diagnostic et la restitution du bilan.
        </li>
        <li>
          <strong>Intérêt légitime</strong>{" "}de Parkours : permettre au professeur
          qui accompagnera l&apos;élève de préparer sa séance à partir du bilan.
        </li>
        <li>
          <strong>Consentement</strong>, pour la seule mesure d&apos;audience —
          que vous pouvez refuser, sans conséquence sur le diagnostic.
        </li>
      </ul>

      <h2>Qui y a accès</h2>
      <ul>
        <li>
          le <strong>parent</strong> titulaire du compte, ou le détenteur du lien
          de diagnostic, pour ses propres enfants ;
        </li>
        <li>
          les <strong>professeurs Parkours</strong>, en lecture seule, afin de
          préparer un cours ou un stage. Chaque consultation d&apos;un bilan par
          un professeur est journalisée ;
        </li>
        <li>
          l&apos;<strong>équipe administrative</strong> de Parkours
          (stages@parkours.fr), pour envoyer les liens et assurer le suivi.
        </li>
      </ul>
      <p>
        Aucune donnée n&apos;est vendue, louée, ni transmise à des fins
        publicitaires. Aucun profilage automatisé n&apos;est opéré au-delà du
        calcul du bilan lui-même.
      </p>

      <h2>Nos sous-traitants</h2>
      <ul>
        <li>
          <strong>Supabase</strong>{" "}— base de données et authentification,
          infrastructure dans l&apos;Union européenne, région{" "}
          <strong>eu-central-1 (Francfort)</strong>. Aucune donnée
          d&apos;élève ne quitte l&apos;Union européenne.
        </li>
        <li>
          <strong>Vercel</strong> — hébergement du site. Transferts hors UE
          encadrés par les clauses contractuelles types de la Commission
          européenne.
        </li>
        <li>
          <strong>Resend</strong> — acheminement des emails (lien de diagnostic,
          confirmation de compte, bilan). Mêmes garanties contractuelles.
        </li>
      </ul>

      <h2>Combien de temps nous les conservons</h2>
      <ul>
        <li>
          <strong>Passations, réponses et bilans : 3 ans</strong> après la
          dernière connexion au compte, puis suppression.
        </li>
        <li>
          <strong>Diagnostic commencé mais jamais terminé : 30 jours</strong>,
          puis suppression.
        </li>
        <li>
          <strong>Lien de diagnostic non utilisé : 60 jours</strong>{" "}après
          l&apos;envoi.
        </li>
        <li>
          <strong>Compte parent</strong>{" "}: jusqu&apos;à votre demande de
          suppression, et au plus tard 3 ans après la dernière connexion.
        </li>
      </ul>

      <h2>Vos droits</h2>
      <p>
        Vous disposez d&apos;un droit d&apos;accès, de rectification,
        d&apos;effacement, de limitation, d&apos;opposition et de portabilité,
        que vous exercez pour vous-même et pour votre enfant mineur à
        l&apos;adresse{" "}
        <a href="mailto:stages@parkours.fr">stages@parkours.fr</a>. Nous
        répondons sous un mois. Vous pouvez également introduire une réclamation
        auprès de la CNIL (<a href="https://www.cnil.fr">cnil.fr</a>).
      </p>

      <h2>Cookies</h2>
      <p>
        Le site dépose un cookie <strong>strictement nécessaire</strong> pour
        maintenir votre session lorsque vous êtes connecté, et conserve dans
        votre navigateur un repère technique permettant de reprendre un
        diagnostic interrompu. Aucun de ces deux éléments ne sert à vous suivre.
      </p>
      <p>
        <strong>Aucun outil de mesure d&apos;audience n&apos;est actif à ce
        jour.</strong>{" "}Si nous en ajoutons un, il ne se chargera
        qu&apos;après votre acceptation explicite, et vous pourrez revenir sur
        votre choix à tout moment par le lien « Gérer les cookies » en bas de
        page.
      </p>

      <h2>Sécurité</h2>
      <p>
        Les échanges sont chiffrés (HTTPS). Les réponses attendues et les
        corrigés ne sont jamais envoyés au navigateur de l&apos;élève avant la
        soumission : la correction est calculée sur nos serveurs. Les liens de
        diagnostic sont des jetons aléatoires dont seule une empreinte est
        conservée en base, afin qu&apos;une copie de la base ne donne pas accès
        aux bilans.
      </p>
    </PageLegale>
  );
}
