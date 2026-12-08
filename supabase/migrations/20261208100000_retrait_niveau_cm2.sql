-- =============================================================================
-- Diagnostic Parkours — retrait du niveau « entrée en CM2 » (specs §3)
-- =============================================================================
-- Le CM2 n'est plus proposé : la plateforme couvre l'entrée en 6ème jusqu'à
-- l'entrée en Terminale. Le niveau est retiré du référentiel, ici et dans
-- src/lib/referentiel.ts — la duplication est voulue, et le voyant de /health
-- comme `npm run verifier-base` comparent les deux listes.
--
-- La migration `referentiels` du 02/12/2026 insérait la ligne `cm2` ; elle est
-- déjà poussée et ne se modifie pas : c'est cette migration-ci qui la retire.
--
-- Garde-fou : si une ligne de la base désigne encore le CM2 (un diagnostic, un
-- élève, une invitation), on s'arrête avec un message qui dit laquelle, au
-- lieu de laisser une erreur de clé étrangère anonyme — et surtout sans rien
-- supprimer en cascade. Aucune de ces tables ne doit perdre de ligne ici.
-- =============================================================================

do $fonction$
declare
  n_diagnostics int;
  n_eleves      int;
  n_invitations int;
begin
  select count(*) into n_diagnostics from public.diagnostics where niveau = 'cm2';
  select count(*) into n_eleves      from public.eleves      where niveau = 'cm2';
  select count(*) into n_invitations from public.invitations where niveau = 'cm2';

  if n_diagnostics + n_eleves + n_invitations > 0 then
    raise exception
      'Le niveau cm2 est encore utilisé : % diagnostic(s), % élève(s), % invitation(s). Rien n''a été retiré.',
      n_diagnostics, n_eleves, n_invitations;
  end if;
end
$fonction$;

delete from public.niveaux where code = 'cm2';
