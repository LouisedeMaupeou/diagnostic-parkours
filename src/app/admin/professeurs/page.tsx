import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { EnteteAdmin } from "@/components/entete-admin";
import { ImportProfesseurs } from "@/components/import-professeurs";
import { SuiviProfesseurs } from "@/components/suivi-professeurs";
import { accesAdministrationAutorise } from "@/lib/acces.ts";
import {
  JOURS_VALIDITE_PERSONNEL,
  suiviPersonnel,
} from "@/lib/invitations-personnel.ts";

/**
 * Invitations des professeurs (§10, §11.4).
 *
 * L'autre chemin — créer le compte et dicter un mot de passe provisoire —
 * reste en place dans l'écran des comptes : il sert pour un professeur seul,
 * ou quand l'email n'arrive pas. Celui-ci sert pour une liste.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Professeurs — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

export default async function PageProfesseurs() {
  if (!(await accesAdministrationAutorise())) notFound();

  const lignes = await suiviPersonnel();

  return (
    <div className="mx-auto flex w-full max-w-[940px] flex-1 flex-col px-[22px]">
      <EnteteAdmin actif="/admin/professeurs" />

      <main className="flex-1 py-6">
        <h1 className="mb-2 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          Inviter des professeurs
        </h1>
        <p className="mb-8 max-w-[64ch] text-sm text-texte">
          Chaque professeur reçoit un lien valable{" "}
          {JOURS_VALIDITE_PERSONNEL} jours, crée son compte et choisit son mot
          de passe — aucun mot de passe ne circule par email. Un accès
          professeur ouvre la lecture des diagnostics de{" "}
          <b className="text-encre">tous les élèves</b> de la plateforme, sans
          droit de modification, et chaque consultation est enregistrée (§10).
        </p>

        <ImportProfesseurs />

        <h2 className="mt-10 mb-3 text-lg font-extrabold text-encre">
          Invitations envoyées
        </h2>
        <SuiviProfesseurs lignes={lignes} />
      </main>
    </div>
  );
}
