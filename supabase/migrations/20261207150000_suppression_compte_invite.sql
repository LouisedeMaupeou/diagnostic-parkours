-- =============================================================================
-- Une invitation acceptée doit survivre à la suppression de son compte
-- (specs §11.4, §13)
-- =============================================================================
-- La migration précédente posait, sur `invitations_personnel` :
--
--     check ((acceptee_le is null) = (compte_id is null))
--
-- L'intention était juste — une invitation acceptée sans compte, ou un compte
-- sans acceptation, serait un suivi qui mentirait sur l'état réel. Mais la
-- contrainte était **symétrique**, et `compte_id` est une clé étrangère en
-- `on delete set null` : supprimer le compte d'un professeur faisait tenter à
-- Postgres la mise à null de `compte_id` sur une ligne dont `acceptee_le` est
-- renseigné, donc violer la contrainte. La suppression échouait, sur un
-- message que personne ne relie à une invitation :
--
--     23514 : new row for relation "invitations_personnel" violates check
--     constraint "invitation_personnel_acceptee_avec_compte"
--
-- Découvert en vérifiant le parcours : le compte de test ne se supprimait pas.
-- L'application n'a aucun écran qui supprime un compte — elle les désactive
-- (§11.4) — mais le tableau de bord Supabase le fait, et une demande
-- d'effacement (§13) y passe. Une contrainte qui **empêche une suppression**
-- est le pire endroit pour une erreur de ce genre.
--
-- La contrainte devient donc à sens unique : un `compte_id` sans acceptation
-- reste interdit, parce qu'il n'a aucun sens ; une acceptation dont le compte
-- a depuis été supprimé est un fait d'histoire, et le suivi doit pouvoir le
-- dire — « compte créé le 7 décembre », sans compte en face.
-- =============================================================================

alter table public.invitations_personnel
  drop constraint if exists invitation_personnel_acceptee_avec_compte;

alter table public.invitations_personnel
  add constraint invitation_personnel_compte_apres_acceptation
    check (compte_id is null or acceptee_le is not null);

comment on column public.invitations_personnel.compte_id is
  'Le compte né de l''invitation. Mis à null si ce compte est supprimé : acceptee_le, lui, reste (§13).';
