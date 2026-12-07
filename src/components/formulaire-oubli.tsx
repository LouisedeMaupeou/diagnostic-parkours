"use client";

import { useActionState } from "react";

import { demanderLien, type EtatDemande } from "@/app/mot-de-passe-oublie/actions";

const CHAMP =
  "w-full rounded-xl border-2 border-ligne bg-white px-4 py-3 text-base text-encre outline-none focus:border-primaire";

/**
 * Demande d'un lien de réinitialisation (§9.5).
 *
 * Une fois la demande partie, le formulaire disparaît : le laisser inviterait
 * à cliquer deux fois, et chaque clic envoie un email de plus à quelqu'un qui
 * n'en attend qu'un.
 */
export function FormulaireOubli() {
  const [etat, action, enCours] = useActionState<EtatDemande, FormData>(
    demanderLien,
    null,
  );

  if (etat && "envoye" in etat) {
    return (
      <div className="rounded-carte border-2 border-[color:var(--color-maitrise)] bg-[color:var(--color-maitrise)]/10 p-5">
        <p className="mb-2 font-extrabold text-encre">
          Si un compte existe avec cette adresse, le lien vient de partir.
        </p>
        <p className="text-sm">
          Regardez votre boîte, y compris les indésirables. Le lien est valable
          24 heures et ne sert qu&apos;une fois. Sans email au bout de quelques
          minutes, c&apos;est probablement qu&apos;aucun compte n&apos;utilise
          cette adresse.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <label>
        <span className="mb-1 block text-sm font-bold text-encre">
          Votre adresse email
        </span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className={CHAMP}
        />
      </label>

      {etat && "erreur" in etat && (
        <p role="alert" className="text-sm font-bold text-negatif">
          {etat.erreur}
        </p>
      )}

      <button
        type="submit"
        disabled={enCours}
        className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white shadow-[0_6px_18px_rgba(37,99,235,.28)] transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
      >
        {enCours ? "Envoi…" : "Recevoir un lien"}
      </button>
    </form>
  );
}
