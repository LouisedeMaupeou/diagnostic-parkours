"use client";

import { useActionState } from "react";

import {
  creerCompte,
  type EtatCompte,
} from "@/app/passation/[id]/compte/actions";

const CHAMP =
  "w-full rounded-xl border-2 border-ligne bg-white px-4 py-3 text-base text-encre outline-none focus:border-primaire";
const ETIQUETTE = "mb-1 block text-sm font-bold text-encre";

/**
 * Création du compte parent en fin de diagnostic (§9.3).
 *
 * On ne demande que ce que le bilan exige, et le prénom, le nom et la classe
 * de l'enfant arrivent pré-remplis depuis la passation : la famille vient de
 * travailler trente minutes, ce n'est pas le moment de lui faire remplir un
 * dossier.
 */
export function FormulaireCompte({
  passationId,
  elevePrenom,
  eleveNom,
  classe,
}: {
  passationId: string;
  elevePrenom: string;
  eleveNom: string;
  classe: string;
}) {
  const [etat, action, enCours] = useActionState<EtatCompte, FormData>(
    creerCompte,
    null,
  );

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="passationId" value={passationId} />

      <fieldset className="rounded-carte border-2 border-ligne bg-white/80 p-5">
        <legend className="px-2 text-sm font-extrabold tracking-wide text-primaire uppercase">
          Vous, le parent
        </legend>

        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <label>
            <span className={ETIQUETTE}>Votre prénom</span>
            <input name="parentPrenom" required minLength={2} autoComplete="given-name" className={CHAMP} />
          </label>
          <label>
            <span className={ETIQUETTE}>Votre nom</span>
            <input name="parentNom" required minLength={2} autoComplete="family-name" className={CHAMP} />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className={ETIQUETTE}>Votre adresse email</span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className={CHAMP}
            />
          </label>
          <label>
            <span className={ETIQUETTE}>Mot de passe</span>
            <input
              name="motDePasse"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className={CHAMP}
            />
            <span className="mt-1 block text-xs text-texte">
              Au moins 8 caractères.
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset className="rounded-carte border-2 border-ligne bg-white/80 p-5">
        <legend className="px-2 text-sm font-extrabold tracking-wide text-primaire uppercase">
          Votre enfant
        </legend>

        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <label>
            <span className={ETIQUETTE}>Prénom</span>
            <input
              name="elevePrenom"
              required
              minLength={2}
              defaultValue={elevePrenom}
              className={CHAMP}
            />
          </label>
          <label>
            <span className={ETIQUETTE}>Nom</span>
            <input
              name="eleveNom"
              required
              minLength={2}
              defaultValue={eleveNom}
              className={CHAMP}
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className={ETIQUETTE}>Classe</span>
            <input name="classe" required defaultValue={classe} className={CHAMP} />
          </label>
          <label>
            <span className={ETIQUETTE}>
              Établissement{" "}
              <span className="font-normal text-texte">(facultatif)</span>
            </span>
            <input name="etablissement" maxLength={160} className={CHAMP} />
          </label>
        </div>
      </fieldset>

      {etat?.erreur && (
        <p role="alert" className="text-sm font-bold text-negatif">
          {etat.erreur}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={enCours}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white shadow-[0_6px_18px_rgba(37,99,235,.28)] transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
        >
          {enCours ? "Création du compte…" : "Créer mon compte et voir le bilan"}
        </button>
        <p className="mt-3 max-w-[60ch] text-xs text-texte">
          En créant ce compte, vous déclarez être le parent ou le représentant
          légal de cet enfant. Nous ne collectons que ce que le bilan exige — ni
          date de naissance, ni adresse. Voir la{" "}
          <a href="/confidentialite" className="underline">
            politique de confidentialité
          </a>
          .
        </p>
      </div>
    </form>
  );
}
