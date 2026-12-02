"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server.ts";

export type EtatConnexion = { erreur: string } | null;

/**
 * Connexion d'un parent (§9.5).
 *
 * La confirmation d'email est exigée ici, et nulle part ailleurs : lire le
 * bilan qu'on vient de passer ne la demande pas (§9.4). Supabase refuse de
 * son côté les comptes non confirmés ; on traduit son message, qui est en
 * anglais et peu parlant.
 */
export async function seConnecter(
  _etat: EtatConnexion,
  donnees: FormData,
): Promise<EtatConnexion> {
  const email = String(donnees.get("email") ?? "").trim().toLowerCase();
  const motDePasse = String(donnees.get("motDePasse") ?? "");

  if (!email || !motDePasse) {
    return { erreur: "Renseignez votre adresse email et votre mot de passe." };
  }

  const db = await createClient();
  const { error } = await db.auth.signInWithPassword({
    email,
    password: motDePasse,
  });

  if (error) {
    if (/confirm/i.test(error.message)) {
      return {
        erreur:
          "Votre adresse n'est pas encore confirmée. Ouvrez le lien reçu par email, puis réessayez.",
      };
    }
    // Même message pour un email inconnu et un mot de passe faux : préciser
    // lequel des deux est en cause dit à un inconnu si l'adresse est inscrite.
    return { erreur: "Adresse email ou mot de passe incorrect." };
  }

  redirect("/mes-diagnostics");
}

export async function seDeconnecter() {
  const db = await createClient();
  await db.auth.signOut();
  redirect("/");
}
