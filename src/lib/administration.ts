import "server-only";

import { randomBytes } from "node:crypto";

import { estAdmin } from "@/lib/acces.ts";
import { utilisateurCourant } from "@/lib/comptes.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";

/**
 * Administration (specs §11.4, §13) : les comptes du personnel, l'état du
 * contenu, et les suppressions demandées par une famille.
 *
 * **Chaque fonction de ce module vérifie `estAdmin()` elle-même.** Les pages
 * le vérifient aussi, et ce n'est pas une redondance inutile : ces fonctions
 * écrivent avec la clé de service, qui ignore la RLS. Un contrôle posé
 * uniquement dans la page est un contrôle qu'un futur appel depuis une route
 * ou une action oubliera.
 */

const REFUS = "Accès refusé.";

export type CompteConnu = {
  userId: string;
  email: string;
  role: "famille" | "professeur" | "admin";
  creeLe: string;
  desactiveLe: string | null;
  /** L'adresse figure dans `administrateurs_autorises` (§11). */
  surListeBlanche: boolean;
  /** Nombre de consultations de dossiers d'élèves portées à son nom (§10). */
  consultations: number;
};

/** Les comptes professeur et admin, actifs comme désactivés (§11.4). */
export async function listerPersonnel(): Promise<CompteConnu[]> {
  if (!(await estAdmin())) return [];

  const db = createAdminClient();

  const { data: profils, error } = await db
    .from("profils")
    .select("user_id, role, cree_le, desactive_le")
    .in("role", ["professeur", "admin"])
    .order("cree_le");

  if (error) {
    console.error(`[admin] lecture des profils : ${error.message}`);
    return [];
  }

  const { data: blanche } = await db
    .from("administrateurs_autorises")
    .select("email");
  const autorisees = new Set((blanche ?? []).map((a) => a.email));

  const { data: journal } = await db
    .from("journal_consultations")
    .select("user_id");
  const parUtilisateur = new Map<string, number>();
  for (const ligne of journal ?? []) {
    if (!ligne.user_id) continue;
    parUtilisateur.set(
      ligne.user_id,
      (parUtilisateur.get(ligne.user_id) ?? 0) + 1,
    );
  }

  // L'email vit dans `auth.users`, qu'aucune jointure PostgREST ne peut
  // atteindre : on le relit par l'API d'administration.
  const comptes: CompteConnu[] = [];
  for (const p of profils ?? []) {
    const { data } = await db.auth.admin.getUserById(p.user_id);
    const email = data.user?.email ?? "(adresse inconnue)";
    comptes.push({
      userId: p.user_id,
      email,
      role: p.role,
      creeLe: p.cree_le,
      desactiveLe: p.desactive_le,
      surListeBlanche: autorisees.has(email.toLowerCase()),
      consultations: parUtilisateur.get(p.user_id) ?? 0,
    });
  }

  return comptes;
}

export type ResultatCompte =
  | { ok: true; message: string; motDePasse?: string }
  | { ok: false; erreur: string };

/**
 * Crée un compte professeur et son mot de passe provisoire (§11.4).
 *
 * Le mot de passe est tiré ici et affiché **une seule fois** : il n'est
 * stocké nulle part en clair, et aucun email ne part. Transmettre un mot de
 * passe par email reviendrait à le laisser dans une boîte aux lettres pour la
 * durée de vie du compte.
 */
