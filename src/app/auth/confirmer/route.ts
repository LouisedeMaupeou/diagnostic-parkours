import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin.ts";
import { createClient } from "@/lib/supabase/server.ts";

/**
 * Retour du lien de confirmation envoyé par email (§9.4).
 *
 * Supabase appelle cette adresse avec un `token_hash` et un `type`. On vérifie
 * le jeton — ce qui ouvre la session — puis on pose `profils.confirme_le` :
 * c'est cette date que la connexion regardera plus tard.
 *
 * Un lien déjà utilisé ou périmé ne doit pas afficher une erreur technique à
 * un parent : on renvoie vers la connexion avec un message lisible.
 */
export const dynamic = "force-dynamic";

export async function GET(requete: Request) {
  const url = new URL(requete.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL("/connexion?confirmation=invalide", url));
  }

  const db = await createClient();
  const { data, error } = await db.auth.verifyOtp({
    type: type as "signup" | "email_change" | "recovery" | "magiclink",
    token_hash: tokenHash,
  });

  if (error || !data.user) {
    return NextResponse.redirect(new URL("/connexion?confirmation=expiree", url));
  }

  // `confirme_le` est écrit avec la clé de service : la politique de `profils`
  // n'accorde pas la modification de cette colonne à son titulaire, et c'est
  // voulu — une date de confirmation qu'on peut se poser soi-même ne confirme
  // rien.
  await createAdminClient()
    .from("profils")
    .update({ confirme_le: new Date().toISOString() })
    .eq("user_id", data.user.id);

  return NextResponse.redirect(new URL("/mes-diagnostics?confirmation=ok", url));
}
