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
 * Accès à la page d'état du système (§11).
 *
 * En local et en préproduction, elle est ouverte : c'est l'outil de contrôle de
 * fin d'étape, et aucune donnée d'élève n'y figure. En production, elle est
 * réservée à un administrateur connecté — et comme les comptes n'arrivent qu'à
 * l'étape 5, elle y est simplement introuvable d'ici là. Mieux vaut une page
 * absente qu'une page qui raconte l'état de l'infrastructure à tout venant.
 */
export async function acceSanteAutorise() {
  if (process.env.VERCEL_ENV !== "production") return true;
  return estAdmin();
}