export async function creerCompteProfesseur(
  email: string,
): Promise<ResultatCompte> {
  if (!(await estAdmin())) return { ok: false, erreur: REFUS };

  const adresse = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(adresse)) {
    return { ok: false, erreur: "Adresse email invalide." };
  }

  const db = createAdminClient();
  const motDePasse = randomBytes(18).toString("base64url");

  const { data, error } = await db.auth.admin.createUser({
    email: adresse,
    password: motDePasse,
    email_confirm: true,
  });

  if (error) {
    const dejaPris = /already|registered|exists/i.test(error.message);
    return {
      ok: false,
      erreur: dejaPris
        ? "Un compte existe déjà avec cette adresse."
        : `Création impossible : ${error.message}`,
    };
  }

  const { error: eProfil } = await db
    .from("profils")
    .upsert(
      { user_id: data.user!.id, role: "professeur", desactive_le: null },
      { onConflict: "user_id" },
    );

  if (eProfil) return { ok: false, erreur: `Profil : ${eProfil.message}` };

  return {
    ok: true,
    message: `Compte professeur créé pour ${adresse}.`,
    motDePasse,
  };
}

/**
 * Désactive ou réactive un compte (§11.4).
 *
 * Désactiver plutôt que supprimer : `journal_consultations` porte
 * l'identifiant de qui a ouvert le dossier d'un enfant, et supprimer le compte
 * laisserait ces lignes anonymes. Un journal qui ne nomme plus personne ne
 * protège plus personne.
 */
export async function basculerCompte(
  userId: string,
  actif: boolean,
): Promise<ResultatCompte> {
  if (!(await estAdmin())) return { ok: false, erreur: REFUS };

  // On ne se ferme pas la porte à soi-même. Il n'existe aucun écran pour
  // rouvrir un compte administrateur — il faudrait repasser par la ligne de
  // commande, et s'il n'y a qu'un administrateur, le service se retrouve sans
  // personne pour envoyer les liens.
  if (!actif) {
    const moi = await utilisateurCourant();
    if (moi?.id === userId) {
      return {
        ok: false,
        erreur:
          "Vous ne pouvez pas désactiver votre propre compte : personne ne " +
          "pourrait le rouvrir depuis le site.",
      };
    }
  }

  const { error } = await createAdminClient()
    .from("profils")
    .update({ desactive_le: actif ? null : new Date().toISOString() })
    .eq("user_id", userId);

  if (error) return { ok: false, erreur: error.message };
  return {
    ok: true,
    message: actif ? "Compte réactivé." : "Compte désactivé.",
  };
}

/**
 * Régénère le mot de passe d'un compte du personnel (§11.4).
 *
 * Le pendant de « affiché une seule fois » : sans cela, un mot de passe perdu
 * rendrait le compte inutilisable et on en créerait un second en laissant
 * traîner le premier.
 */
export async function regenererMotDePasse(
  userId: string,
): Promise<ResultatCompte> {
  if (!(await estAdmin())) return { ok: false, erreur: REFUS };

  const motDePasse = randomBytes(18).toString("base64url");
  const { error } = await createAdminClient().auth.admin.updateUserById(
    userId,
    { password: motDePasse },
  );

  if (error) return { ok: false, erreur: error.message };
  return { ok: true, message: "Nouveau mot de passe provisoire.", motDePasse };
}

// ---------------------------------------------------------------------------
// Contenu (§11.4)
// ---------------------------------------------------------------------------

export type EtatDiagnostic = {
  id: string;
  titre: string;
  matiere: string;
  niveau: string;
  version: number;
  publie: boolean;
  parties: number;
  questions: number;
  aVerifier: number;
  passations: number;
  /** Publié *et* sans question en relecture : ce que l'élève peut vraiment ouvrir (§4.4). */
  jouable: boolean;
};

