"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { accesAdministrationAutorise } from "@/lib/acces.ts";
import {
  creerCampagne,
  inviter,
  relancer,
  validerDestinataires,
  type Destinataire,
  type LigneRejetee,
  type ResultatDestinataire,
} from "@/lib/invitations.ts";
import {
  matiere as trouverMatiere,
  niveau as trouverNiveau,
} from "@/lib/referentiel.ts";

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

// ---------------------------------------------------------------------------
// Import xlsx (§11.2)
// ---------------------------------------------------------------------------

/**
 * Les lignes telles que le navigateur les a extraites du classeur.
 *
 * Elles sont **validées ici** et pas seulement là-bas : le classeur est lu
 * dans la page (§11.3), donc ce qui arrive est du JSON fabriqué par du code
 * que nous servons, mais que rien n'empêche de modifier. Le schéma borne
 * aussi la taille — un fichier de cent mille lignes ne doit pas engager cent
 * mille envois d'emails sur un clic.
 */
const LigneImportee = z.object({
  email: z.string().trim().max(200),
  nomDestinataire: z.string().trim().max(160).nullable().optional(),
  elevePrenom: z.string().trim().max(80).nullable().optional(),
  eleveNom: z.string().trim().max(80).nullable().optional(),
  matiere: z.string().trim().max(40),
  niveau: z.string().trim().max(40),
});

const LignesImportees = z.array(LigneImportee).min(1).max(500);

export type RapportImport =
  | {
      ok: true;
      valides: { ligne: number; email: string; diagnostic: string }[];
      rejetees: LigneRejetee[];
    }
  | { ok: false; erreur: string };

/** Première étape de l'import : on montre, on n'écrit rien (§11.2). */
export async function simulerImport(
  lignes: unknown,
): Promise<RapportImport> {
  if (!(await accesAdministrationAutorise())) {
    return { ok: false, erreur: "Accès refusé." };
  }

  const analyse = LignesImportees.safeParse(lignes);
  if (!analyse.success) {
    return {
      ok: false,
      erreur:
        "Fichier illisible, ou plus de 500 destinataires. Découpez-le en " +
        "plusieurs envois.",
    };
  }

  const { valides, rejetees } = await validerDestinataires(
    analyse.data as Destinataire[],
  );

  return {
    ok: true,
    rejetees,
    valides: valides.map((v) => ({
      ligne: v.ligne,
      email: v.email,
      diagnostic: `${trouverMatiere(v.matiere)?.libelle ?? v.matiere} — ${
        trouverNiveau(v.niveau)?.libelleLong ?? v.niveau
      }`,
    })),
  };
}

/**
 * Seconde étape : on écrit et on envoie.
 *
 * La validation est refaite intégralement. Entre la simulation et la
 * confirmation, un diagnostic a pu être retiré de la publication, ou la même
 * famille avoir été invitée par un autre écran : ce que l'administrateur a vu
 * il y a deux minutes n'est pas une autorisation d'écrire aujourd'hui.
 */
export async function confirmerImport(
  libelle: string,
  lignes: unknown,
): Promise<EtatEnvoi> {
  if (!(await accesAdministrationAutorise())) {
    return { erreur: "Accès refusé." };
  }

  const titre = libelle.trim();
  if (!titre) return { erreur: "Donnez un libellé à la campagne." };

  const analyse = LignesImportees.safeParse(lignes);
  if (!analyse.success) return { erreur: "Fichier illisible." };

  const campagneId = await creerCampagne(titre);
  const resultats = await inviter(campagneId, analyse.data as Destinataire[]);

  revalidatePath("/admin/campagnes");
  return { resultats, libelle: titre };
}
