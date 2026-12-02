"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { creerPassation, nomCookie } from "@/lib/passation.ts";
import { estPrevu } from "@/lib/referentiel.ts";
import { chargerContenuJouable } from "@/lib/passation.ts";

/** Trente jours : la durée pendant laquelle un diagnostic interrompu peut être
 *  repris depuis le même navigateur (§6.3). */
const DUREE_COOKIE = 30 * 24 * 60 * 60;

export type EtatFormulaire = { erreur: string } | null;

/**
 * Démarre une passation (§6.1).
 *
 * Le droit d'y revenir tient à un jeton aléatoire déposé dans un cookie
 * `httpOnly` : l'élève n'est pas authentifié, et l'identifiant de la passation
 * seul ne doit pas suffire à ouvrir le bilan de quelqu'un d'autre (§8.2).
 */
export async function commencer(
  _etat: EtatFormulaire,
  donnees: FormData,
): Promise<EtatFormulaire> {
  const matiere = String(donnees.get("matiere") ?? "");
  const niveau = String(donnees.get("niveau") ?? "");
  const prenom = String(donnees.get("prenom") ?? "").trim();
  const nom = String(donnees.get("nom") ?? "").trim();

  if (!estPrevu(matiere, niveau)) {
    return { erreur: "Ce diagnostic n'est pas disponible." };
  }
  if (prenom.length < 2 || nom.length < 2) {
    return { erreur: "Merci d'indiquer ton prénom et ton nom." };
  }
  if (prenom.length > 60 || nom.length > 60) {
    return { erreur: "Prénom ou nom trop long." };
  }

  const diagnostic = await chargerContenuJouable(matiere, niveau);
  if (!diagnostic) {
    return {
      erreur:
        "Ce diagnostic n'est pas encore ouvert. Reviens bientôt, ou écris à stages@parkours.fr.",
    };
  }

  const { id, jeton } = await creerPassation(diagnostic.id, {
    elevePrenom: prenom,
    eleveNom: nom,
  });

  const magasin = await cookies();
  magasin.set(nomCookie(id), jeton, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: DUREE_COOKIE,
    path: "/",
  });

  // `redirect` lève une exception interceptée par Next : rien ne doit venir
  // après, et elle ne doit pas être enveloppée dans un try/catch.
  redirect(`/passation/${id}`);
}