export async function etatDuContenu(): Promise<EtatDiagnostic[]> {
  if (!(await estAdmin())) return [];

  const db = createAdminClient();

  const { data: diagnostics } = await db
    .from("diagnostics")
    .select("id, titre, matiere, niveau, version, publie")
    .order("matiere")
    .order("niveau");

  const { data: jouables } = await db
    .from("diagnostics_jouables")
    .select("id");
  const estJouable = new Set((jouables ?? []).map((d) => d.id));

  const etats: EtatDiagnostic[] = [];

  for (const d of diagnostics ?? []) {
    const { data: parties } = await db
      .from("parties")
      .select("id")
      .eq("diagnostic_id", d.id);
    const idsParties = (parties ?? []).map((p) => p.id);

    const { count: questions } = await db
      .from("questions")
      .select("id", { count: "exact", head: true })
      .in("partie_id", idsParties.length > 0 ? idsParties : [""]);

    const { count: aVerifier } = await db
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("statut", "a_verifier")
      .in("partie_id", idsParties.length > 0 ? idsParties : [""]);

    const { count: passations } = await db
      .from("passations")
      .select("id", { count: "exact", head: true })
      .eq("diagnostic_id", d.id);

    etats.push({
      id: d.id,
      titre: d.titre,
      matiere: d.matiere,
      niveau: d.niveau,
      version: d.version,
      publie: d.publie,
      parties: idsParties.length,
      questions: questions ?? 0,
      aVerifier: aVerifier ?? 0,
      passations: passations ?? 0,
      jouable: estJouable.has(d.id),
    });
  }

  return etats;
}

/**
 * Publie ou retire de la publication un diagnostic (§4.4, §11.4).
 *
 * `publie` n'est que l'intention de l'administrateur : la vue
 * `diagnostics_jouables` y ajoute la condition « aucune question en
 * relecture ». Publier un sujet dont des questions restent à vérifier est
 * donc sans effet pour l'élève — et l'écran le dit, plutôt que de laisser
 * croire que le diagnostic est ouvert.
 */
export async function basculerPublication(
  diagnosticId: string,
  publie: boolean,
): Promise<ResultatCompte> {
  if (!(await estAdmin())) return { ok: false, erreur: REFUS };

  const { error } = await createAdminClient()
    .from("diagnostics")
    .update({ publie })
    .eq("id", diagnosticId);

  if (error) return { ok: false, erreur: error.message };
  return {
    ok: true,
    message: publie ? "Diagnostic publié." : "Diagnostic retiré.",
  };
}

// ---------------------------------------------------------------------------
// Suppressions demandées par une famille (§13)
// ---------------------------------------------------------------------------

/**
 * Supprime une passation et tout ce qui en dépend (§13).
 *
 * Les réponses, les résultats, les objectifs et les lignes de journal
 * disparaissent avec elle : les clés étrangères sont en `on delete cascade`.
 * C'est irréversible, et le bilan de la famille cesse d'exister — y compris
 * le PDF, qui est recalculé à chaque téléchargement et n'est stocké nulle
 * part.
 */
export async function supprimerPassation(
  passationId: string,
): Promise<ResultatCompte> {
  if (!(await estAdmin())) return { ok: false, erreur: REFUS };

  const { error } = await createAdminClient()
    .from("passations")
    .delete()
    .eq("id", passationId);

  if (error) return { ok: false, erreur: error.message };
  return { ok: true, message: "Passation supprimée définitivement." };
}

/**
 * Supprime un élève déclaré et toutes ses passations (§13).
 *
 * Le compte du parent n'est pas touché : il peut avoir d'autres enfants, et
 * une demande d'effacement visant un enfant n'est pas une demande de
 * fermeture de compte.
 */
export async function supprimerEleve(
  eleveId: string,
): Promise<ResultatCompte> {
  if (!(await estAdmin())) return { ok: false, erreur: REFUS };

  const db = createAdminClient();

  // `passations.eleve_id` est en `on delete set null` : supprimer l'élève
  // laisserait ses passations orphelines, avec le prénom et le nom toujours
  // écrits dessus. On les supprime donc explicitement, d'abord.
  const { error: ePassations } = await db
    .from("passations")
    .delete()
    .eq("eleve_id", eleveId);
  if (ePassations) return { ok: false, erreur: ePassations.message };

  const { error } = await db.from("eleves").delete().eq("id", eleveId);
  if (error) return { ok: false, erreur: error.message };

  return { ok: true, message: "Élève et passations supprimés définitivement." };
}
