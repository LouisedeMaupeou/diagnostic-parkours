"use client";

import { useActionState } from "react";

import {
  poserMotDePasse,
  type EtatNouveau,
} from "@/app/nouveau-mot-de-passe/actions";

const CHAMP =
  "w-full rounded-xl border-2 border-ligne bg-white px-4 py-3 text-base text-encre outline-none focus:border-primaire";

export function FormulaireNouveauMotDePasse() {
  const [etat, action, enCours] = useActionState<EtatNouveau, FormData>(
    poserMotDePasse,
    null,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <label>
        <span className="mb-1 block text-sm font-bold text-encre">
          Nouveau mot de passe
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
          Au moins 8 caractères.
        </span>
      </label>

      <label>
        <span className="mb-1 block text-sm font-bold text-encre">
          Répétez-le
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

      {etat?.erreur && (
        <p role="alert" className="text-sm font-bold text-negatif">
          {etat.erreur}
        </p>
      )}

      <button
        type="submit"
        disabled={enCours}
        className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white shadow-[0_6px_18px_rgba(37,99,235,.28)] transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
      >
        {enCours ? "Enregistrement…" : "Enregistrer le mot de passe"}
      </button>
    </form>
  );
}
