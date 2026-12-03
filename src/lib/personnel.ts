import "server-only";

import { estPersonnel } from "@/lib/acces.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";
import { createClient } from "@/lib/supabase/server.ts";

/**
 * Accès professeur (specs §10) : retrouver un élève, puis lire ses résultats.
 *
 * Le professeur ne lit **que** : aucune fonction de ce module n'écrit dans une
 * passation, une réponse ou un résultat. La seule écriture est celle du
 * journal de consultation — ce sont des données d'enfants, et savoir qui les a
 * ouvertes fait partie du droit d'y accéder.
 */

export type PassationTrouvee = {
  passationId: string;
  eleveId: string | null;
  elevePrenom: string;
  eleveNom: string;
  classe: string | null;
  etablissement: string | null;
  emailParent: string | null;
  diagnosticTitre: string;
  matiere: string;
  niveau: string;
  statut: "en_cours" | "soumise" | "abandonnee";
  commenceeLe: string;
  soumiseLe: string | null;
  score: number | null;
  scoreMax: number | null;
  nbObjectifs: number;
};

/** Deux lettres au minimum : en dessous, la recherche renverrait le fichier. */
export const LONGUEUR_MINIMALE_RECHERCHE = 2;

type LigneRpc = {
  passation_id: string;
  eleve_id: string | null;
  eleve_prenom: string;
  eleve_nom: string;
  classe: string | null;
  etablissement: string | null;
  email_parent: string | null;
  diagnostic_titre: string;
  matiere: string;
  niveau: string;
  statut: string;
  commencee_le: string;
  soumise_le: string | null;
  score: string | number | null;
  score_max: string | number | null;
  nb_objectifs: string | number | null;
};

const enPassation = (l: LigneRpc): PassationTrouvee => ({
  passationId: l.passation_id,
  eleveId: l.eleve_id,
  elevePrenom: l.eleve_prenom,
  eleveNom: l.eleve_nom,
  classe: l.classe,
  etablissement: l.etablissement,
  emailParent: l.email_parent,
  diagnosticTitre: l.diagnostic_titre,
  matiere: l.matiere,
  niveau: l.niveau,
  statut: l.statut as PassationTrouvee["statut"],
  commenceeLe: l.commencee_le,
  soumiseLe: l.soumise_le,
  score: l.score === null ? null : Number(l.score),
  scoreMax: l.score_max === null ? null : Number(l.score_max),
  nbObjectifs: Number(l.nb_objectifs ?? 0),
});

/**
 * Recherche par prénom, nom, établissement ou email du parent (§10).
 *
 * L'appel passe par la **session du professeur**, pas par la clé de service :
 * c'est la fonction SQL `rechercher_passations` qui vérifie le rôle, et un
 * parent qui appellerait la même route n'obtiendrait rien. Contourner avec la
 * clé de service reviendrait à déplacer le contrôle d'accès dans une page, où
 * il s'oublie.
 *
 * Un terme vide (ou d'une seule lettre) renvoie les dernières passations
 * plutôt qu'une page vide : c'est ce qu'un professeur regarde en arrivant.
 */
export async function rechercherPassations(
  terme: string,
  limite = 40,
): Promise<PassationTrouvee[]> {
  const db = await createClient();
  const nettoye = terme.trim();

  const { data, error } = await db.rpc("rechercher_passations", {
    terme: nettoye.length >= LONGUEUR_MINIMALE_RECHERCHE ? nettoye : "",
    limite,
  });

  if (error) {
    console.error(`[recherche professeur] ${error.message}`);
    return [];
  }

  return ((data ?? []) as LigneRpc[]).map(enPassation);
}

/**
 * Les autres diagnostics du même élève (§10 : « la fiche élève : ses
 * passations »).
 *
 * Deux rattachements possibles, et on prend les deux : `eleve_id` quand la
 * famille a créé un compte et déclaré son enfant, et le prénom + nom saisis
 * sinon — c'est tout ce qu'une passation ouverte par lien contient. La
 * comparaison est insensible à la casse mais pas aux accents : ici, à la
 * différence de la recherche, un rapprochement trop large attribuerait à un
 * enfant le bilan d'un autre, ce qui est bien pire qu'un bilan manquant.
 */
