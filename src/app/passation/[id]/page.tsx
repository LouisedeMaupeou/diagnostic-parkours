import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";

import { Passation } from "@/components/passation";
import { chargerPassation, nomCookie } from "@/lib/passation.ts";

/**
 * Écran de passation (§6.2).
 *
 * Aucune mise en cache : le contenu dépend du cookie de l'élève, et deux
 * passations ne doivent jamais se mélanger.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Diagnostic en cours — Parkours",
  robots: { index: false, follow: false },
};

export default async function PagePassation({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const magasin = await cookies();
  const etat = await chargerPassation(id, magasin.get(nomCookie(id))?.value);

  // Identifiant inconnu, cookie absent ou jeton faux : même réponse. Un
  // message plus précis n'aiderait que celui qui essaie des identifiants.
  if (!etat) notFound();

  if (etat.statut === "soumise") redirect(`/passation/${id}/resultat`);

  return (
    <Passation
      passationId={etat.id}
      elevePrenom={etat.elevePrenom}
      diagnostic={etat.diagnostic}
      reponsesInitiales={etat.reponses}
    />
  );
}
