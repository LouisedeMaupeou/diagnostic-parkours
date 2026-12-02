"use client";

import { useActionState } from "react";

import { seConnecter, type EtatConnexion } from "@/app/connexion/actions";

const CHAMP =
  "w-full rounded-xl border-2 border-ligne bg-white px-4 py-3 text-base text-encre outline-none focus:border-primaire";

export function FormulaireConnexion() {
  const [etat, action, enCours] = useActionState<EtatConnexion, FormData>(
    seConnecter,
    null,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <label>
        <span className="mb-1 block text-sm font-bold text-encre">
          Adresse email
        </span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={CHAMP}
        />
      </label>

      <label>
        <span className="mb-1 block text-sm font-bold text-encre">
          Mot de passe
        </span>
        <input
          name="motDePasse"
          type="password"
          required
          autoComplete="current-password"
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
        {enCours ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}
