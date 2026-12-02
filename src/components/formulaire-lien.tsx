"use client";

import { useActionState } from "react";

import {
  commencerDepuisLien,
  reprendreDepuisLien,
  type EtatLienFormulaire,
} from "@/app/d/[jeton]/actions";

const CHAMP =
  "w-full rounded-xl border-2 border-ligne bg-white px-4 py-3 text-base text-encre outline-none focus:border-primaire";

/** Identification de l'élève arrivé par un lien d'invitation (§8.4). */
export function FormulaireLien({
  jeton,
  elevePrenom,
  eleveNom,
}: {
  jeton: string;
  elevePrenom: string | null;
  eleveNom: string | null;
}) {
  const [etat, action, enCours] = useActionState<EtatLienFormulaire, FormData>(
    commencerDepuisLien,
    null,
  );

  return (
    <form action={action} className="rounded-carte border-2 border-ligne bg-white/80 p-5">
      <h2 className="mb-1 text-lg font-extrabold">Avant de commencer</h2>
      <p className="mb-4 text-sm text-texte">
        Écris ton prénom et ton nom pour que ton bilan te soit bien attribué.
      </p>

      <input type="hidden" name="jeton" value={jeton} />

      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-encre">Prénom</span>
          <input
            name="prenom"
            required
            minLength={2}
            maxLength={60}
            defaultValue={elevePrenom ?? ""}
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
            defaultValue={eleveNom ?? ""}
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

/**
 * Reprise d'un diagnostic déjà ouvert par ce lien, ou accès à son bilan
 * (§8.5). Un bouton plutôt qu'une redirection automatique : c'est cette action
 * qui redonne à l'appareil le droit d'accès, et une action qui change quelque
 * chose se déclenche sur un clic.
 */
export function BoutonReprise({
  jeton,
  soumise,
  elevePrenom,
}: {
  jeton: string;
  soumise: boolean;
  elevePrenom: string;
}) {
  const reprendre = reprendreDepuisLien.bind(null, jeton);

  return (
    <form action={reprendre}>
      <button
        type="submit"
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white shadow-[0_6px_18px_rgba(37,99,235,.28)] transition hover:bg-primaire-fonce"
      >
        {soumise
          ? `Voir le bilan de ${elevePrenom}`
          : `Reprendre le diagnostic de ${elevePrenom}`}
      </button>
    </form>
  );
}
