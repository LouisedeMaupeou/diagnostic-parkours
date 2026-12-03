-- =============================================================================
-- Administration : comptes désactivables, admin adossé à la liste blanche
-- (specs §11, §12) — étape 8
-- =============================================================================

-- Un compte professeur se **désactive**, il ne se supprime pas (§11.4) :
-- `journal_consultations` garde la trace de ce qu'il a consulté, et supprimer
-- le compte effacerait le nom en face de ces consultations. Or le journal
-- existe précisément pour qu'on sache qui a ouvert le dossier d'un enfant.
alter table public.profils
  add column if not exists desactive_le timestamptz;

comment on column public.profils.desactive_le is
  'Compte désactivé : conserve l''historique, ferme l''accès (§11.4).';

-- `desactive_le` n'est volontairement pas ajoutée aux colonnes que son
-- titulaire peut modifier (migration `rls`) : on ne se réactive pas soi-même.

-- ---------------------------------------------------------------------------
-- est_admin : le rôle ne suffit pas, l'adresse doit être sur la liste blanche
-- ---------------------------------------------------------------------------
-- §11 : « réservé aux emails inscrits dans administrateurs_autorises ». La
-- liste était jusqu'ici vérifiée au moment d'accorder le rôle, par le script.
-- Elle l'est maintenant **à chaque requête** : retirer une adresse de la table
-- révoque l'administration à l'instant, sans avoir à retrouver le profil ni à
-- se fier à ce qu'un script a bien fait son travail six mois plus tôt. C'est
-- la différence entre une liste blanche et un souvenir de liste blanche.
create or replace function public.est_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $fonction$
  select exists (
    select 1
    from public.profils p
    join auth.users u on u.id = p.user_id
    where p.user_id = auth.uid()
      and p.role = 'admin'
      and p.desactive_le is null
      and lower(u.email) in (
        select a.email from public.administrateurs_autorises a
      )
  );
$fonction$;

-- ---------------------------------------------------------------------------
-- est_personnel : professeur actif, ou administrateur au sens ci-dessus
-- ---------------------------------------------------------------------------
-- Écrit comme une union plutôt que comme un `role in ('professeur','admin')` :
-- sans cela, un compte `admin` retiré de la liste blanche perdrait
-- l'administration mais garderait l'accès en lecture à tous les dossiers
-- d'enfants, ce qui est exactement ce qu'on voulait lui retirer.
create or replace function public.est_personnel()
returns boolean
language sql
stable
security definer
set search_path = public
as $fonction$
  select exists (
    select 1
    from public.profils p
    where p.user_id = auth.uid()
      and p.role = 'professeur'
      and p.desactive_le is null
  ) or public.est_admin();
$fonction$;

-- Les droits d'exécution sont inchangés (`create or replace` les conserve),
-- mais on les réaffirme : les privilèges par défaut du schéma sont inversés,
-- et une fonction qu'on croirait exécutable ne l'est pas toujours.
revoke all on function public.est_personnel() from public;
revoke all on function public.est_admin() from public;
grant execute on function public.est_personnel() to authenticated;
grant execute on function public.est_admin() to authenticated;
