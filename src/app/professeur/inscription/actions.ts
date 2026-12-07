"use server";

import { redirect } from "next/navigation";

import {
  accepterInvitation,
  promouvoirCompteExistant,
} from "@/lib/invitations-personnel.ts";
import { createClient } from "@/lib/supabase/server.ts";

export type EtatInscription = { erreur: string } | null;

/**
 * Création du compte d'un professeur invité (§10, §11.4).
 *
 * Le jeton est **relu côté serveur** : ni l'adresse, ni le rôle ne viennent du
 * formulaire. Le navigateur n'envoie que ce que son titulaire a tapé — son
 * nom, et un mot de passe que personne d'autre ne connaîtra.
 *
 * La confirmation du mot de passe est comparée ici, et non dans la page : une
 * vérification que seul le navigateur fait est une vérification qu'on peut
 * sauter.
 */
export async function creerMonCompte(
  _etat: EtatInscription,
  donnees: FormData,
): Promise<EtatInscription> {
  const jeton = String(donnees.get("jeton") ?? "");
  const motDePasse = String(donnees.get("motDePasse") ?? "");
  const confirmation = String(donnees.get("confirmation") ?? "");

  if (motDePasse !== confirmation) {
    return { erreur: "Les deux mots de passe ne sont pas identiques." };
  }

  const resultat = await accepterInvitation(jeton, {
    prenom: String(donnees.get("prenom") ?? ""),
    nom: String(donnees.get("nom") ?? ""),
    motDePasse,
  });

  if (!resultat.ok) return { erreur: resultat.erreur };

  // On ouvre la session aussitôt : demander de se reconnecter avec un mot de
  // passe choisi dix secondes plus tôt n'apprend rien à personne.
  const db = await createClient();
  const { error } = await db.auth.signInWithPassword({
    email: resultat.email,
    password: motDePasse,
  });

  if (error) {
    // Le compte existe bel et bien : on envoie vers la connexion plutôt que
    // de laisser croire à un échec de création.
    redirect("/connexion?compte=cree");
  }

  redirect("/professeur?bienvenue=1");
}

/** Active l'accès professeur sur un compte déjà connecté (§11.4). */
export async function activerMonAcces(
  _etat: EtatInscription,
  donnees: FormData,
): Promise<EtatInscription> {
  const resultat = await promouvoirCompteExistant(
    String(donnees.get("jeton") ?? ""),
  );
  if (!resultat.ok) return { erreur: resultat.erreur };
  redirect("/professeur?bienvenue=1");
}
