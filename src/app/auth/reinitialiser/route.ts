import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server.ts";

/**
 * Retour du lien de réinitialisation du mot de passe (§9.5).
 *
 * Le lien porte un `token_hash` fabriqué par `generateLink`. On le vérifie,
 * ce qui ouvre une session, puis on envoie vers l'écran où choisir le nouveau
 * mot de passe. Le jeton ne sert qu'une fois.
 *
 * Un lien périmé ou déjà consommé ne doit pas afficher une erreur technique à
 * un parent : on renvoie vers la demande, avec un message lisible et une
 * invitation à en redemander un.
 */
export const dynamic = "force-dynamic";

export async function GET(requete: Request) {
  const url = new URL(requete.url);
  const tokenHash = url.searchParams.get("token_hash");

  if (!tokenHash) {
    return NextResponse.redirect(new URL("/mot-de-passe-oublie?lien=invalide", url));
  }

  const db = await createClient();
  const { data, error } = await db.auth.verifyOtp({
    type: "recovery",
    token_hash: tokenHash,
  });

  if (error || !data.user) {
    return NextResponse.redirect(new URL("/mot-de-passe-oublie?lien=expire", url));
  }

  return NextResponse.redirect(new URL("/nouveau-mot-de-passe", url));
}
