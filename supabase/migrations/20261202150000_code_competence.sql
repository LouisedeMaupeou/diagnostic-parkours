-- =============================================================================
-- Une clé stable pour les compétences (specs §4.1, §4.3)
-- =============================================================================
-- Les compétences étaient identifiées par (diagnostic_id, ordre). L'ordre est
-- une position d'affichage : insérer une compétence au milieu de la grille
-- décale toutes les suivantes, et un import idempotent écrirait alors le
-- libellé d'une compétence sur une autre. Les bilans déjà figés
-- (`resultats_competences`, `objectifs`) pointent vers ces lignes : ils se
-- mettraient à raconter autre chose que ce qui a été envoyé à la famille.
--
-- `code` est donc la clé métier, stable, écrite dans le fichier de contenu
-- (« nb-comparer-ranger »). `ordre` ne sert plus qu'à l'affichage.

alter table public.competences
  add column code text not null default '';

-- Le `default` n'existe que pour traverser l'ajout de la colonne sur une table
-- éventuellement peuplée ; il ne doit pas survivre, sinon un import fautif
-- pourrait créer une compétence sans code.
alter table public.competences
  alter column code drop default;

alter table public.competences
  add constraint competences_diagnostic_code_key unique (diagnostic_id, code);

comment on column public.competences.code is
  'Clé métier stable de la compétence dans son diagnostic (ex. nb-comparer-ranger). Sert de clé d''idempotence à l''import ; ne jamais la réutiliser pour une autre compétence.';
