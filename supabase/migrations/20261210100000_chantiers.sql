-- =============================================================================
-- Diagnostic Parkours — les chantiers du bilan (specs §4.1, §6.4, §7.3)
-- =============================================================================
-- Les cinq grands objectifs laissent la place, diagnostic par diagnostic, à
-- des chantiers : cinq à sept grands thèmes qui regroupent les compétences.
-- Un chantier porte plusieurs questions, ce qui rend son constat plus fiable
-- qu'une compétence évaluée par une seule question (§7.3).
--
-- Trois ajouts, et rien n'est retiré :
--
--  1. `chantiers`, du contenu au même titre que `competences` : fermée à tous
--     les rôles publics, servie par du code serveur (§4.2) ;
--  2. sur `competences`, le chantier de rattachement et les pages du livret
--     Parkours. Ces pages sont réservées au personnel (§7.3) : la fermeture
--     de la table suffit à les garder hors de portée d'une famille ;
--  3. `resultats_chantiers`, figée à la soumission comme
--     `resultats_competences` (§6.4), avec les mêmes droits de lecture.
--
-- `objectifs` reste en place : les bilans rendus avant les chantiers, et ceux
-- des diagnostics qui n'en ont pas encore, continuent de s'y lire (§7.3 bis).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Les chantiers d'un diagnostic
-- ---------------------------------------------------------------------------
create table public.chantiers (
  id            uuid primary key default gen_random_uuid(),
  diagnostic_id uuid not null references public.diagnostics (id) on delete cascade,
  -- Clé métier stable (« fr-mots-role »), clé d'idempotence de l'import, comme
  -- competences.code. `ordre` n'est qu'une position d'affichage : pas d'unicité
  -- dessus, pour qu'un réordonnancement ne bute pas sur une collision
  -- transitoire au milieu d'un import.
  code          text not null,
  libelle       text not null,
  ordre         int  not null,
  -- Décision pédagogique de Parkours : un chantier prioritaire passe devant
  -- les autres dans le choix des priorités (§7.3).
  prioritaire   boolean not null default false,
  unique (diagnostic_id, code)
);

comment on table public.chantiers is
  'Les grands thèmes du bilan d''un diagnostic (specs §7.3). Contenu : fermé à anon et authenticated.';

-- ---------------------------------------------------------------------------
-- 2. Rattachement des compétences et pages du livret
-- ---------------------------------------------------------------------------
-- Nullable : un diagnostic sans chantiers (les mathématiques au 10/12/2026)
-- garde l'ancien calcul des objectifs. `on delete set null` plutôt que
-- `cascade` : supprimer un chantier ne doit jamais emporter une compétence,
-- vers laquelle pointent des bilans figés.
alter table public.competences
  add column chantier_id uuid references public.chantiers (id) on delete set null;

-- Texte libre (« 30 à 42 ») : la pagination vient d'un humain, et un tuteur la
-- lit telle quelle. Lue à l'affichage, jamais figée (§7.3).
alter table public.competences
  add column livret_pages text;

create index competences_chantier_idx on public.competences (chantier_id);

-- Un chantier et ses compétences appartiennent au même diagnostic. Une clé
-- étrangère seule ne le garantit pas : on pourrait rattacher une compétence de
-- maths à un chantier de français, et le bilan compterait ses points ailleurs.
create function public.verifier_chantier_competence()
returns trigger
language plpgsql
set search_path = ''
as $fonction$
begin
  if new.chantier_id is not null and not exists (
    select 1 from public.chantiers ch
    where ch.id = new.chantier_id and ch.diagnostic_id = new.diagnostic_id
  ) then
    raise exception 'La compétence % et son chantier n''appartiennent pas au même diagnostic.', new.code;
  end if;
  return new;
end
$fonction$;

create trigger competences_chantier_meme_diagnostic
  before insert or update of chantier_id, diagnostic_id on public.competences
  for each row execute function public.verifier_chantier_competence();

revoke all on function public.verifier_chantier_competence() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Résultats par chantier, figés à la soumission (§6.4)
-- ---------------------------------------------------------------------------
create table public.resultats_chantiers (
  passation_id       uuid not null references public.passations (id) on delete cascade,
  chantier_id        uuid not null references public.chantiers (id) on delete cascade,
  points             numeric(6,2) not null,
  points_max         numeric(6,2) not null check (points_max > 0),
  questions_evaluees int not null check (questions_evaluees > 0),
  questions_ratees   int not null,
  statut             text not null check (statut in ('priorite', 'a_surveiller', 'acquis')),
  -- 1 à 3 pour une priorité, nul sinon (§7.3).
  rang               int check (rang between 1 and 3),
  primary key (passation_id, chantier_id),
  check (questions_ratees between 0 and questions_evaluees),
  check ((statut = 'priorite') = (rang is not null))
);

create unique index resultats_chantiers_rang_idx
  on public.resultats_chantiers (passation_id, rang)
  where rang is not null;

-- ---------------------------------------------------------------------------
-- Droits : la même règle que pour les tables existantes (§12)
-- ---------------------------------------------------------------------------
alter table public.chantiers           enable row level security;
alter table public.resultats_chantiers enable row level security;

-- Les privilèges par défaut du schéma refusent déjà tout aux rôles publics
-- (migration rls) ; on le redit, pour ne dépendre d'aucun réglage du projet.
revoke all on table public.chantiers           from anon, authenticated;
revoke all on table public.resultats_chantiers from anon, authenticated;

grant select on public.resultats_chantiers to authenticated;

create policy "resultats_chantiers : la famille lit les siens"
  on public.resultats_chantiers for select
  to authenticated
  using (
    exists (
      select 1 from public.passations pa
      where pa.id = passation_id and pa.compte_id = auth.uid()
    )
  );

create policy "resultats_chantiers : le personnel lit tout"
  on public.resultats_chantiers for select
  to authenticated
  using (public.est_personnel());
