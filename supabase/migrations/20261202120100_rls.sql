-- =============================================================================
-- Diagnostic Parkours — politiques de sécurité au niveau ligne (specs §12)
-- =============================================================================
-- Principe directeur, repris d'admissible : **par défaut, personne ne lit
-- rien**. RLS est activée partout, et une table sans politique n'est lisible
-- que par la clé de service (service_role contourne la RLS).
--
-- Conséquence volontaire : tout le contenu — diagnostics, questions, options,
-- réponses attendues — est inaccessible aux rôles `anon` et `authenticated`.
-- Un élève en cours de passation n'est pas authentifié, et le serait-il, il ne
-- doit pas pouvoir lire `options.est_correcte` avec sa propre clé publique
-- (§4.2). Le contenu jouable est servi exclusivement par du code serveur qui
-- retire le corrigé.
--
-- Trois tables seulement portent des politiques : `profils` (sa propre ligne),
-- `eleves` et les trois tables de résultats (ses propres enfants, et la
-- lecture complète pour le personnel).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Fonctions d'aide
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER : la fonction lit `profils` pour le compte du propriétaire,
-- sans quoi la politique de `profils` s'appliquerait à la fonction appelée
-- depuis une politique, et la récursion serait infinie.
-- `search_path` est figé : une fonction SECURITY DEFINER dont le chemin de
-- recherche est modifiable est un vecteur d'élévation de privilèges.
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
      and p.role in ('professeur', 'admin')
  );
$fonction$;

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
    where p.user_id = auth.uid()
      and p.role = 'admin'
  );
$fonction$;

revoke all on function public.est_personnel() from public;
revoke all on function public.est_admin() from public;
grant execute on function public.est_personnel() to authenticated;
grant execute on function public.est_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- RLS activée sur toutes les tables
-- ---------------------------------------------------------------------------
alter table public.matieres                  enable row level security;
alter table public.niveaux                   enable row level security;
alter table public.diagnostics               enable row level security;
alter table public.competences               enable row level security;
alter table public.parties                   enable row level security;
alter table public.questions                 enable row level security;
alter table public.options                   enable row level security;
alter table public.champs                    enable row level security;
alter table public.elements_ordre            enable row level security;
alter table public.questions_competences     enable row level security;
alter table public.profils                   enable row level security;
alter table public.eleves                    enable row level security;
alter table public.administrateurs_autorises enable row level security;
alter table public.journal_consultations     enable row level security;
alter table public.campagnes                 enable row level security;
alter table public.invitations               enable row level security;
alter table public.passations                enable row level security;
alter table public.reponses                  enable row level security;
alter table public.resultats_competences     enable row level security;
alter table public.objectifs                 enable row level security;

-- ---------------------------------------------------------------------------
-- Privilèges : le corrigé n'est pas même exposé en structure
-- ---------------------------------------------------------------------------
-- RLS suffirait à masquer les lignes, mais PostgREST publierait tout de même
-- ces tables dans son schéma ouvert. On retire le privilège lui-même : la
-- table n'existe pas pour ces rôles.
revoke all on table
  public.matieres,
  public.niveaux,
  public.diagnostics,
  public.competences,
  public.parties,
  public.questions,
  public.options,
  public.champs,
  public.elements_ordre,
  public.questions_competences,
  public.administrateurs_autorises,
  public.campagnes,
  public.invitations,
  public.reponses,
  public.journal_consultations
from anon, authenticated;

revoke all on public.diagnostics_jouables from anon, authenticated;

-- Les tables suivantes sont accessibles à un utilisateur connecté, et leurs
-- politiques disent *quelles lignes*. On repart de zéro plutôt que de se fier
-- aux privilèges par défaut du projet Supabase.
revoke all on table
  public.profils,
  public.eleves,
  public.passations,
  public.resultats_competences,
  public.objectifs
from anon, authenticated;

-- `role` n'est volontairement pas dans la liste des colonnes modifiables : un
-- privilège de colonne est le seul outil qui empêche vraiment son titulaire de
-- s'élever, une politique RLS ne sachant pas raisonner colonne par colonne
-- (§12).
grant select, insert on public.profils to authenticated;
grant update (parent_prenom, parent_nom, telephone) on public.profils to authenticated;

