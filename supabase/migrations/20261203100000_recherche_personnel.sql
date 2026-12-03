-- =============================================================================
-- Recherche d'un élève par le personnel (specs §10) — étape 7
-- =============================================================================
-- Le professeur cherche un enfant par son prénom **ou** son nom, sans se
-- soucier de la casse ni des accents. « lea », « Léa », « LEA » doivent tous
-- trouver Léa : un professeur qui a entendu un prénom sans le voir écrit ne
-- peut pas deviner où sont les accents.
--
-- Pourquoi une fonction SQL et pas une requête PostgREST :
--
--  1. l'insensibilité aux accents demande `unaccent()`, qui n'existe pas dans
--     le langage de filtres de PostgREST ;
--  2. la recherche doit aussi porter sur l'email du parent, qui vit dans
--     `auth.users` (parcours libre) ou dans `invitations` (parcours lien) —
--     deux tables qu'aucun rôle public ne peut lire, et à juste titre ;
--  3. une seule porte, donc un seul endroit où vérifier le droit d'entrer.
--
-- SECURITY DEFINER avec `est_personnel()` en première condition du `where` :
-- la fonction est fermée par défaut et ne rend rien à un parent qui l'appelle.
-- Son `search_path` est figé, sans quoi une fonction DEFINER devient un vecteur
-- d'élévation de privilèges.
-- =============================================================================

-- Supabase installe ses extensions dans le schéma `extensions`, hors du
-- `search_path` par défaut : la fonction le nomme explicitement.
create extension if not exists unaccent with schema extensions;

-- Un terme vide n'est pas une erreur : il renvoie les dernières passations.
-- C'est ce que l'écran affiche avant toute frappe, et c'est utile — un
-- professeur qui reçoit une classe cherche souvent « le diagnostic de ce
-- matin » plutôt qu'un nom précis.
create or replace function public.rechercher_passations(
  terme  text,
  limite int default 40
)
returns table (
  passation_id     uuid,
  eleve_id         uuid,
  eleve_prenom     text,
  eleve_nom        text,
  classe           text,
  etablissement    text,
  email_parent     text,
  diagnostic_titre text,
  matiere          text,
  niveau           text,
  statut           text,
  commencee_le     timestamptz,
  soumise_le       timestamptz,
  score            numeric,
  score_max        numeric,
  nb_objectifs     bigint
)
language sql
stable
security definer
set search_path = public, extensions
as $fonction$
  select
    pa.id,
    pa.eleve_id,
    pa.eleve_prenom,
    pa.eleve_nom,
    pa.classe,
    coalesce(pa.etablissement, el.etablissement),
    coalesce(inv.email, u.email::text),
    d.titre,
    d.matiere,
    d.niveau,
    pa.statut::text,
    pa.commencee_le,
    pa.soumise_le,
    pa.score,
    pa.score_max,
    (select count(*) from public.objectifs o where o.passation_id = pa.id)
  from public.passations pa
  join public.diagnostics d on d.id = pa.diagnostic_id
  left join public.eleves el on el.id = pa.eleve_id
  left join public.invitations inv on inv.id = pa.invitation_id
  left join auth.users u on u.id = pa.compte_id
  where public.est_personnel()
    and (
      btrim(coalesce(terme, '')) = ''
      or lower(unaccent(pa.eleve_prenom))
           like '%' || lower(unaccent(btrim(terme))) || '%'
      or lower(unaccent(pa.eleve_nom))
           like '%' || lower(unaccent(btrim(terme))) || '%'
      or lower(unaccent(coalesce(pa.etablissement, el.etablissement, '')))
           like '%' || lower(unaccent(btrim(terme))) || '%'
      or lower(coalesce(inv.email, u.email::text, ''))
           like '%' || lower(btrim(terme)) || '%'
    )
  -- « triés par date de passation décroissante » (§10) : une passation en
  -- cours n'a pas de date de soumission, elle se trie sur son début plutôt
  -- que de tomber en fin de liste.
  order by coalesce(pa.soumise_le, pa.commencee_le) desc
  limit greatest(1, least(coalesce(limite, 40), 200));
$fonction$;

-- Les privilèges par défaut du schéma sont inversés (migration `rls`) : une
-- fonction neuve n'est exécutable par personne. On ouvre explicitement, et aux
-- seuls utilisateurs connectés — `anon` n'a rien à chercher ici.
revoke all on function public.rechercher_passations(text, int) from public;
grant execute on function public.rechercher_passations(text, int) to authenticated;

-- `unaccent()` est STABLE et non IMMUTABLE : aucun index ne peut le porter
-- sans une fonction enveloppe qui mentirait au planificateur. La recherche
-- parcourt donc `passations` séquentiellement. À l'échelle du service — de
-- l'ordre de quelques milliers de passations par an — c'est quelques
-- millisecondes. Si cela devait changer, la réponse est une colonne stockée
-- normalisée à l'écriture, pas un index sur une fonction mal déclarée.

comment on function public.rechercher_passations(text, int) is
  'Recherche d''un élève par prénom, nom, établissement ou email du parent '
  '(§10). Réservée aux rôles professeur et admin par est_personnel().';
