import Link from "next/link";
import type { Metadata } from "next";

import {
  FormulaireActivation,
  FormulaireInscriptionProfesseur,
} from "@/components/formulaire-inscription-professeur";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { utilisateurCourant } from "@/lib/comptes.ts";
import { resoudreJetonPersonnel } from "@/lib/invitations-personnel.ts";

/**
 * Création du compte d'un professeur invité (§10, §11.4).
 *
 * Page publique, et c'est le jeton qui tient la porte : elle ne montre rien
 * d'autre que l'adresse à laquelle l'invitation a été envoyée, et cette
 * adresse est déjà connue de celui qui a reçu l'email.
 *
 * Un jeton inconnu ne donne aucun détail. Un jeton révoqué non plus — dire
 * « cette invitation a été retirée » apprendrait à qui a intercepté un lien
 * qu'il tenait quelque chose de réel.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Créer mon compte professeur — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

const Cadre = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col px-[22px]">
    <Entete />
    <main className="flex-1 py-8">{children}</main>
    <PiedDePage />
  </div>
);

export default async function PageInscriptionProfesseur({
  searchParams,
}: {
  searchParams: Promise<{ jeton?: string }>;
}) {
  const { jeton } = await searchParams;

  if (!jeton) {
    return (
      <Cadre>
        <h1 className="mb-3 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          Ce lien est incomplet
        </h1>
        <p className="text-sm text-texte">
          Recopiez-le en entier depuis l&apos;email reçu, ou écrivez à
          stages@parkours.fr.
        </p>
      </Cadre>
    );
  }

  const resolu = await resoudreJetonPersonnel(jeton);

  if (resolu.etat === "inconnu" || resolu.etat === "revoquee") {
    return (
      <Cadre>
        <h1 className="mb-3 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          Ce lien n&apos;est pas valable
        </h1>
        <p className="mb-4 text-sm text-texte">
          Il a peut-être été recopié en partie, ou remplacé par un lien plus
          récent. Écrivez à stages@parkours.fr pour en recevoir un nouveau.
        </p>
        <p className="text-sm">
          <Link href="/connexion" className="underline">
            Vous avez déjà un compte ? Connectez-vous.
          </Link>
        </p>
      </Cadre>
    );
  }

  if (resolu.etat === "expiree") {
    return (
      <Cadre>
        <h1 className="mb-3 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          Ce lien a expiré
        </h1>
        <p className="text-sm text-texte">
          Les invitations sont volontairement de courte durée. Écrivez à
          stages@parkours.fr : un nouveau lien part aussitôt, à la même adresse.
        </p>
      </Cadre>
    );
  }

  if (resolu.etat === "acceptee") {
    return (
      <Cadre>
        <h1 className="mb-3 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          Ce compte existe déjà
        </h1>
        <p className="mb-4 text-sm text-texte">
          Ce lien a déjà servi à créer le compte{" "}
          <b className="text-encre">{resolu.invitation.email}</b>.
        </p>
        <p className="text-sm">
          <Link href="/connexion" className="underline">
            Se connecter
          </Link>
          {" · "}
          <Link href="/mot-de-passe-oublie" className="underline">
            Mot de passe oublié
          </Link>
        </p>
      </Cadre>
    );
  }

  if (resolu.etat === "a_promouvoir") {
    const moi = await utilisateurCourant();
    const bonCompte =
      (moi?.email ?? "").toLowerCase() === resolu.invitation.email;

    return (
      <Cadre>
        <h1 className="mb-3 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          Activer votre accès enseignant
        </h1>
        <FormulaireActivation
          jeton={jeton}
          email={resolu.invitation.email}
          connecte={bonCompte}
        />
      </Cadre>
    );
  }

  return (
    <Cadre>
      <h1 className="mb-3 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
        Créer mon compte enseignant
      </h1>
      <p className="mb-6 text-sm text-texte">
        Vous pourrez consulter les diagnostics passés par vos élèves : score,
        résultats par compétence et objectifs de travail. Les dossiers sont en{" "}
        <b className="text-encre">lecture seule</b>, et chaque consultation est
        enregistrée à votre nom.
      </p>

      <FormulaireInscriptionProfesseur
        jeton={jeton}
        email={resolu.invitation.email}
        prenom={resolu.invitation.prenom}
        nom={resolu.invitation.nom}
      />

      <p className="mt-6 text-xs text-texte">
        En créant ce compte, vous acceptez les{" "}
        <Link href="/cgu" className="underline">
          conditions d&apos;utilisation
        </Link>{" "}
        et la{" "}
        <Link href="/confidentialite" className="underline">
          politique de confidentialité
        </Link>
        .
      </p>
    </Cadre>
  );
}
