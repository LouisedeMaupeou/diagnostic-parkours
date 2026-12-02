import "server-only";

import { createClient } from "@/lib/supabase/server";

export type RoleProfil = "famille" | "professeur" | "admin";

/**
 * Rôle de l'utilisateur connecté, lu dans `profils` (§12).
 *
 * Le rôle n'est jamais lu dans les métadonnées du jeton : celles-ci sont
 * écrites à l'inscription et on ne doit pas pouvoir devenir professeur en
 * s'inscrivant. La politique RLS de `profils` n'autorise la lecture que de sa
 * propre ligne.
 */
export async function roleCourant(): Promise<RoleProfil | null> {
  const db = await createClient();

  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return null;

  const { data } = await db
    .from("profils")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  const role = data?.role;
  return role === "famille" || role === "professeur" || role === "admin"
    ? role
    : null;
}

export async function estAdmin() {
  return (await roleCourant()) === "admin";
}

/**
 * Accès aux écrans d'administration, `/health` compris (§11).
 *
 * En local et en préproduction, ils sont ouverts : ce sont les outils de
 * contrôle de fin d'étape, et il n'y a pas encore de compte administrateur à
 * qui les réserver. En production, ils exigent un administrateur connecté —
 * et tant que ce rôle n'est attribué à personne, ils y sont simplement
 * introuvables. Mieux vaut une page absente qu'une page qui raconte l'état de
 * l'infrastructure, ou qui envoie des emails, à tout venant.
 *
 * L'étape 8 remplacera ce garde-fou par le rôle `admin` de
 * `administrateurs_autorises` (§11.4).
 */
export async function accesAdministrationAutorise() {
  if (process.env.VERCEL_ENV !== "production") return true;
  return estAdmin();
}

/** @deprecated utiliser `accesAdministrationAutorise`. */
export const acceSanteAutorise = accesAdministrationAutorise;
