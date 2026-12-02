import { createBrowserClient } from "@supabase/ssr";

/**
 * Client Supabase côté navigateur — porte la session du parent, du professeur
 * ou de l'administrateur connecté. Un élève en cours de passation n'est pas
 * authentifié : son contenu et ses réponses passent par des routes serveur
 * (§4.2).
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