grant select, insert, update, delete on public.eleves to authenticated;

grant select on public.passations to authenticated;
grant select on public.resultats_competences to authenticated;
grant select on public.objectifs to authenticated;

-- ---------------------------------------------------------------------------
-- profils : sa propre ligne, et rien d'autre
-- ---------------------------------------------------------------------------
create policy "profil : lire la sienne"
  on public.profils for select
  to authenticated
  using (user_id = auth.uid());

create policy "profil : créer la sienne"
  on public.profils for insert
  to authenticated
  with check (user_id = auth.uid() and role = 'famille');

-- Seules les colonnes d'identité sont modifiables, et c'est le privilège de
-- colonne accordé plus haut qui l'impose : `role` n'y figure pas, donc on ne
-- devient pas professeur en modifiant son propre profil (§12).
create policy "profil : modifier la sienne"
  on public.profils for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- eleves : ses enfants pour une famille, tout en lecture pour le personnel
-- ---------------------------------------------------------------------------
create policy "eleves : la famille gère les siens"
  on public.eleves for all
  to authenticated
  using (profil_id = auth.uid())
  with check (profil_id = auth.uid());

create policy "eleves : le personnel lit tout"
  on public.eleves for select
  to authenticated
  using (public.est_personnel());

-- ---------------------------------------------------------------------------
-- passations et résultats : lecture seule
-- ---------------------------------------------------------------------------
-- Aucune politique d'écriture : une passation est créée et notée par du code
-- serveur, parce que l'élève qui répond n'est pas authentifié (§4.2, §6.4).
create policy "passations : la famille lit les siennes"
  on public.passations for select
  to authenticated
  using (compte_id = auth.uid());

create policy "passations : le personnel lit tout"
  on public.passations for select
  to authenticated
  using (public.est_personnel());

create policy "resultats : la famille lit les siens"
  on public.resultats_competences for select
  to authenticated
  using (
    exists (
      select 1 from public.passations pa
      where pa.id = passation_id and pa.compte_id = auth.uid()
    )
  );

create policy "resultats : le personnel lit tout"
  on public.resultats_competences for select
  to authenticated
  using (public.est_personnel());

create policy "objectifs : la famille lit les siens"
  on public.objectifs for select
  to authenticated
  using (
    exists (
      select 1 from public.passations pa
      where pa.id = passation_id and pa.compte_id = auth.uid()
    )
  );

create policy "objectifs : le personnel lit tout"
  on public.objectifs for select
  to authenticated
  using (public.est_personnel());

-- ---------------------------------------------------------------------------
-- Privilèges par défaut : une table future n'est lisible par personne
-- ---------------------------------------------------------------------------
-- Un projet Supabase accorde par défaut tous les privilèges sur les nouvelles
-- tables de `public` à `anon` et `authenticated`. Une table ajoutée à l'étape 2
-- ou 8 serait donc exposée dès sa création, et il suffirait d'oublier un
-- `revoke` pour publier un corrigé. On inverse le défaut : désormais une
-- nouvelle table n'est accessible à personne, et chaque accès doit être
-- accordé explicitement.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Les tables sans aucune politique, par décision
-- ---------------------------------------------------------------------------
-- matieres, niveaux, diagnostics, competences, parties, questions, options,
-- champs, elements_ordre, questions_competences : le contenu et le corrigé,
-- servis uniquement par du code serveur (§4.2).
--
-- reponses : écrites et relues par le serveur. La famille ne lit pas la table
-- brute, elle lit le bilan — construit, lui, par le serveur, qui seul sait
-- associer une réponse à son corrigé sans le divulguer.
--
-- campagnes, invitations, administrateurs_autorises : administration (§11),
-- par du code serveur. `invitations` porte des empreintes de jetons : aucun
-- rôle public n'a de raison de la voir.
--
-- journal_consultations : écrit par le serveur à chaque consultation d'un
-- bilan par le personnel (§10). Sa relecture est un acte d'audit, qui passe
-- aussi par le serveur.
