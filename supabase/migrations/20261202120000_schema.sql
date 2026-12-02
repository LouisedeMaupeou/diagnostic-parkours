-- =============================================================================
-- Diagnostic Parkours — schéma complet (specs v1.0, §4, §6, §8, §12)
-- =============================================================================
-- Écarts assumés par rapport aux specs, documentés ici :
--
--  * §8 décrivait `invitations.passation_id` *et* `passations.invitation_id`.
--    Une seule des deux colonnes est créée (`passations.invitation_id`, unique).
--    Deux clés étrangères croisées auraient été deux vérités à tenir d'accord,
--    et auraient rendu toute insertion dépendante de l'ordre.
--
--  * §4.4 demandait un statut de diagnostic « dérivé, pas écrit à la main ».
--    Plutôt qu'un trigger qui remonterait questions -> parties -> diagnostics
--    (trois niveaux, autant d'occasions de se tromper, et le SQL n'est couvert
--    par aucun test local), la dérivation est portée par la vue
--    `diagnostics_jouables` : `publie` reste l'intention de l'administrateur,
--    la vue ajoute la condition « aucune question en relecture ». Le contenu
--    jouable ne se lit que par cette vue.
--
--  * Les mots de passe ne figurent pas ici : Supabase Auth (auth.users) les
--    détient hashés. `profils` porte l'identité applicative et le rôle.
-- =============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.type_question     as enum ('choix_unique', 'choix_multiple', 'saisie_courte', 'ordre', 'texte_libre');
create type public.type_saisie       as enum ('nombre', 'texte', 'fraction', 'libre');
create type public.statut_question   as enum ('a_verifier', 'publie');
create type public.niveau_maitrise   as enum ('non_maitrise', 'a_consolider', 'maitrise');
create type public.origine_passation as enum ('lien', 'libre');
create type public.statut_passation  as enum ('en_cours', 'soumise', 'abandonnee');
create type public.role_profil       as enum ('famille', 'professeur', 'admin');

-- ---------------------------------------------------------------------------
-- Référentiels (§3)
-- Dupliqués dans src/lib/referentiel.ts pour dessiner l'accueil sans requête ;
-- un voyant de /health compare les deux côtés.
-- ---------------------------------------------------------------------------
create table public.matieres (
  code    text primary key,
  libelle text not null,
  ordre   int  not null
);

create table public.niveaux (
  code         text primary key,
  libelle      text not null,
  libelle_long text not null,
  ordre        int  not null unique
);

-- ---------------------------------------------------------------------------
-- Contenu d'un diagnostic (§4.1)
-- ---------------------------------------------------------------------------
create table public.diagnostics (
  id                   uuid primary key default gen_random_uuid(),
  matiere              text not null references public.matieres (code),
  niveau               text not null references public.niveaux (code),
  version              int  not null default 1,
  titre                text not null,
  duree_indicative_min int  not null check (duree_indicative_min between 5 and 180),
  consigne_generale    text not null,
  materiel             text,
  publie               boolean not null default false,
  cree_le              timestamptz not null default now(),
  unique (matiere, niveau, version)
);

-- La grille de synthèse du corrigé : une ligne par compétence évaluée (§7.1).
create table public.competences (
  id            uuid primary key default gen_random_uuid(),
  diagnostic_id uuid not null references public.diagnostics (id) on delete cascade,
  domaine       text not null,
  libelle       text not null,
  -- L'objectif de travail rédigé, réutilisé tel quel dans les cinq grands
  -- objectifs (§7.3).
  objectif      text not null,
  -- Le chapitre à revoir ; sert à dédoublonner les objectifs.
  chapitre      text not null,
  ordre         int  not null,
  unique (diagnostic_id, ordre)
);

create table public.parties (
  id            uuid primary key default gen_random_uuid(),
  diagnostic_id uuid not null references public.diagnostics (id) on delete cascade,
  ordre         int  not null,
  titre         text not null,
  duree_min     int,
  consigne      text,
  -- Le texte à lire d'une partie de compréhension écrite, affiché au-dessus
  -- des questions et consultable pendant toute la partie (§4.1).
  titre_support text,
  texte_support text,
  unique (diagnostic_id, ordre)
);

create table public.questions (
  id                 uuid primary key default gen_random_uuid(),
  partie_id          uuid not null references public.parties (id) on delete cascade,
  ordre              int  not null,
  -- Le numéro tel qu'il figure au sujet papier (« 1 », « Défi »).
  numero_affiche     text not null,
  -- Clé d'idempotence de l'import (§4.3), unique dans la partie.
  numero_externe     text not null,
  -- Le sous-titre du sujet (« A. Les classes grammaticales »), facultatif.
  section            text,
  type               public.type_question not null,
  enonce             text not null,
  points             numeric(5,2) not null default 1 check (points >= 0),
  est_defi           boolean not null default false,
  -- La correction personnalisée, montrée après la soumission seulement (§4.2).
  explication        text,
  -- La confusion la plus fréquente derrière une mauvaise réponse ; montrée à
  -- l'élève seulement s'il a commis cette erreur-là (§7.2).
  erreur_revelatrice text,
  statut             public.statut_question not null default 'a_verifier',
  unique (partie_id, ordre),
  unique (partie_id, numero_externe)
);

