-- =============================================================================
-- Diagnostic Parkours — référentiels des matières et des niveaux (specs §3)
-- =============================================================================
-- Ces huit niveaux et ces deux matières sont aussi écrits dans
-- src/lib/referentiel.ts, qui dessine l'accueil sans requête (le rôle `anon`
-- ne lit aucune table, §12). Un voyant de /health compare les deux listes :
-- toute modification se fait des deux côtés, avec les mêmes codes.
-- =============================================================================

insert into public.matieres (code, libelle, ordre) values
  ('mathematiques', 'Mathématiques', 1),
  ('francais',      'Français',      2)
on conflict (code) do update
  set libelle = excluded.libelle,
      ordre   = excluded.ordre;

insert into public.niveaux (code, libelle, libelle_long, ordre) values
  ('cm2',       'CM2',       'Entrée en CM2',       1),
  ('6e',        '6ème',      'Entrée en 6ème',      2),
  ('5e',        '5ème',      'Entrée en 5ème',      3),
  ('4e',        '4ème',      'Entrée en 4ème',      4),
  ('3e',        '3ème',      'Entrée en 3ème',      5),
  ('2nde',      '2nde',      'Entrée en 2nde',      6),
  ('1ere',      '1ère',      'Entrée en 1ère',      7),
  ('terminale', 'Terminale', 'Entrée en Terminale', 8)
on conflict (code) do update
  set libelle      = excluded.libelle,
      libelle_long = excluded.libelle_long,
      ordre        = excluded.ordre;
