import "server-only";

import { envoyer, messageReinitialisation } from "@/lib/emails.ts";
import { urlSite } from "@/lib/site.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";
import { createClient } from "@/lib/supabase/server.ts";

/**
 * Réinitialisation du mot de passe (specs §9.5, §12).
 *
 * Un seul chemin pour les trois rôles — famille, professeur, administrateur :
 * ce sont les mêmes comptes, et un parcours par rôle n'apporterait que des
 * occasions de diverger.
 *
 * ## Pourquoi le lien est fabriqué ici et envoyé par Resend
 *
 * Supabase sait envoyer lui-même cet email (`resetPasswordForEmail`), mais son
 * service d'email intégré est plafonné à **deux envois par heure** sur ce
 * projet : une famille sur trois resterait à la porte un soir de rentrée.
 * `generateLink` produit donc le jeton **sans rien envoyer**, et le message
 * part par Resend comme tous les autres (§14).
 *
 * ## Ce que la demande ne dit jamais
 *
 * La réponse est la même que l'adresse existe ou non. Un formulaire qui
 * répondrait « compte inconnu » deviendrait un moyen de savoir quelles
 * familles sont inscrites — et quels enfants, par conséquent, ont passé un
 * diagnostic.
 */

/** Durée de validité du lien, alignée sur le réglage par défaut de Supabase. */
export const HEURES_VALIDITE = 24;

export type ResultatDemande = { ok: true } | { ok: false; erreur: string };

/**
 * Envoie un lien de réinitialisation, si un compte porte cette adresse.
 *
 * Renvoie `ok` dans tous les cas où la demande est recevable, y compris quand
 * aucun compte n'existe : c'est l'appelant qui affiche un message identique
 * pour tous. Les échecs réels — Resend injoignable, Supabase en erreur — sont
 * journalisés côté serveur, jamais montrés.
 */
export async function demanderReinitialisation(
  email: string,
): Promise<ResultatDemande> {
  const adresse = email.trim().toLowerCase();

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(adresse)) {
    return { ok: false, erreur: "Cette adresse email n'est pas valide." };
  }

  const { data, error } = await createAdminClient().auth.admin.generateLink({
    type: "recovery",
    email: adresse,
  });

  if (error) {
    // Supabase répond en erreur quand l'adresse n'est rattachée à aucun
    // compte. Ce n'est pas une panne, et surtout ce n'est pas une réponse à
    // transmettre : on journalise et on fait comme si tout allait bien.
    console.log(`[mot de passe] aucun lien pour ${adresse} : ${error.message}`);
    return { ok: true };
  }

  const jeton = data.properties?.hashed_token;
  if (!jeton) {
    console.error("[mot de passe] Supabase n'a pas rendu de jeton.");
    return { ok: true };
  }

  // On construit l'adresse de retour plutôt que d'utiliser `action_link` : ce
  // dernier passe par le domaine de Supabase, et un lien qui ne porte pas le
  // nom du service est précisément ce qu'on apprend aux familles à ne pas
  // ouvrir.
  const url = `${urlSite()}/auth/reinitialiser?token_hash=${encodeURIComponent(jeton)}`;

  const envoi = await envoyer(
    messageReinitialisation({
      destinataire: adresse,
      url,
      heures: HEURES_VALIDITE,
    }),
  );

  if (!envoi.ok) {
    console.error(`[mot de passe] envoi raté pour ${adresse} : ${envoi.erreur}`);
    return {
      ok: false,
      erreur:
        "L'email n'a pas pu partir. Réessayez dans un instant, ou écrivez à stages@parkours.fr.",
    };
  }

  return { ok: true };
}

export type ResultatChangement = { ok: true } | { ok: false; erreur: string };

/**
 * Pose le nouveau mot de passe de l'utilisateur **actuellement connecté**.
 *
 * La session vient soit du lien de réinitialisation (`verifyOtp` l'a ouverte),
 * soit d'une connexion ordinaire : la même page sert donc à qui a oublié son
 * mot de passe et à qui veut simplement en changer. C'est voulu — un compte
 * professeur créé avec un mot de passe provisoire n'avait jusqu'ici aucun
 * moyen d'en sortir.
 */
export async function changerMotDePasse(
  motDePasse: string,
): Promise<ResultatChangement> {
  if (motDePasse.length < 8) {
    return { ok: false, erreur: "Le mot de passe doit faire au moins 8 caractères." };
  }

  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return {
      ok: false,
      erreur:
        "Ce lien n'est plus valable. Demandez-en un nouveau depuis la page de connexion.",
    };
  }

  // Un compte fermé ne se rouvre pas par un lien de réinitialisation (§11.4).
  const { data: profil } = await createAdminClient()
    .from("profils")
    .select("desactive_le")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profil?.desactive_le) {
    await db.auth.signOut();
    return {
      ok: false,
      erreur:
        "Ce compte a été désactivé. Écrivez à l'équipe Parkours pour le rouvrir.",
    };
  }

  const { error } = await db.auth.updateUser({ password: motDePasse });
  if (error) {
    console.error(`[mot de passe] changement refusé : ${error.message}`);
    return {
      ok: false,
      erreur: "Le changement a échoué. Réessayez, ou demandez un nouveau lien.",
    };
  }

  return { ok: true };
}
