import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { seDeconnecter } from "@/app/connexion/actions";
import { FicheEleve } from "@/components/fiche-eleve";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { SuppressionDossier } from "@/components/suppression-dossier";
import { estAdmin, estPersonnel } from "@/lib/acces.ts";
import { chargerBilanComplet } from "@/lib/correction.ts";
import { autresPassationsDeLEleve, consultations } from "@/lib/personnel.ts";

/**
 * La fiche d'un élève, pour le professeur (§10).
 *
 * L'autorisation est vérifiée deux fois, et ce n'est pas une redondance
 * inutile : ici pour que la page n'existe pas sans rôle, et dans
 * `chargerBilanComplet`, qui est la porte commune au bilan de la famille, à
 * son PDF et à cette fiche — c'est là que la consultation est journalisée.
 * Si un jour cette page oublie son contrôle, le bilan ne sortira pas quand
 * même.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fiche élève — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

export default async function PageFicheEleve({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await estPersonnel())) notFound();

  const { id } = await params;

  // Sans jeton de navigateur : c'est le rôle du personnel qui ouvre, et c'est
  // ce chemin-là que `chargerBilanComplet` journalise.
  const bilan = await chargerBilanComplet(id, undefined);
  if (!bilan) notFound();

  const admin = await estAdmin();
  const [autres, trace] = await Promise.all([
    autresPassationsDeLEleve(
      id,
      bilan.elevePrenom,
      bilan.eleveNom,
      bilan.eleveId,
    ),
    consultations(id),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-[940px] flex-1 flex-col px-[22px]">
      <Entete
        droite={
          <div className="flex items-center gap-3">
            <Link
              href="/professeur"
              className="text-sm font-bold text-primaire no-underline hover:underline"
            >
              ← Recherche
            </Link>
            <form action={seDeconnecter}>
              <button
                type="submit"
                className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-fond-doux"
              >
                Se déconnecter
              </button>
            </form>
          </div>
        }
      />

      <main className="flex-1 py-6">
        <FicheEleve bilan={bilan} autres={autres} consultations={trace} />

        {admin && (
          <div className="mt-10 mb-6">
            <SuppressionDossier
              passationId={bilan.passationId}
              eleveId={bilan.eleveId}
              elevePrenom={bilan.elevePrenom}
              eleveNom={bilan.eleveNom}
            />
          </div>
        )}
      </main>

      <PiedDePage />
    </div>
  );
}
