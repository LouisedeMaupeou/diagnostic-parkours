"use server";

import { redirect } from "next/navigation";

import { estPersonnel } from "@/lib/acces.ts";
import { changerMotDePasse } from "@/lib/mot-de-passe.ts";
import { createClient } from "@/lib/supabase/server.ts";

export type EtatNouveau = { erreur: string } | null;

/**
 * Pose le nouveau mot de passe, puis emmène l'utilisateur chez lui (§9.5).
 *
 * La confirmation est comparée ici plutôt que dans le navigateur seul : une
 * faute de frappe sur un mot de passe qu'on ne voit pas enferme dehors, et le
 * contrôle côté client peut être contourné comme tout contrôle côté client.
 */
export async function poserMotDePasse(
  _etat: EtatNouveau,
  donnees: FormData,
): Promise<EtatNouveau> {
  const motDePasse = String(donnees.get("motDePasse") ?? "");
  const confirmation = String(donnees.get("confirmation") ?? "");

  if (motDePasse !== confirmation) {
    return { erreur: "Les deux mots de passe ne sont pas identiques." };
  }

  const resultat = await changerMotDePasse(motDePasse);
  if (!resultat.ok) return { erreur: resultat.erreur };

  const db = await createClient();
  redirect(
    (await estPersonnel(db))
      ? "/professeur?motdepasse=change"
      : "/mes-diagnostics?motdepasse=change",
  );
}
