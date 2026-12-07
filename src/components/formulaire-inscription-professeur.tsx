"use client";

import { useActionState } from "react";

import {
  activerMonAcces,
  creerMonCompte,
  type EtatInscription,
} from "@/app/professeur/inscription/actions";

const CHAMP =
  "w-full rounded-xl border-2 border-ligne bg-white px-4 py-3 text-base text-encre outline-none focus:border-primaire";

const BOUTON =
  "inline-flex cursor-pointer items-center justify-center rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white shadow-[0_6px_18px_rgba(37,99,235,.28)] transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60";

/**
 * Création du compte professeur depuis son lien d'invitation.
 *
 * L'adresse email est **affichée et non modifiable** : elle vient de
 * l'invitation. Un champ modifiable laisserait choisir pour quel compte on
 * utilise le lien reçu.
 */
export function FormulaireInscriptionProfesseur({
  jeton,
  email,
  prenom,
  nom,
}: {
  jeton: string;
  email: string;
  prenom: string | null;
  nom: string | null;
}) {
  const [etat, action, enCours] = useActionState<EtatInscription, FormData>(
    creerMonCompte,
    null,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="jeton" value={jeton} />

      <p className="rounded-carte border-2 border-ligne bg-fond-doux p-4 text-sm">
        Votre adresse : <b className="text-encre">{email}</b>
        <br />
        <span className="text-texte">
          Elle vient de votre invitation et ne peut pas être changée ici.
        </span>
      </p>

      <div className="flex flex-wrap gap-4">
        <label className="min-w-[180px] flex-1">
          <span className="mb-1 block text-sm font-bold text-encre">Prénom</span>
          <input
            name="prenom"
            required
            defaultValue={prenom ?? ""}
            autoComplete="given-name"
            className={CHAMP}
          />
        </label>
        <label className="min-w-[180px] flex-1">
          <span className="mb-1 block text-sm font-bold text-encre">Nom</span>
          <input
            name="nom"
            required
            defaultValue={nom ?? ""}
            autoComplete="family-name"
            className={CHAMP}
          />
        </label>
      </div>

      <label>
        <span className="mb-1 block text-sm font-bold text-encre">
          Votre mot de passe
        </span>
        <input
          name="motDePasse"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className={CHAMP}
        />
        <span className="mt-1 block text-xs text-texte">
          Huit caractères au minimum. Nous ne le connaîtrons pas.
        </span>
      </label>

      <label>
        <span className="mb-1 block text-sm font-bold text-encre">
          Le même, pour vérifier
        </span>
        <input
          name="confirmation"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className={CHAMP}
        />
      </label>

      {etat && (
        <p role="alert" className="text-sm font-bold text-negatif">
          {etat.erreur}
        </p>
      )}

      <button type="submit" disabled={enCours} className={BOUTON}>
        {enCours ? "Création…" : "Créer mon compte"}
      </button>
    </form>
  );
}

/**
 * Activation de l'accès sur un compte qui existe déjà.
 *
 * La connexion est exigée avant l'activation : c'est la seule façon de savoir
 * que celui qui clique est bien le titulaire de l'adresse, et non quelqu'un
 * qui a mis la main sur son email.
 */
export function FormulaireActivation({
  jeton,
  email,
  connecte,
}: {
  jeton: string;
  email: string;
  connecte: boolean;
}) {
  const [etat, action, enCours] = useActionState<EtatInscription, FormData>(
    activerMonAcces,
    null,
  );

  if (!connecte) {
    return (
      <div className="rounded-carte border-2 border-soleil bg-soleil/10 p-5">
        <p className="mb-2 font-extrabold text-encre">
          Un compte existe déjà avec l&apos;adresse {email}.
        </p>
        <p className="mb-4 text-sm">
          Connectez-vous avec votre mot de passe habituel, puis réouvrez ce
          lien : votre accès enseignant sera activé sur ce compte, sans en créer
          un second.
        </p>
        <a href="/connexion" className={BOUTON}>
          Me connecter
        </a>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="jeton" value={jeton} />
      <p className="rounded-carte border-2 border-ligne bg-fond-doux p-4 text-sm">
        Vous êtes connecté. L&apos;activation ajoute l&apos;accès enseignant à
        votre compte <b className="text-encre">{email}</b> : votre mot de passe
        ne change pas.
      </p>

      {etat && (
        <p role="alert" className="text-sm font-bold text-negatif">
          {etat.erreur}
        </p>
      )}

      <button type="submit" disabled={enCours} className={BOUTON}>
        {enCours ? "Activation…" : "Activer mon accès enseignant"}
      </button>
    </form>
  );
}