create table public.options (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.questions (id) on delete cascade,
  lettre       text not null,
  libelle      text not null,
  est_correcte boolean not null default false,
  ordre        int  not null,
  unique (question_id, lettre),
  unique (question_id, ordre)
);

-- Les zones de saisie d'une question à réponse écrite. Une question peut en
-- porter plusieurs, chacune notée indépendamment (§5.3).
create table public.champs (
  id                 uuid primary key default gen_random_uuid(),
  question_id        uuid not null references public.questions (id) on delete cascade,
  ordre              int  not null,
  libelle            text,
  type_saisie        public.type_saisie not null,
  -- Variantes acceptées, déjà sous forme normalisée côté application (§5.3).
  -- Vide pour type_saisie = 'libre' : une rédaction n'est pas notée (§5.6).
  reponses_acceptees text[] not null default '{}',
  points             numeric(5,2) not null default 1 check (points >= 0),
  unite              text,
  unique (question_id, ordre),
  constraint champ_libre_sans_corrige check (
    type_saisie <> 'libre' or cardinality(reponses_acceptees) = 0
  ),
  constraint champ_note_a_un_corrige check (
    type_saisie = 'libre' or cardinality(reponses_acceptees) > 0
  )
);

-- Les étiquettes d'une question de rangement (§5.4).
create table public.elements_ordre (
  id                uuid primary key default gen_random_uuid(),
  question_id       uuid not null references public.questions (id) on delete cascade,
  libelle           text not null,
  position_attendue int  not null check (position_attendue > 0),
  unique (question_id, position_attendue)
);

create table public.questions_competences (
  question_id   uuid not null references public.questions (id) on delete cascade,
  competence_id uuid not null references public.competences (id) on delete cascade,
  poids         numeric(4,2) not null default 1 check (poids > 0),
  primary key (question_id, competence_id)
);

-- Le contenu réellement jouable (§4.4). Toute requête de contenu public doit
-- passer par cette vue : `publie` seul ne suffit pas, une question en
-- relecture rend le diagnostic incomplet.
-- `security_invoker` : sans cette option, une vue s'exécute avec les droits de
-- son propriétaire et contournerait la RLS des tables qu'elle lit. Une vue ne
-- doit jamais être une porte de sortie du corrigé (§4.2).
create view public.diagnostics_jouables
with (security_invoker = true) as
  select d.*
  from public.diagnostics d
  where d.publie
    and exists (
      select 1 from public.parties p where p.diagnostic_id = d.id
    )
    and not exists (
      select 1
      from public.parties p
      join public.questions q on q.partie_id = p.id
      where p.diagnostic_id = d.id
        and q.statut <> 'publie'
    );

-- ---------------------------------------------------------------------------
-- Comptes et rôles (§12)
-- ---------------------------------------------------------------------------
create table public.profils (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  role          public.role_profil not null default 'famille',
  parent_prenom text,
  parent_nom    text,
  telephone     text,
  -- Double opt-in : la confirmation est exigée pour toute reconnexion, pas
  -- pour voir le bilan du diagnostic qui vient d'être passé (§9.4).
  confirme_le   timestamptz,
  cree_le       timestamptz not null default now()
);

create table public.eleves (
  id            uuid primary key default gen_random_uuid(),
  profil_id     uuid not null references public.profils (user_id) on delete cascade,
  prenom        text not null,
  nom           text not null,
  niveau        text references public.niveaux (code),
  etablissement text,
  cree_le       timestamptz not null default now()
);

create index eleves_profil_idx on public.eleves (profil_id);
-- Recherche professeur par prénom ou nom (§10), insensible à la casse.
-- L'insensibilité aux accents n'est pas indexée ici : `unaccent()` est STABLE
-- et non IMMUTABLE, donc inutilisable dans un index sans une fonction
-- enveloppe qui mentirait au planificateur. Elle sera traitée côté
-- application à l'étape 7, où la recherche est livrée.
create index eleves_recherche_idx on public.eleves (
  lower(prenom), lower(nom)
);

-- La liste blanche des administrateurs (§11). Le rôle lui-même vit dans
-- `profils` ; cette table dit qui a le droit de l'obtenir, et sert de
-- garde-fou au script de création d'un compte administrateur.
create table public.administrateurs_autorises (
  email     text primary key check (email = lower(email)),
  ajoute_le timestamptz not null default now()
);

insert into public.administrateurs_autorises (email)
values ('stages@parkours.fr');

