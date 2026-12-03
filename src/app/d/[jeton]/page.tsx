import type { Metadata } from "next";

import { BoutonReprise, FormulaireLien } from "@/components/formulaire-lien";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { resoudreJeton } from "@/lib/invitations.ts";
import { chargerContenuJouable } from "@/lib/passation.ts";
import { matiere as trouverMatiere, niveau as trouverNiveau } from "@/lib/referentiel.ts";

/**
 * Le lien de diagnostic envoyé par l'équipe Parkours (§8.4, §8.5).
 *
 * Une seule adresse pour tout le parcours : commencer, reprendre, puis
 * consulter le bilan. La famille n'a qu'un lien à conserver, et il ne demande
 * aucun compte.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Votre diagnostic — Parkours",
  robots: { index: false, follow: false },
};

export default async function PageLien({
  params,
}: {
  params: Promise<{ jeton: string }>;
}) {
  const { jeton } = await params;
  const lien = await resoudreJeton(jeton);

  const cadre = (contenu: React.ReactNode) => (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-[22px]">
      <Entete />
      <main className="flex-1 py-8">{contenu}</main>
      <PiedDePage />
    </div>
  );

  // Un lien inconnu ou périmé n'affiche jamais une erreur technique (§8.6).
  if (lien.etat === "inconnu") {
    return cadre(
      <>
        <h1 className="mb-4 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          Ce lien ne correspond à aucun diagnostic
        </h1>
        <p className="mb-4 max-w-[62ch]">
          Il a peut-être été recopié en partie, ou coupé par votre messagerie.
          Essayez de l&apos;ouvrir directement depuis l&apos;email reçu.
        </p>
        <p className="text-sm text-texte">
          Si le problème persiste, écrivez à{" "}
          <a href="mailto:stages@parkours.fr" className="underline">
            stages@parkours.fr
          </a>{" "}
          : nous vous en renverrons un.
        </p>
      </>,
    );
  }

  const { invitation } = lien;
  const m = trouverMatiere(invitation.matiere);
  const n = trouverNiveau(invitation.niveau);

  if (lien.etat === "expire") {
    return cadre(
      <>
        <h1 className="mb-4 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          Ce lien n&apos;est plus valable
        </h1>
        <p className="mb-4 max-w-[62ch]">
          Le diagnostic de {m?.libelle.toLowerCase() ?? invitation.matiere}{" "}n&apos;a
          pas été commencé dans le délai prévu. Le lien a expiré, mais tout
          n&apos;est pas perdu.
        </p>
        <p className="text-sm text-texte">
          Écrivez à{" "}
          <a href="mailto:stages@parkours.fr" className="underline">
            stages@parkours.fr
          </a>{" "}
          et nous vous en enverrons un nouveau.
        </p>
      </>,
    );
  }

  // Une passation existe déjà : reprise ou bilan, selon son état.
  if (invitation.passation) {
    const soumise = invitation.passation.statut === "soumise";
    return cadre(
      <>
        <p className="mb-2 text-sm font-extrabold tracking-wide text-primaire uppercase">
          {n?.libelleLong}
        </p>
        <h1 className="mb-4 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          Diagnostic de {m?.libelle.toLowerCase()}
        </h1>
        <p className="mb-6 max-w-[62ch]">
          {soumise
            ? "Ce diagnostic est terminé. Le bilan est prêt : la maîtrise notion par notion, les chapitres à revoir en priorité, et la correction de chaque question."
            : "Ce diagnostic a été commencé et n'est pas encore terminé. Les réponses déjà saisies ont été conservées."}
        </p>
        <BoutonReprise
          jeton={jeton}
          soumise={soumise}
          elevePrenom={invitation.elevePrenom ?? "votre enfant"}
        />
      </>,
    );
  }

  const diagnostic = await chargerContenuJouable(
    invitation.matiere,
    invitation.niveau,
  );

  if (!diagnostic) {
    return cadre(
      <>
        <h1 className="mb-4 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          Ce diagnostic n&apos;est pas encore ouvert
        </h1>
        <p className="text-sm text-texte">
          Écrivez à{" "}
          <a href="mailto:stages@parkours.fr" className="underline">
            stages@parkours.fr
          </a>
          {", nous vous préviendrons dès qu'il le sera."}
        </p>
      </>,
    );
  }

  return cadre(
    <>
      <p className="mb-2 text-sm font-extrabold tracking-wide text-primaire uppercase">
        {n?.libelleLong}
      </p>
      <h1 className="mb-5 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
        Diagnostic de {m?.libelle.toLowerCase()}
      </h1>

      <div className="rounded-carte mb-6 border-2 border-ligne bg-white/80 p-5">
        <p className="mb-4 text-sm">{diagnostic.consigneGenerale}</p>
        {diagnostic.materiel && (
          <p className="text-sm">
            <strong className="text-encre">Matériel : </strong>
            {diagnostic.materiel}
          </p>
        )}
      </div>

      <dl className="mb-6 grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs font-bold tracking-wide text-texte uppercase">
            Durée indicative
          </dt>
          <dd className="text-lg font-extrabold text-encre">
            {diagnostic.dureeIndicativeMin} minutes
          </dd>
        </div>
        <div>
          <dt className="text-xs font-bold tracking-wide text-texte uppercase">
            Parties
          </dt>
          <dd className="text-lg font-extrabold text-encre">
            {diagnostic.parties.length}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-bold tracking-wide text-texte uppercase">
            Questions
          </dt>
          <dd className="text-lg font-extrabold text-encre">
            {diagnostic.parties.reduce((s, p) => s + p.questions.length, 0)}
          </dd>
        </div>
      </dl>

      <p className="mb-6 text-sm text-texte">
        Le temps indiqué est là pour se repérer : rien ne se bloque, et tu peux
        t&apos;interrompre et reprendre plus tard. Aucun compte n&apos;est
        nécessaire — ce même lien donnera accès au bilan.
      </p>

      <FormulaireLien
        jeton={jeton}
        elevePrenom={invitation.elevePrenom}
        eleveNom={invitation.eleveNom}
      />
    </>,
  );
}
