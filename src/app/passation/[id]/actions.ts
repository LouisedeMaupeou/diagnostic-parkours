"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  chargerPassation,
  enregistrerReponse,
  nomCookie,
  resumePassation,
  soumettre,
} from "@/lib/passation.ts";

/**
 * Actions d'une passation en cours.
 *
 * Chacune revérifie le jeton du navigateur : une action serveur est une URL
 * comme une autre, et l'identifiant d'une passation ne doit jamais suffire à
 * écrire dans celle d'un autre élève.
 */
async function exigerAcces(passationId: string) {
  const magasin = await cookies();
  const jeton = magasin.get(nomCookie(passationId))?.value;
  const etat = await chargerPassation(passationId, jeton);
  if (!etat) throw new Error("Accès refusé à cette passation.");
  return etat;
}

export async function sauvegarderChoix(
  passationId: string,
  questionId: string,
  optionIds: string[],
) {
  const etat = await exigerAcces(passationId);
  if (etat.statut !== "en_cours") return;
  await enregistrerReponse(passationId, questionId, null, { optionIds });
}

export async function sauvegarderOrdre(
  passationId: string,
  questionId: string,
  ordreIds: string[],
) {
  const etat = await exigerAcces(passationId);
  if (etat.statut !== "en_cours") return;
  await enregistrerReponse(passationId, questionId, null, { ordreIds });
}

export async function sauvegarderChamp(
  passationId: string,
  questionId: string,
  champId: string,
  texte: string,
) {
  const etat = await exigerAcces(passationId);
  if (etat.statut !== "en_cours") return;
  await enregistrerReponse(passationId, questionId, champId, { texte });
}

/**
 * Soumission définitive (§6.4). La notation a lieu ici, côté serveur, et le
 * bilan est figé.
 */
export async function terminer(passationId: string) {
  const etat = await exigerAcces(passationId);
  if (etat.statut === "en_cours") {
    await soumettre(passationId);
  }

  // Parcours libre : le bilan n'est lisible qu'une fois le compte créé (§9.3).
  // C'est la page de création qui mène ensuite au bilan.
  const magasin = await cookies();
  const resume = await resumePassation(
    passationId,
    magasin.get(nomCookie(passationId))?.value,
  );
  const compteRequis =
    resume?.origine === "libre" && resume.compteId === null;

  redirect(
    compteRequis
      ? `/passation/${passationId}/compte`
      : `/passation/${passationId}/resultat`,
  );
}
