"use server";

import { redirect } from "next/navigation";

import { supprimerEleve, supprimerPassation } from "@/lib/administration.ts";

/**
 * Suppressions demandées par une famille (§13).
 *
 * Réservées à l'administrateur — le contrôle est dans `administration.ts`, au
 * plus près de l'écriture. Après coup on ne revient pas sur la fiche : elle
 * n'existe plus.
 */

export async function supprimerCettePassation(passationId: string) {
  const resultat = await supprimerPassation(passationId);
  if (!resultat.ok) throw new Error(resultat.erreur);
  redirect("/professeur?supprime=passation");
}

export async function supprimerCetEleve(eleveId: string) {
  const resultat = await supprimerEleve(eleveId);
  if (!resultat.ok) throw new Error(resultat.erreur);
  redirect("/professeur?supprime=eleve");
}
