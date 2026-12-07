"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { accesAdministrationAutorise } from "@/lib/acces.ts";
import {
  inviterPersonnel,
  relancerInvitation,
  revoquerInvitation,
  validerPersonnel,
  type DestinatairePersonnel,
  type RejetPersonnel,
  type ResultatAction,
  type ResultatInvitation,
  type ValidePersonnel,
} from "@/lib/invitations-personnel.ts";

/**
 * Invitations du personnel (§10, §11.4).
 *
 * Même découpage que l'import des familles : **on montre avant d'écrire**. La
 * simulation n'écrit rien, la confirmation revalide tout. Un accès professeur
 * ouvre la lecture des réponses de tous les enfants — c'est la dernière chose
 * qu'on veut accorder sur un glisser-déposer malheureux.
 */

/**
 * Les lignes telles que le navigateur les a extraites du classeur, bornées.
 *
 * Cinquante invitations par dépôt, et non cinq cents comme pour les familles :
 * ce ne sont pas des liens de diagnostic mais des accès en lecture à des
 * données d'enfants, et une liste plus longue que cela mérite d'être relue.
 */
const LigneImportee = z.object({
  email: z.string().trim().max(200),
  prenom: z.string().trim().max(80).nullable().optional(),
  nom: z.string().trim().max(80).nullable().optional(),
  etablissement: z.string().trim().max(160).nullable().optional(),
});

const LignesImportees = z.array(LigneImportee).min(1).max(50);

export type RapportPersonnel =
  | { ok: true; valides: ValidePersonnel[]; rejetees: RejetPersonnel[] }
  | { ok: false; erreur: string };

export type EtatEnvoiPersonnel =
  | { resultats: ResultatInvitation[] }
  | { erreur: string }
  | null;

export async function simulerInvitations(
  lignes: unknown,
): Promise<RapportPersonnel> {
  if (!(await accesAdministrationAutorise())) {
    return { ok: false, erreur: "Accès refusé." };
  }

  const analyse = LignesImportees.safeParse(lignes);
  if (!analyse.success) {
    return {
      ok: false,
      erreur:
        "Fichier illisible, ou plus de 50 professeurs. Découpez-le en plusieurs dépôts.",
    };
  }

  const { valides, rejetees } = await validerPersonnel(
    analyse.data as DestinatairePersonnel[],
  );
  return { ok: true, valides, rejetees };
}

export async function confirmerInvitations(
  lignes: unknown,
): Promise<EtatEnvoiPersonnel> {
  if (!(await accesAdministrationAutorise())) {
    return { erreur: "Accès refusé." };
  }

  const analyse = LignesImportees.safeParse(lignes);
  if (!analyse.success) return { erreur: "Fichier illisible." };

  const resultats = await inviterPersonnel(
    analyse.data as DestinatairePersonnel[],
  );

  revalidatePath("/admin/professeurs");
  return { resultats };
}

export type EtatActionPersonnel = ResultatAction | null;

/**
 * Relance et révocation passent par un formulaire à état, et non par une
 * action liée : leurs refus — invitation déjà acceptée, déjà révoquée — doivent
 * s'afficher. Un bouton qui ne fait rien sans rien dire se lit comme une panne.
 */
export async function relancer(
  _etat: EtatActionPersonnel,
  donnees: FormData,
): Promise<EtatActionPersonnel> {
  const resultat = await relancerInvitation(String(donnees.get("id") ?? ""));
  revalidatePath("/admin/professeurs");
  return resultat;
}

export async function revoquer(
  _etat: EtatActionPersonnel,
  donnees: FormData,
): Promise<EtatActionPersonnel> {
  const resultat = await revoquerInvitation(String(donnees.get("id") ?? ""));
  revalidatePath("/admin/professeurs");
  return resultat;
}

/** Invitation d'une seule adresse, saisie à la main. */
export async function inviterUneAdresse(
  _etat: EtatEnvoiPersonnel,
  donnees: FormData,
): Promise<EtatEnvoiPersonnel> {
  if (!(await accesAdministrationAutorise())) return { erreur: "Accès refusé." };

  const email = String(donnees.get("email") ?? "").trim();
  if (!email) return { erreur: "Renseignez une adresse email." };

  const resultats = await inviterPersonnel([
    {
      email,
      prenom: String(donnees.get("prenom") ?? "").trim() || null,
      nom: String(donnees.get("nom") ?? "").trim() || null,
      etablissement: String(donnees.get("etablissement") ?? "").trim() || null,
    },
  ]);

  revalidatePath("/admin/professeurs");
  return { resultats };
}
