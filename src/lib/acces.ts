import "server-only";

import { createClient } from "@/lib/supabase/server";

export type RoleProfil = "famille" | "professeur" | "admin";

type ClientSession = Awaited<ReturnType<typeof createClient>>;

/**
 * Rôle de l'utilisateur connecté, lu dans `profils` (§12).
 *
 * Le rôle n'est jamais lu dans les métadonnées du jeton : celles-ci sont
 * écrites à l'inscription et on ne doit pas pouvoir devenir professeur en
 * s'inscrivant. La politique RLS de `profils` n'autorise la lecture que de sa
 * propre ligne.
 *
 * `client` sert au seul cas où la session vient d'être ouverte dans la requête
 * en cours (l'action de connexion) : le client qui a signé détient déjà le
 * jeton, alors qu'un client neuf devrait relire un cookie à peine posé.
 */
export async function roleCourant(
  client?: ClientSession,
): Promise<RoleProfil | null> {
  const db = client ?? (await createClient());

  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return null;

  const { data } = await db
    .from("profils")
    .select("role, desactive_le")
    .eq("user_id", user.id)
    .maybeSingle();

  // Un compte désactivé n'a plus de rôle (§11.4) : il ne se supprime pas, pour
  // que le journal des consultations garde un nom en face de chaque ligne,
  // mais il n'ouvre plus rien.
  if (data?.desactive_le) return null;

  const role = data?.role;
  return role === "famille" || role === "professeur" || role === "admin"
    ? role
    : null;
}

/** `true` si le compte connecté est désactivé — pour le dire à la connexion. */
export async function compteDesactive(client?: ClientSession) {
  const db = client ?? (await createClient());
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return false;

  const { data } = await db
    .from("profils")
    .select("desactive_le")
    .eq("user_id", user.id)
    .maybeSingle();
  return Boolean(data?.desactive_le);
}

/**
 * Administrateur, au sens du §11 : rôle `admin`, compte actif, **et** adresse
 * inscrite dans `administrateurs_autorises`.
 *
 * La question est posée à la base, pas recalculée ici. `est_admin()` est la
 * fonction dont dépendent déjà la RLS et la recherche du personnel : deux
 * définitions du mot « administrateur », l'une en SQL et l'autre en
 * TypeScript, finiraient tôt ou tard par diverger, et c'est la plus permissive
 * qui ferait loi.
 */
export async function estAdmin(client?: ClientSession) {
  const db = client ?? (await createClient());
  const { data, error } = await db.rpc("est_admin");
  if (error) {
    console.error(`[accès] est_admin : ${error.message}`);
    return false;
  }
  return data === true;
}

/**
 * Le personnel Parkours : professeur ou admin (§10, §11).
 *
 * L'admin a tout ce que le professeur a — la fiche d'un élève lui est donc
 * ouverte sans qu'on lui crée un second compte.
 *
 * Aucune porte dérobée de développement ici, contrairement aux écrans
 * d'infrastructure plus bas : une fiche contient les réponses d'un enfant, et
 * il n'existe pas de circonstance où l'ouvrir à qui n'est pas connecté serait
 * acceptable. Le premier compte se crée avec `npm run definir-role`.
 */
export async function estPersonnel(client?: ClientSession) {
  const db = client ?? (await createClient());
  const { data, error } = await db.rpc("est_personnel");
  if (error) {
    console.error(`[accès] est_personnel : ${error.message}`);
    return false;
  }
  return data === true;
}

/**
 * Accès aux écrans d'administration, `/health` compris (§11).
 *
 * Ces écrans étaient ouverts hors production jusqu'à l'étape 7, faute de
 * compte administrateur à qui les réserver. Ils ne le sont plus : ils
 * envoient des emails à des familles, téléchargent un fichier d'adresses
 * d'enfants et suppriment des passations. Une porte dérobée de développement
 * sur des actions pareilles finit par rester ouverte le jour de la mise en
 * ligne.
 *
 * Le premier administrateur se crée en ligne de commande — son adresse doit
 * déjà figurer dans `administrateurs_autorises` :
 *
 *     npm run definir-role -- stages@parkours.fr admin --creer
 */
export async function accesAdministrationAutorise() {
  return estAdmin();
}

/** @deprecated utiliser `accesAdministrationAutorise`. */
export const acceSanteAutorise = accesAdministrationAutorise;
