import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";

import { FormulaireCompte } from "@/components/formulaire-compte";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { nomCookie, resumePassation } from "@/lib/passation.ts";
import { niveau as trouverNiveau } from "@/lib/referentiel.ts";

/**
 * Création du compte parent, juste après la soumission (§9.3).
 *
 * C'est la seule porte vers le bilan d'un diagnostic passé librement. Le
 * diagnostic, lui, a bien été fait sans compte : on ne demande rien avant que
 * l'enfant ait travaillé.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Créer votre compte — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

export default async function PageCompte({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const magasin = await cookies();
  const resume = await resumePassation(id, magasin.get(nomCookie(id))?.value);

  if (!resume) notFound();
  if (resume.statut !== "soumise") redirect(`/passation/${id}`);
  if (resume.compteId) redirect(`/passation/${id}/resultat`);

  const n = trouverNiveau(resume.niveau);

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="flex-1 py-6">
        <p className="mb-2 text-sm font-extrabold tracking-wide text-primaire uppercase">
          Diagnostic terminé
        </p>
        <h1 className="mb-3 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          Bravo {resume.elevePrenom}, c&apos;est fini.
        </h1>
        <p className="mb-6 max-w-[62ch]">
          Les réponses sont enregistrées et le bilan est calculé. Pour le
          consulter — le détail par compétence, les chapitres à revoir et la
          correction de chaque question — créez votre compte parent. Il vous
          permettra aussi de retrouver ce bilan plus tard, depuis n&apos;importe
          quel appareil.
        </p>

        <FormulaireCompte
          passationId={resume.id}
          elevePrenom={resume.elevePrenom}
          eleveNom={resume.eleveNom}
          classe={n?.libelle ?? ""}
        />
      </main>

      <PiedDePage />
    </div>
  );
}