-- Chaque consultation d'un bilan par un professeur ou un administrateur est
-- journalisée : ce sont des données d'enfants (§10).
create table public.journal_consultations (
  id            bigserial primary key,
  user_id       uuid references auth.users (id) on delete set null,
  passation_id  uuid not null,
  consulte_le   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Campagnes et invitations (§8)
-- ---------------------------------------------------------------------------
create table public.campagnes (
  id       uuid primary key default gen_random_uuid(),
  libelle  text not null,
  cree_par uuid references auth.users (id) on delete set null,
  cree_le  timestamptz not null default now()
);

create table public.invitations (
  id                 uuid primary key default gen_random_uuid(),
  campagne_id        uuid references public.campagnes (id) on delete cascade,
  email              text not null check (email = lower(email)),
  nom_destinataire   text,
  eleve_prenom       text,
  eleve_nom          text,
  matiere            text not null references public.matieres (code),
  niveau             text not null references public.niveaux (code),
  -- Seule l'empreinte du jeton est conservée : un dump de la base ne doit pas
  -- donner accès aux bilans (§8.2, §13).
  jeton_hache        text not null unique,
  cree_le            timestamptz not null default now(),
  envoye_le          timestamptz,
  expire_le          timestamptz,
  nb_relances        int not null default 0,
  derniere_relance_le timestamptz
);

create index invitations_campagne_idx on public.invitations (campagne_id);
create index invitations_email_idx on public.invitations (email);

-- ---------------------------------------------------------------------------
-- Passations (§6.4)
-- ---------------------------------------------------------------------------
create table public.passations (
  id                   uuid primary key default gen_random_uuid(),
  diagnostic_id        uuid not null references public.diagnostics (id),
  origine              public.origine_passation not null,
  -- Parcours « lien » : l'invitation d'où vient la passation. Unique — un lien
  -- ne permet qu'une passation (§8.5).
  invitation_id        uuid unique references public.invitations (id) on delete set null,
  -- Parcours « libre » : le compte créé en fin de diagnostic (§9.3), nul tant
  -- qu'il n'existe pas.
  compte_id            uuid references public.profils (user_id) on delete set null,
  eleve_id             uuid references public.eleves (id) on delete set null,
  eleve_prenom         text not null,
  eleve_nom            text not null,
  classe               text,
  etablissement        text,
  -- Repère technique du navigateur, pour reprendre un diagnostic interrompu
  -- avant toute création de compte (§6.3). Empreinte, jamais la valeur.
  jeton_navigateur     text,
  commencee_le         timestamptz not null default now(),
  derniere_activite_le timestamptz not null default now(),
  soumise_le           timestamptz,
  secondes_passees     int not null default 0 check (secondes_passees >= 0),
  score                numeric(6,2),
  score_max            numeric(6,2),
  score_defi           numeric(6,2),
  score_defi_max       numeric(6,2),
  statut               public.statut_passation not null default 'en_cours',
  -- Une passation soumise porte toujours sa date et son score : c'est ce qui
  -- rend le bilan reproductible (§6.4).
  constraint passation_soumise_complete check (
    statut <> 'soumise'
    or (soumise_le is not null and score is not null and score_max is not null)
  ),
  -- Le parcours dit où chercher le rattachement : un lien a une invitation,
  -- une passation libre n'en a pas.
  constraint passation_origine_coherente check (
    (origine = 'lien' and invitation_id is not null)
    or (origine = 'libre' and invitation_id is null)
  )
);

create index passations_diagnostic_idx on public.passations (diagnostic_id);
create index passations_compte_idx on public.passations (compte_id);
create index passations_eleve_idx on public.passations (eleve_id);
create index passations_recherche_idx on public.passations (
  lower(eleve_prenom), lower(eleve_nom)
);
create index passations_navigateur_idx on public.passations (jeton_navigateur)
  where jeton_navigateur is not null;

alter table public.journal_consultations
  add constraint journal_passation_fk
  foreign key (passation_id) references public.passations (id) on delete cascade;

create table public.reponses (
  id             uuid primary key default gen_random_uuid(),
  passation_id   uuid not null references public.passations (id) on delete cascade,
  question_id    uuid not null references public.questions (id) on delete cascade,
  -- Renseigné pour une question à plusieurs zones de saisie (§5.3) ; nul pour
  -- un choix ou un rangement, qui n'ont qu'une réponse.
  champ_id       uuid references public.champs (id) on delete cascade,
  valeur         jsonb not null,
  correcte       boolean,
  points_obtenus numeric(5,2),
  repondue_le    timestamptz not null default now(),
  -- `nulls not distinct` : sans cela, deux lignes de même question avec
  -- champ_id nul seraient considérées distinctes et le doublon passerait.
  unique nulls not distinct (passation_id, question_id, champ_id)
);

create index reponses_passation_idx on public.reponses (passation_id);

-- Résultats figés à la soumission (§6.4) : une correction du corrigé ne doit
-- pas réécrire, six mois plus tard, le bilan déjà envoyé à une famille.
create table public.resultats_competences (
  passation_id    uuid not null references public.passations (id) on delete cascade,
  competence_id   uuid not null references public.competences (id) on delete cascade,
  points          numeric(6,2) not null,
  points_max      numeric(6,2) not null check (points_max > 0),
  niveau_maitrise public.niveau_maitrise not null,
  primary key (passation_id, competence_id)
);

create table public.objectifs (
  passation_id  uuid not null references public.passations (id) on delete cascade,
  rang          int  not null check (rang between 1 and 5),
  competence_id uuid references public.competences (id) on delete set null,
  intitule      text not null,
  pourquoi      text,
  primary key (passation_id, rang)
);
