import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Client service_role — contourne la RLS. À n'utiliser que dans du code
 * serveur, pour les cas où la RLS ne peut pas exprimer la règle (§4.2, §12) :
 *
 *  - servir les questions d'une passation en retirant le corrigé
 *    (`est_correcte`, `reponses_acceptees`, explications) ;
 *  - écrire les réponses d'un élève qui n'est pas authentifié ;
 *  - valider le jeton d'un lien de diagnostic, la famille n'étant pas
 *    connectée ;
 *  - lire et écrire le contenu depuis l'administration.
 *
 * L'import de `server-only` fait échouer le build si ce module est tiré dans
 * un bundle client.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY manquante");
  }

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
