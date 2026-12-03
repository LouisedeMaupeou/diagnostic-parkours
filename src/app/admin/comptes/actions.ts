"use server";

import { revalidatePath } from "next/cache";

import {
  basculerCompte,
  creerCompteProfesseur,
  regenererMotDePasse,
  type ResultatCompte,
} from "@/lib/administration.ts";

export type EtatCompte = ResultatCompte | null;

/**
 * Les actions sur les comptes du personnel (§11.4).
 *
 * Aucune ne vérifie le rôle ici : chaque fonction d'`administration.ts` le
 * fait elle-même, parce qu'elles écrivent avec la clé de service. Le contrôle
 * est au plus près de l'écriture, pas au plus près du bouton.
 */

export async function creerProfesseur(
  _etat: EtatCompte,
  donnees: FormData,
): Promise<EtatCompte> {
  const resultat = await creerCompteProfesseur(
    String(donnees.get("email") ?? ""),
  );
  revalidatePath("/admin/comptes");
  return resultat;
}

/**
 * Désactiver ou réactiver, par un formulaire plutôt que par une action liée :
 * le refus doit s'afficher. Un bouton qui ne fait rien sans rien dire — c'est
 * ce qui arrivait à l'administrateur essayant de fermer son propre compte —
 * se lit comme une panne.
 */
export async function activerCompte(
  _etat: EtatCompte,
  donnees: FormData,
): Promise<EtatCompte> {
  const resultat = await basculerCompte(
    String(donnees.get("userId") ?? ""),
    donnees.get("actif") === "1",
  );
  revalidatePath("/admin/comptes");
  return resultat;
}

export async function nouveauMotDePasse(
  _etat: EtatCompte,
  donnees: FormData,
): Promise<EtatCompte> {
  const resultat = await regenererMotDePasse(
    String(donnees.get("userId") ?? ""),
  );
  revalidatePath("/admin/comptes");
  return resultat;
}
