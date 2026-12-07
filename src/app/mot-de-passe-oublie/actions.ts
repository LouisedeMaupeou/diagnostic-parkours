"use server";

import { demanderReinitialisation } from "@/lib/mot-de-passe.ts";

export type EtatDemande = { envoye: true } | { erreur: string } | null;

/**
 * Demande d'un lien de réinitialisation (§9.5).
 *
 * La réponse est **identique** que l'adresse soit inscrite ou non : sinon, ce
 * formulaire dirait à n'importe qui quelles familles ont un compte — et donc
 * quels enfants ont passé un diagnostic.
 */
export async function demanderLien(
  _etat: EtatDemande,
  donnees: FormData,
): Promise<EtatDemande> {
  const resultat = await demanderReinitialisation(
    String(donnees.get("email") ?? ""),
  );
  return resultat.ok ? { envoye: true } : { erreur: resultat.erreur };
}
