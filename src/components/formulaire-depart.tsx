"use client";

import { useActionState } from "react";

import { commencer, type EtatFormulaire } from "@/app/diagnostic/[matiere]/[niveau]/actions";

const CHAMP =
  "w-full rounded-xl border-2 border-ligne bg-white px-4 py-3 text-base text-encre outline-none focus:border-primaire";

/**
 * Identification de l'élève avant la première question (§6.1).
 *
 * Prénom et nom, rien d'autre : la classe et l'établissement seront demandés
 * au parent à la fin, au moment de créer le compte (§9.3). On ne demande pas
 * à un enfant de renseigner un formulaire administratif avant de travailler.
 */
export function FormulaireDepart({
  matiere,
  niveau,
}: {
  matiere: string;
  niveau: string;
}) {
  const [etat, action, enCours] = useActionState<EtatFormulaire, FormData>(
    commencer,
    null,
  );

  return (
    <form action={action} className="rounded-carte border-2 border-ligne bg-white/80 p-5">
      <h2 className="mb-1 text-lg font-extrabold">Avant de commencer</h2>
      <p className="mb-4 text-sm text-texte">
        Écris ton prénom et ton nom pour que ton bilan te soit bien attribué.
      </p>

      <input type="hidden" name="matiere" value={matiere} />
      <input type="hidden" name="niveau" value={niveau} />

      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-encre">Prénom</span>
          <input
            name="prenom"
            required
            minLength={2}
            maxLength={60}
            autoComplete="given-name"
            className={CHAMP}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-encre">Nom</span>
          <input
            name="nom"
            required
            minLength={2}
            maxLength={60}
            autoComplete="family-name"
            className={CHAMP}
          />
        </label>
      </div>

      {etat?.erreur && (
        <p role="alert" className="mb-4 text-sm font-bold text-negatif">
          {etat.erreur}
        </p>
      )}

      <button
        type="submit"
        disabled={enCours}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white shadow-[0_6px_18px_rgba(37,99,235,.28)] transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
      >
        {enCours ? "Un instant…" : "Commencer le diagnostic"}
      </button>
    </form>
  );
}
