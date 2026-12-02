"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ChampsCompte, creerCompteFamille } from "@/lib/comptes.ts";
import { nomCookie, resumePassation } from "@/lib/passation.ts";

export type EtatCompte = { erreur: string } | null;

/**
 * Crée le compte parent à la fin d'un diagnostic passé librement (§9.3).
 *
 * L'identifiant de la passation vient du formulaire, mais il ne suffit pas :
 * le jeton du navigateur est revérifié. Sans cela, n'importe qui connaissant
 * un identifiant pourrait s'attribuer le bilan d'un autre enfant.
 */
export async function creerCompte(
  _etat: EtatCompte,
  donnees: FormData,
): Promise<EtatCompte> {
  const passationId = String(donnees.get("passationId") ?? "");

  const magasin = await cookies();
  const resume = await resumePassation(
    passationId,
    magasin.get(nomCookie(passationId))?.value,
  );
  if (!resume) return { erreur: "Cette passation n'est pas accessible." };
  if (resume.compteId) redirect(`/passation/${passationId}/resultat`);

  const analyse = ChampsCompte.safeParse({
    email: donnees.get("email"),
    motDePasse: donnees.get("motDePasse"),
    parentPrenom: donnees.get("parentPrenom"),
    parentNom: donnees.get("parentNom"),
    elevePrenom: donnees.get("elevePrenom"),
    eleveNom: donnees.get("eleveNom"),
    classe: donnees.get("classe"),
    etablissement: donnees.get("etablissement") ?? "",
  });

  if (!analyse.success) {
    return { erreur: analyse.error.issues[0]?.message ?? "Formulaire incomplet." };
  }

  const resultat = await creerCompteFamille(analyse.data, passationId);
  if (!resultat.ok) return { erreur: resultat.erreur };

  redirect(`/passation/${passationId}/resultat`);
}
