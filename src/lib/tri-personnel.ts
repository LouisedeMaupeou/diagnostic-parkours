/**
 * Tri d'une liste de professeurs à inviter (specs §10, §11.4).
 *
 * Module **sans dépendance** : ni base de données, ni `server-only`, ni alias
 * de chemin. C'est délibéré, et c'est la raison d'être du fichier — cette
 * fonction décide qui recevra un accès en lecture aux réponses de tous les
 * enfants, et c'est la seule partie du mécanisme qu'un test peut couvrir sans
 * base. Le reste (`invitations-personnel.ts`) lit, écrit et envoie.
 */

export type DestinatairePersonnel = {
  email: string;
  prenom?: string | null;
  nom?: string | null;
  etablissement?: string | null;
};

export type RejetPersonnel = { ligne: number; email: string; motif: string };

export type ValidePersonnel = DestinatairePersonnel & {
  ligne: number;
  /** Une invitation expirée existe : elle sera prolongée, le lien ne change pas. */
  prolongation: string | null;
  /** Un compte existe déjà avec cette adresse : il deviendra professeur. */
  comptePrealable: boolean;
};

export type SimulationPersonnel = {
  valides: ValidePersonnel[];
  rejetees: RejetPersonnel[];
};

/** Ce que la base sait déjà, pour trier une liste sans la relire deux fois. */
export type EtatConnu = {
  /** email -> rôle du compte existant (actif ou désactivé). */
  comptes: Map<string, { role: "famille" | "professeur" | "admin"; desactive: boolean }>;
  /** email -> invitation la plus récente qui ne soit ni acceptée ni révoquée. */
  invitations: Map<string, { id: string; expireLe: string }>;
};

const ADRESSE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

/**
 * Trie une liste de destinataires à partir de ce que la base sait déjà.
 *
 * Fonction **pure**, pour une raison simple : c'est elle qui décide qui
 * recevra un accès aux réponses de tous les enfants, et c'est la seule partie
 * de ce module qu'un test peut couvrir sans base de données. Les motifs de
 * rejet sont ceux que l'écran affiche mot pour mot.
 */
export function trierDestinataires(
  lignes: readonly DestinatairePersonnel[],
  connu: EtatConnu,
  maintenant: number = Date.now(),
): SimulationPersonnel {
  const valides: ValidePersonnel[] = [];
  const rejetees: RejetPersonnel[] = [];
  const vues = new Set<string>();

  lignes.forEach((d, index) => {
    const ligne = index + 1;
    const email = (d.email ?? "").trim().toLowerCase();

    if (!ADRESSE.test(email)) {
      rejetees.push({ ligne, email: d.email ?? "", motif: "adresse invalide" });
      return;
    }
    if (vues.has(email)) {
      rejetees.push({ ligne, email, motif: "doublon dans le fichier" });
      return;
    }

    const compte = connu.comptes.get(email);
    if (compte?.desactive) {
      rejetees.push({
        ligne,
        email,
        motif: "compte désactivé : réactivez-le depuis l'écran des comptes",
      });
      return;
    }
    if (compte && compte.role !== "famille") {
      rejetees.push({
        ligne,
        email,
        motif: `compte ${compte.role} déjà actif`,
      });
      return;
    }

    const invitation = connu.invitations.get(email);
    if (invitation) {
      const expiree = new Date(invitation.expireLe).getTime() < maintenant;
      if (!expiree) {
        rejetees.push({
          ligne,
          email,
          motif: "déjà invité, lien encore valable — utilisez la relance",
        });
        return;
      }
      vues.add(email);
      valides.push({
        ...d,
        email,
        ligne,
        prolongation: invitation.id,
        comptePrealable: Boolean(compte),
      });
      return;
    }

    // Une invitation déjà acceptée alors qu'aucun compte ne porte l'adresse :
    // le compte a été supprimé depuis. On réinvite, sans quoi la personne
    // n'aurait plus aucun chemin.
    vues.add(email);
    valides.push({
      ...d,
      email,
      ligne,
      prolongation: null,
      comptePrealable: Boolean(compte),
    });
  });

  return { valides, rejetees };
}

