/**
 * Les codes d'erreur d'une requête sur une table ou une colonne que la base ne
 * connaît pas encore : migration pas encore appliquée.
 *
 * Postgres répond 42P01 (table) ou 42703 (colonne) ; PostgREST, qui garde un
 * cache du schéma, répond PGRST200, PGRST204 ou PGRST205 avant même de
 * transmettre la requête.
 *
 * Sert à une seule chose : qu'un déploiement du code arrivé **avant** sa
 * migration dégrade une nouveauté au lieu de casser un écran existant. Toute
 * autre erreur doit remonter.
 */
const SCHEMA_INCONNU = new Set(["42P01", "42703", "PGRST200", "PGRST204", "PGRST205"]);

export function schemaPasEncoreMigre(erreur: { code?: string } | null): boolean {
  return Boolean(erreur?.code && SCHEMA_INCONNU.has(erreur.code));
}
