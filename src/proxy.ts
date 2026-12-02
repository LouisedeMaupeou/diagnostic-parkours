import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Rafraîchissement de la session à chaque requête.
 *
 * Les jetons Supabase expirent au bout d'une heure. Sans ce passage, un parent
 * connecté se retrouverait déconnecté en cours de lecture, et les Server
 * Components ne peuvent pas écrire de cookie pour le rattraper. Le middleware
 * est le seul endroit qui le peut.
 *
 * Next 16 a renommé la convention « middleware » en « proxy » ; le nom dit
 * mieux ce que fait ce fichier.
 *
 * Il ne décide d'aucun droit d'accès : ce sont les pages qui vérifient, et la
 * RLS qui tranche. Un middleware qui garderait les routes donnerait
 * l'illusion d'une sécurité qu'il n'a pas.
 */
export default async function proxy(requete: NextRequest) {
  let reponse = NextResponse.next({ request: requete });

  const db = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return requete.cookies.getAll();
        },
        setAll(cookiesAPoser) {
          cookiesAPoser.forEach(({ name, value }) =>
            requete.cookies.set(name, value),
          );
          reponse = NextResponse.next({ request: requete });
          cookiesAPoser.forEach(({ name, value, options }) =>
            reponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  await db.auth.getUser();

  return reponse;
}

export const config = {
  matcher: [
    /*
     * Toutes les routes sauf les fichiers statiques et les images : rafraîchir
     * une session pour servir une police ou un favicon ne sert à rien et
     * coûte un appel réseau par ressource.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)",
  ],
};
