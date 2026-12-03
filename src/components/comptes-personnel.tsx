"use client";

import { useActionState } from "react";

import {
  activerCompte,
  creerProfesseur,
  nouveauMotDePasse,
  type EtatCompte,
} from "@/app/admin/comptes/actions";
import type { CompteConnu } from "@/lib/administration.ts";

/**
 * Les comptes du personnel (specs §11.4).
 *
 * Un mot de passe provisoire est affiché **une seule fois, dans cette page**,
 * et n'est envoyé par aucun email : un mot de passe expédié par email reste
 * lisible dans une boîte aux lettres aussi longtemps que vit le compte. Il se
 * transmet de vive voix, ou par un canal que son destinataire referme.
 *
 * Un compte se désactive, il ne se supprime pas : `journal_consultations`
 * porte l'identifiant de qui a ouvert le dossier d'un enfant, et un journal
 * qui ne nomme plus personne ne protège plus personne.
 */

function Message({ etat }: { etat: EtatCompte }) {
  if (!etat) return null;

  if (!etat.ok) {
    return (
      <p role="alert" className="mt-3 text-sm font-bold text-negatif">
        {etat.erreur}
      </p>
    );
  }

  return (
    <div className="rounded-carte mt-3 border-2 border-soleil bg-soleil/10 p-4 text-sm">
      <p className="font-extrabold text-encre">{etat.message}</p>
      {etat.motDePasse && (
        <>
          <p className="mt-2">
            Mot de passe provisoire :{" "}
            <code className="rounded bg-white px-2 py-1 font-bold break-all">
              {etat.motDePasse}
            </code>
          </p>
          <p className="mt-2 text-texte">
            Notez-le maintenant : il n&apos;est stocké nulle part et ne sera
            plus affiché. Transmettez-le à son titulaire, qui le changera.
          </p>
        </>
      )}
    </div>
  );
}

export function ComptesPersonnel({ comptes }: { comptes: CompteConnu[] }) {
  const [etatCreation, actionCreation, creationEnCours] = useActionState<
    EtatCompte,
    FormData
  >(creerProfesseur, null);

  const [etatMotDePasse, actionMotDePasse] = useActionState<
    EtatCompte,
    FormData
  >(nouveauMotDePasse, null);

  const [etatActivation, actionActivation] = useActionState<
    EtatCompte,
    FormData
  >(activerCompte, null);

  return (
    <>
      <section className="rounded-carte mb-10 border-2 border-ligne bg-white/80 p-6">
        <h2 className="mb-1 text-lg font-extrabold text-encre">
          Créer un compte professeur
        </h2>
        <p className="mb-4 max-w-[62ch] text-sm text-texte">
          Le compte donne accès à la recherche d&apos;élève et aux fiches, en
          lecture seule. Aucun email ne part : le mot de passe provisoire
          s&apos;affiche ici, une fois.
        </p>

        <form action={actionCreation} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-bold text-encre">
            Adresse email
            <input
              name="email"
              type="email"
              required
              placeholder="prenom.nom@parkours.fr"
              className="min-w-[280px] rounded-full border-2 border-ligne bg-white px-5 py-2.5 text-base font-normal outline-none focus:border-primaire"
            />
          </label>
          <button
            type="submit"
            disabled={creationEnCours}
            className="cursor-pointer rounded-full bg-primaire px-7 py-3 text-sm font-extrabold text-white transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
          >
            {creationEnCours ? "Création…" : "Créer le compte"}
          </button>
        </form>

        <Message etat={etatCreation} />
      </section>

      <h2 className="mb-4 text-xl font-extrabold text-encre">
        Comptes existants
      </h2>

      {comptes.length === 0 ? (
        <p className="text-sm text-texte">
          Aucun compte professeur ni administrateur pour l&apos;instant.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {comptes.map((c) => {
            const actif = c.desactiveLe === null;
            return (
              <li
                key={c.userId}
                className={`rounded-carte flex flex-wrap items-center justify-between gap-4 border-2 p-5 ${
                  actif ? "border-ligne bg-white/80" : "border-ligne bg-fond-doux"
                }`}
              >
                <div>
                  <p className="font-extrabold text-encre">
                    {c.email}{" "}
                    <span className="ml-1 rounded-full bg-ligne px-2.5 py-0.5 text-xs font-extrabold text-texte">
                      {c.role}
                    </span>
                    {!actif && (
                      <span className="ml-1 rounded-full bg-[color:var(--color-non-maitrise)] px-2.5 py-0.5 text-xs font-extrabold text-white">
                        désactivé
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-texte">
                    créé le {new Date(c.creeLe).toLocaleDateString("fr-FR")} ·{" "}
                    {c.consultations} consultation
                    {c.consultations > 1 ? "s" : ""} de dossier
                    {!actif &&
                      ` · désactivé le ${new Date(c.desactiveLe!).toLocaleDateString("fr-FR")}`}
                  </p>
                  {c.role === "admin" && !c.surListeBlanche && (
                    <p className="mt-1 text-sm font-bold text-negatif">
                      Cette adresse n&apos;est plus dans
                      administrateurs_autorises : le rôle admin ne s&apos;applique
                      plus, et l&apos;accès aux dossiers non plus.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <form action={actionMotDePasse}>
                    <input type="hidden" name="userId" value={c.userId} />
                    <button
                      type="submit"
                      className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-fond-doux"
                    >
                      Nouveau mot de passe
                    </button>
                  </form>

                  <form action={actionActivation}>
                    <input type="hidden" name="userId" value={c.userId} />
                    <input type="hidden" name="actif" value={actif ? "0" : "1"} />
                    <button
                      type="submit"
                      className={`cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold transition ${
                        actif
                          ? "border-2 border-negatif/40 text-negatif hover:bg-negatif/5"
                          : "border-2 border-ligne text-encre hover:bg-fond-doux"
                      }`}
                    >
                      {actif ? "Désactiver" : "Réactiver"}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Message etat={etatMotDePasse} />
      <Message etat={etatActivation} />
    </>
  );
}
