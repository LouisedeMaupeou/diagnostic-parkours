import Link from "next/link";
import type { Metadata } from "next";

import { FormulaireNouveauMotDePasse } from "@/components/formulaire-nouveau-mot-de-passe";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { utilisateurCourant } from "@/lib/comptes.ts";

/**
 * Choisir un nouveau mot de passe (§9.5, §11.4).
 *
 * On y arrive de deux façons, et c'est volontaire :
 *
 *  - par le lien reçu après un oubli — `/auth/reinitialiser` a vérifié le
 *    jeton, ce qui a ouvert la session ;
 *  - en étant simplement connecté, pour changer un mot de passe qu'on
 *    connaît. Un compte professeur créé avec un mot de passe provisoire
 *    n'avait jusqu'ici aucun moyen d'en sortir.
 *
 * Sans session, la page ne montre pas de formulaire : elle explique et renvoie
 * vers la demande de lien. Afficher des champs qui échoueront à l'envoi serait
 * une perte de temps déguisée en service.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nouveau mot de passe — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

export default async function PageNouveauMotDePasse() {
  const utilisateur = await utilisateurCourant();

  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="flex-1 py-8">
        <h1 className="mb-3 text-[clamp(1.7rem,4vw,2.3rem)] font-black">
          Nouveau mot de passe
        </h1>

        {utilisateur ? (
          <>
            <p className="mb-6 text-sm text-texte">
              Choisissez un mot de passe pour{" "}
              <strong className="text-encre">{utilisateur.email}</strong>. Il
              remplacera le précédent dès l&apos;enregistrement.
            </p>
            <FormulaireNouveauMotDePasse />
          </>
        ) : (
          <>
            <p className="rounded-carte mb-6 border-2 border-soleil bg-soleil/10 p-4 text-sm font-bold text-encre">
              Ce lien n&apos;est plus valable, ou vous n&apos;êtes pas connecté.
            </p>
            <p className="mb-6 text-sm text-texte">
              Un lien de réinitialisation ne sert qu&apos;une fois et expire au
              bout de 24 heures. Demandez-en un nouveau, il arrivera en
              quelques instants.
            </p>
            <Link
              href="/mot-de-passe-oublie"
              className="inline-flex cursor-pointer items-center rounded-full bg-primaire px-7 py-3.5 text-base font-extrabold text-white no-underline transition hover:bg-primaire-fonce"
            >
              Demander un nouveau lien
            </Link>
          </>
        )}
      </main>

      <PiedDePage />
    </div>
  );
}
