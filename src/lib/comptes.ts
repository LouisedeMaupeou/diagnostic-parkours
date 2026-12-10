import "server-only";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin.ts";
import { createClient } from "@/lib/supabase/server.ts";
import { schemaPasEncoreMigre } from "@/lib/supabase/schema.ts";

/**
 * Comptes famille (specs §9, §12).
 *
 * Le compte appartient au **parent**. Un élève mineur n'en crée pas et n'en a
 * pas besoin : il passe son diagnostic sans être authentifié, et c'est le
 * parent qui, à la fin, ouvre un compte pour conserver le bilan.
 *
 * Supabase Auth détient l'email et le mot de passe ; `profils` porte le rôle
 * et l'identité applicative, `eleves` les enfants déclarés.
 */

export const ChampsCompte = z.object({
  email: z.string().trim().toLowerCase().email("Adresse email invalide."),
  motDePasse: z
    .string()
    .min(8, "Le mot de passe doit faire au moins 8 caractères."),
  parentPrenom: z.string().trim().min(2, "Prénom du parent trop court."),
  parentNom: z.string().trim().min(2, "Nom du parent trop court."),
  elevePrenom: z.string().trim().min(2, "Prénom de l'enfant trop court."),
  eleveNom: z.string().trim().min(2, "Nom de l'enfant trop court."),
  classe: z.string().trim().min(1, "Merci d'indiquer la classe."),
  etablissement: z.string().trim().max(160).optional().default(""),
});

export type ChampsCompte = z.infer<typeof ChampsCompte>;

export type ResultatCreation =
  | { ok: true; sessionOuverte: boolean }
  | { ok: false; erreur: string };

/**
 * Crée le compte parent, déclare l'enfant, et rattache la passation qui vient
 * d'être passée (§9.3).
 *
 * **Le compte est créé par l'API d'administration, pas par `signUp`.** Le
 * premier essai passait par `signUp` pour que Supabase envoie lui-même son
 * email de confirmation ; son service d'email intégré est plafonné à deux
 * envois par heure sur un projet gratuit, et l'inscription échouait avec un
 * « email rate limit exceeded ». Une famille qui vient de passer trente
 * minutes de diagnostic ne peut pas perdre son bilan parce qu'un quota
 * d'emails est épuisé.
 *
 * Les emails du service passent donc tous par Resend (§14), y compris la
 * confirmation d'adresse, qui arrive à l'étape 6. D'ici là, `confirme_le`
 * reste nul et la connexion ne l'exige pas encore : exiger une confirmation
 * qu'aucun email ne permet d'obtenir fermerait la porte à tout le monde.
 */
export async function creerCompteFamille(
  champs: ChampsCompte,
  passationId: string,
): Promise<ResultatCreation> {
  const db = await createClient();
  const admin = createAdminClient();

  const { data, error } = await admin.auth.admin.createUser({
    email: champs.email,
    password: champs.motDePasse,
    // L'adresse est marquée vérifiée auprès de Supabase pour que la connexion
    // par mot de passe fonctionne ; notre propre double opt-in vit dans
    // `profils.confirme_le` (§9.4), et c'est lui qui fera foi.
    email_confirm: true,
  });

  if (error) {
    // Le message de Supabase est en anglais, et certains révèlent si une
    // adresse est déjà inscrite : on ne le répète pas au parent. Mais on le
    // journalise, sinon une panne d'inscription devient indébogable — ce qui
    // est exactement ce qui est arrivé la première fois.
    console.error(
      `[inscription] échec création : ${error.message} (statut ${error.status ?? "?"})`,
    );
    const dejaPris = /already|registered|exists/i.test(error.message);
    return {
      ok: false,
      erreur: dejaPris
        ? "Un compte existe déjà avec cette adresse. Connectez-vous plutôt."
        : "La création du compte a échoué. Réessayez dans un instant.",
    };
  }

  const userId = data.user?.id;
  if (!userId) {
    return { ok: false, erreur: "La création du compte a échoué." };
  }

  // Écriture avec la clé de service : le parent n'a pas forcément de session
  // à cet instant, et la RLS de `profils` exige `auth.uid()`.
  const { error: eProfil } = await admin.from("profils").upsert({
    user_id: userId,
    role: "famille",
    parent_prenom: champs.parentPrenom,
    parent_nom: champs.parentNom,
    // `confirme_le` reste nul : il sera posé au retour du lien de
    // confirmation (§9.4).
  });
  if (eProfil) {
    return { ok: false, erreur: `Profil : ${eProfil.message}` };
  }

  const { data: eleve, error: eEleve } = await admin
    .from("eleves")
    .insert({
      profil_id: userId,
      prenom: champs.elevePrenom,
      nom: champs.eleveNom,
      niveau: null,
      etablissement: champs.etablissement || null,
    })
    .select("id")
    .single();
  if (eEleve) {
    return { ok: false, erreur: `Élève : ${eEleve.message}` };
  }

  const { error: ePassation } = await admin
    .from("passations")
    .update({
      compte_id: userId,
      eleve_id: eleve.id,
      classe: champs.classe,
      etablissement: champs.etablissement || null,
    })
    .eq("id", passationId)
    .is("compte_id", null);
  if (ePassation) {
    return { ok: false, erreur: `Rattachement : ${ePassation.message}` };
  }

  // On ouvre la session dans la foulée : le parent vient de choisir son mot de
  // passe, lui redemander de se connecter pour voir le bilan qu'il attend
  // serait une porte de plus sans raison.
  const { error: eSession } = await db.auth.signInWithPassword({
    email: champs.email,
    password: champs.motDePasse,
  });

  if (eSession) {
    // Le compte existe et la passation lui est rattachée : le bilan reste
    // lisible par le jeton du navigateur. On ne fait donc pas échouer la
    // création pour autant.
    console.error(`[inscription] session non ouverte : ${eSession.message}`);
    return { ok: true, sessionOuverte: false };
  }

  return { ok: true, sessionOuverte: true };
}

