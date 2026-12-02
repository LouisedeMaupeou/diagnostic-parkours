"use server";

import { revalidatePath } from "next/cache";

import { accesAdministrationAutorise } from "@/lib/acces.ts";
import {
  creerCampagne,
  inviter,
  relancer,
  type Destinataire,
  type ResultatDestinataire,
} from "@/lib/invitations.ts";

export type EtatEnvoi =
  | { resultats: ResultatDestinataire[]; libelle: string }
  | { erreur: string }
  | null;

/**
 * Une ligne de destinataire par ligne de texte, champs séparés par un
 * point-virgule :
 *
 *     email ; nom du destinataire ; prénom de l'élève ; nom de l'élève
 *
 * Seul l'email est obligatoire. Ce format tient lieu d'import en attendant le
 * fichier xlsx de l'étape 8 (§11.2) — il a l'avantage de se relire d'un coup
 * d'œil avant d'envoyer quoi que ce soit.
 */
function analyserLignes(
  texte: string,
  matiere: string,
  niveau: string,
): Destinataire[] {
  return texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((ligne) => {
      const [email, nom, prenomEleve, nomEleve] = ligne
        .split(";")
        .map((c) => c.trim());
      return {
        email: email ?? "",
        nomDestinataire: nom || null,
        elevePrenom: prenomEleve || null,
        eleveNom: nomEleve || null,
        matiere,
        niveau,
      };
    });
}

export async function envoyerCampagne(
  _etat: EtatEnvoi,
  donnees: FormData,
): Promise<EtatEnvoi> {
  if (!(await accesAdministrationAutorise())) {
    return { erreur: "Accès refusé." };
  }

  const libelle = String(donnees.get("libelle") ?? "").trim();
  const matiere = String(donnees.get("matiere") ?? "");
  const niveau = String(donnees.get("niveau") ?? "");
  const destinataires = analyserLignes(
    String(donnees.get("destinataires") ?? ""),
    matiere,
    niveau,
  );

  if (!libelle) return { erreur: "Donnez un libellé à la campagne." };
  if (destinataires.length === 0) return { erreur: "Aucun destinataire." };

  const campagneId = await creerCampagne(libelle);
  const resultats = await inviter(campagneId, destinataires);

  revalidatePath("/admin/campagnes");
  return { resultats, libelle };
}

export async function relancerCampagne(campagneId: string) {
  if (!(await accesAdministrationAutorise())) return;
  await relancer(campagneId);
  revalidatePath("/admin/campagnes");
}
