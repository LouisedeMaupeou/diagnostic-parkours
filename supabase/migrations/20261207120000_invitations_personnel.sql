-- =============================================================================
-- Invitations du personnel : un professeur crée son compte lui-même
-- (specs §10, §11.4)
-- =============================================================================
-- Jusqu'ici, un compte professeur naissait d'un mot de passe provisoire tiré
-- dans l'écran d'administration, affiché une fois, puis transmis de vive voix
-- (§11.4). C'est tenable pour trois professeurs ; cela ne l'est plus pour une
-- liste d'établissement, où chaque transmission est une occasion de laisser un
-- mot de passe dans une conversation.
--
-- L'invitation renverse le sens : l'administrateur dépose une liste, chaque
-- professeur reçoit un lien et choisit **lui-même** son mot de passe, qui ne
-- traverse donc jamais ni email ni message.
--
-- ## Ce que cette table ne contient pas
--
-- Ni mot de passe, ni jeton en clair : seule l'empreinte du jeton est
-- conservée, comme pour les invitations de familles (§8.2). Le jeton est
-- dérivé de l'identifiant de la ligne par un HMAC dont la clé vit dans
-- l'environnement du serveur — un dump de la base ne donne donc pas le moyen
-- de fabriquer un accès professeur, qui ouvrirait les dossiers de tous les
-- enfants.
-- =============================================================================

create table public.invitations_personnel (
  id            uuid primary key default gen_random_uuid(),
  email         text not null check (email = lower(email)),
  prenom        text,
  nom           text,
  -- L'établissement est recueilli dès l'invitation, même si l'accès n'en
  -- dépend pas encore (§10 : le professeur lit toutes les passations). Sans
  -- cette colonne, restreindre un jour la lecture à son établissement
  -- demanderait de réinterroger tous les professeurs déjà inscrits.
  etablissement text,

  jeton_hache   text not null unique,

  cree_par      uuid references auth.users (id) on delete set null,
  cree_le       timestamptz not null default now(),
  envoye_le     timestamptz,
  -- Une invitation de professeur ouvre la lecture des réponses de tous les
  -- enfants : elle est bornée plus court que celle d'une famille (60 jours).
  expire_le     timestamptz not null,

  nb_relances         int not null default 0,
  derniere_relance_le timestamptz,

  acceptee_le   timestamptz,
  compte_id     uuid references auth.users (id) on delete set null,
  revoquee_le   timestamptz,

  -- Acceptée sans compte, ou compte sans acceptation : l'un des deux serait
  -- un suivi qui mentirait sur l'état réel de l'invitation.
  constraint invitation_personnel_acceptee_avec_compte
    check ((acceptee_le is null) = (compte_id is null))
);

create index invitations_personnel_email_idx
  on public.invitations_personnel (email);

-- Une seule invitation **vivante** par adresse. La contrainte est ici et pas
-- seulement dans le code : deux imports lancés coup sur coup créeraient deux
-- liens valables pour la même personne, et le premier reçu mourrait sans
-- prévenir le jour où le second serait accepté.
create unique index invitations_personnel_vivante_idx
  on public.invitations_personnel (email)
  where acceptee_le is null and revoquee_le is null;

comment on table public.invitations_personnel is
  'Invitations à créer un compte professeur (§10, §11.4). Jeton dérivé, seule l''empreinte est stockée.';

-- RLS activée, **aucune politique** : la table n'est lisible et modifiable que
-- par la clé de service, donc par du code serveur qui a vérifié `est_admin()`.
-- Une invitation lisible par un compte authentifié serait un chemin vers
-- l'accès professeur pour qui sait lire une empreinte.
alter table public.invitations_personnel enable row level security;