/** L'utilisateur connecté, ou `null`. */
export async function utilisateurCourant() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  return user;
}

export type DiagnosticFamille = {
  passationId: string;
  elevePrenom: string;
  eleveNom: string;
  diagnosticTitre: string;
  matiere: string;
  niveau: string;
  statut: "en_cours" | "soumise" | "abandonnee";
  soumiseLe: string | null;
  score: number | null;
  scoreMax: number | null;
  /**
   * Ce qu'il reste à travailler : les priorités d'un bilan par chantiers
   * (§7.3), ou les objectifs d'un bilan d'avant (§7.3 bis).
   */
  aTravailler: { nombre: number; unite: "chantier" | "chapitre" };
};

/**
 * Les diagnostics des enfants du parent connecté (§9.5).
 *
 * La lecture passe par la session du parent, donc par la RLS : s'il voit une
 * ligne, c'est que la politique l'autorise. On ne contourne pas avec la clé de
 * service — ce serait se priver du seul garde-fou qui vaille.
 */
export async function mesDiagnostics(): Promise<DiagnosticFamille[]> {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return [];

  // Surtout pas d'`diagnostics(titre, …)` embarqué ici : les tables de contenu
  // n'accordent aucun droit à `authenticated` (§4.2, §12), et PostgREST
  // renvoie alors une erreur pour toute la requête — l'espace famille
  // s'affichait vide alors que les passations étaient bien rattachées. Le
  // catalogue est relu séparément avec la clé de service ; il ne contient
  // aucun corrigé, mais l'invariant reste entier.
  const { data, error } = await db
    .from("passations")
    .select(
      "id, statut, diagnostic_id, eleve_prenom, eleve_nom, soumise_le, score, score_max, objectifs(rang)",
    )
    .eq("compte_id", user.id)
    .order("soumise_le", { ascending: false, nullsFirst: false });

  if (error) {
    console.error(`[espace famille] lecture des passations : ${error.message}`);
    return [];
  }

  const idsDiagnostics = [...new Set((data ?? []).map((p) => p.diagnostic_id))];
  const { data: catalogue } = await createAdminClient()
    .from("diagnostics")
    .select("id, titre, matiere, niveau")
    .in("id", idsDiagnostics.length > 0 ? idsDiagnostics : ["00000000-0000-0000-0000-000000000000"]);
  const parId = new Map((catalogue ?? []).map((d) => [d.id, d]));

  // Les priorités par chantier, dans une requête à part et non embarquées
  // dans celle des passations : si la migration des chantiers n'est pas
  // encore appliquée, l'embarquement ferait échouer toute la requête, et
  // l'espace famille s'afficherait vide — le symptôme déjà vécu avec le
  // catalogue.
  const idsPassations = (data ?? []).map((p) => p.id);
  const prioritesParPassation = new Map<string, number>();
  if (idsPassations.length > 0) {
    const { data: chantiers, error: erreurChantiers } = await db
      .from("resultats_chantiers")
      .select("passation_id, statut")
      .in("passation_id", idsPassations);
    if (erreurChantiers && !schemaPasEncoreMigre(erreurChantiers)) {
      console.error(
        `[espace famille] lecture des chantiers : ${erreurChantiers.message}`,
      );
    }
    for (const c of chantiers ?? []) {
      prioritesParPassation.set(
        c.passation_id,
        (prioritesParPassation.get(c.passation_id) ?? 0) +
          (c.statut === "priorite" ? 1 : 0),
      );
    }
  }

  return (data ?? []).map((p) => {
    const d = parId.get(p.diagnostic_id);
    return {
      passationId: p.id,
      elevePrenom: p.eleve_prenom,
      eleveNom: p.eleve_nom,
      diagnosticTitre: d?.titre ?? "Diagnostic",
      matiere: d?.matiere ?? "",
      niveau: d?.niveau ?? "",
      statut: p.statut,
      soumiseLe: p.soumise_le,
      score: p.score === null ? null : Number(p.score),
      scoreMax: p.score_max === null ? null : Number(p.score_max),
      aTravailler: prioritesParPassation.has(p.id)
        ? { nombre: prioritesParPassation.get(p.id)!, unite: "chantier" }
        : {
            nombre: (p.objectifs as unknown as unknown[])?.length ?? 0,
            unite: "chapitre",
          },
    };
  });
}