export async function autresPassationsDeLEleve(
  passationId: string,
  elevePrenom: string,
  eleveNom: string,
  eleveId: string | null,
): Promise<PassationTrouvee[]> {
  if (!(await estPersonnel())) return [];

  const db = createAdminClient();
  const colonnes =
    "id, eleve_id, eleve_prenom, eleve_nom, classe, etablissement, statut, commencee_le, soumise_le, score, score_max, diagnostic_id";

  const requetes = [
    db
      .from("passations")
      .select(colonnes)
      .ilike("eleve_prenom", elevePrenom)
      .ilike("eleve_nom", eleveNom),
  ];
  if (eleveId) {
    requetes.push(
      db.from("passations").select(colonnes).eq("eleve_id", eleveId),
    );
  }

  const reponses = await Promise.all(requetes);

  type Ligne = {
    id: string;
    eleve_id: string | null;
    eleve_prenom: string;
    eleve_nom: string;
    classe: string | null;
    etablissement: string | null;
    statut: string;
    commencee_le: string;
    soumise_le: string | null;
    score: string | number | null;
    score_max: string | number | null;
    diagnostic_id: string;
  };

  const parId = new Map<string, Ligne>();
  for (const { data, error } of reponses) {
    if (error) {
      console.error(`[fiche élève] autres passations : ${error.message}`);
      continue;
    }
    for (const ligne of (data ?? []) as unknown as Ligne[]) {
      if (ligne.id !== passationId) parId.set(ligne.id, ligne);
    }
  }

  const lignes = [...parId.values()];
  if (lignes.length === 0) return [];

  const { data: catalogue } = await db
    .from("diagnostics")
    .select("id, titre, matiere, niveau")
    .in("id", [...new Set(lignes.map((l) => l.diagnostic_id))]);
  const diagnostics = new Map((catalogue ?? []).map((d) => [d.id, d]));

  return lignes
    .map((l) => {
      const d = diagnostics.get(l.diagnostic_id);
      return enPassation({
        passation_id: l.id,
        eleve_id: l.eleve_id,
        eleve_prenom: l.eleve_prenom,
        eleve_nom: l.eleve_nom,
        classe: l.classe,
        etablissement: l.etablissement,
        email_parent: null,
        diagnostic_titre: d?.titre ?? "Diagnostic",
        matiere: d?.matiere ?? "",
        niveau: d?.niveau ?? "",
        statut: l.statut,
        commencee_le: l.commencee_le,
        soumise_le: l.soumise_le,
        score: l.score,
        score_max: l.score_max,
        nb_objectifs: 0,
      });
    })
    .sort((a, b) =>
      (b.soumiseLe ?? b.commenceeLe).localeCompare(a.soumiseLe ?? a.commenceeLe),
    );
}

/**
 * Journalise une consultation de bilan par le personnel (§10).
 *
 * Appelée depuis `correction.ts`, au moment précis où c'est le rôle du
 * personnel — et non le jeton du navigateur ou le compte de la famille — qui
 * ouvre la porte. Le placer là plutôt que dans chaque page est ce qui garantit
 * qu'on ne l'oublie pas : l'écran du bilan, son PDF et la fiche élève passent
 * tous par la même fonction d'autorisation.
 *
 * L'écriture passe par la clé de service, parce que `journal_consultations`
 * n'accorde rien à `authenticated` : un professeur ne doit pas pouvoir
 * effacer la trace de ses propres consultations.
 */
export async function journaliserConsultation(
  userId: string,
  passationId: string,
): Promise<void> {
  const { error } = await createAdminClient()
    .from("journal_consultations")
    .insert({ user_id: userId, passation_id: passationId });

  if (error) {
    // Une panne du journal ne doit pas fermer la fiche au professeur qui en a
    // besoin pour préparer son cours, mais elle ne doit pas passer inaperçue.
    console.error(`[journal] consultation non enregistrée : ${error.message}`);
  }
}

/**
 * Combien de fois cette fiche a déjà été ouverte par l'équipe, et quand pour
 * la dernière fois (§10).
 *
 * Affiché sur la fiche : une journalisation que personne ne voit n'engage
 * personne. Le compte est exact — `count: "exact"` plutôt qu'une page de
 * lignes tronquée, qui ferait écrire « 5 fois » là où il y en a cinquante.
 */
export async function consultations(
  passationId: string,
): Promise<{ nombre: number; derniereLe: string | null }> {
  if (!(await estPersonnel())) return { nombre: 0, derniereLe: null };

  const db = createAdminClient();

  const { count } = await db
    .from("journal_consultations")
    .select("id", { count: "exact", head: true })
    .eq("passation_id", passationId);

  const { data } = await db
    .from("journal_consultations")
    .select("consulte_le")
    .eq("passation_id", passationId)
    .order("consulte_le", { ascending: false })
    .limit(1);

  return {
    nombre: count ?? 0,
    derniereLe: data?.[0]?.consulte_le ?? null,
  };
}
