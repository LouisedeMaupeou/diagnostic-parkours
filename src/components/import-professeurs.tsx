"use client";

import { useActionState, useState, useTransition } from "react";

import {
  confirmerInvitations,
  inviterUneAdresse,
  simulerInvitations,
  type EtatEnvoiPersonnel,
  type RapportPersonnel,
} from "@/app/admin/professeurs/actions";
import { COLONNES_IMPORT_PERSONNEL, chargerSheetJS } from "@/lib/sheetjs.ts";

/**
 * Invitation des professeurs par dépôt d'un classeur (§10, §11.4).
 *
 * Trois temps, et le deuxième est le seul qui compte : **on montre avant
 * d'écrire**. Déposer un fichier n'envoie rien ; il faut lire le rapport, puis
 * confirmer. Chaque invitation ouvre la lecture des réponses de tous les
 * élèves de la plateforme — l'écran le répète à l'endroit où l'on confirme,
 * pas seulement dans une page d'aide.
 *
 * Le classeur est lu **dans le navigateur** : seules les lignes extraites
 * partent, en JSON, et le serveur les revalide intégralement.
 */

type Ligne = {
  email: string;
  prenom: string | null;
  nom: string | null;
  etablissement: string | null;
};

const plier = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const CHAMP =
  "rounded-full border-2 border-ligne bg-white px-5 py-2.5 text-base outline-none focus:border-primaire";

export function ImportProfesseurs() {
  const [rapport, setRapport] = useState<RapportPersonnel | null>(null);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [envoi, setEnvoi] = useState<EtatEnvoiPersonnel>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nomFichier, setNomFichier] = useState<string | null>(null);
  const [lignesFichier, setLignesFichier] = useState<number[]>([]);
  const [enCours, demarrer] = useTransition();

  const [etatUnitaire, actionUnitaire, unitaireEnCours] = useActionState<
    EtatEnvoiPersonnel,
    FormData
  >(inviterUneAdresse, null);

  async function telechargerModele() {
    setErreur(null);
    try {
      const XLSX = await chargerSheetJS();
      const classeur = XLSX.utils.book_new();
      const feuille = XLSX.utils.aoa_to_sheet([
        [...COLONNES_IMPORT_PERSONNEL],
        ["marie.durand@exemple.fr", "Marie", "Durand", "Collège Jules Ferry"],
      ]);
      XLSX.utils.book_append_sheet(classeur, feuille, "Professeurs");
      XLSX.writeFile(classeur, "modele-professeurs.xlsx");
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Modèle indisponible.");
    }
  }

  async function lireFichier(fichier: File) {
    setErreur(null);
    setEnvoi(null);
    setRapport(null);
    setNomFichier(fichier.name);

    let extraites: Ligne[];
    try {
      const XLSX = await chargerSheetJS();
      const classeur = XLSX.read(await fichier.arrayBuffer(), { type: "array" });
      const premiere = classeur.Sheets[classeur.SheetNames[0]];
      const grille = XLSX.utils.sheet_to_json(premiere, {
        header: 1,
        raw: false,
        defval: "",
      });

      const indexEntete = grille.findIndex((l) =>
        l.some((c) => plier(String(c)) === "email"),
      );
      if (indexEntete === -1) {
        setErreur("Aucune colonne « email » trouvée. Partez du modèle ci-dessus.");
        return;
      }

      const entete = grille[indexEntete].map((c) => plier(String(c)));
      const colonne = (...noms: string[]) =>
        entete.findIndex((c) => noms.includes(c));

      const iEmail = colonne("email", "adresse", "adresse email");
      const iPrenom = colonne("prenom", "prenom du professeur");
      const iNom = colonne("nom", "nom du professeur");
      const iEtab = colonne("etablissement", "etablissement scolaire", "college", "lycee", "ecole");

      const cellule = (l: string[], i: number) =>
        i >= 0 ? String(l[i] ?? "").trim() : "";

      // Le numéro de ligne retenu est celui **du tableur**, en-tête et lignes
      // vides comprises : c'est celui que l'administrateur voit en rouvrant
      // son fichier pour corriger.
      const retenues: { ligneFichier: number; donnees: Ligne }[] = [];
      grille.slice(indexEntete + 1).forEach((l, i) => {
        if (!l.some((c) => String(c).trim() !== "")) return;
        retenues.push({
          ligneFichier: indexEntete + 2 + i,
          donnees: {
            email: cellule(l, iEmail),
            prenom: cellule(l, iPrenom) || null,
            nom: cellule(l, iNom) || null,
            etablissement: cellule(l, iEtab) || null,
          },
        });
      });

      setLignesFichier(retenues.map((r) => r.ligneFichier));
      extraites = retenues.map((r) => r.donnees);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Fichier illisible.");
      return;
    }

    if (extraites.length === 0) {
      setErreur("Le fichier ne contient aucune ligne.");
      return;
    }

    setLignes(extraites);
    demarrer(async () => setRapport(await simulerInvitations(extraites)));
  }

  function confirmer() {
    demarrer(async () => {
      setEnvoi(await confirmerInvitations(lignes));
      setRapport(null);
      setLignes([]);
    });
  }

  const valides = rapport?.ok ? rapport.valides : [];
  const rejetees = rapport?.ok ? rapport.rejetees : [];
  const numero = (ligne: number) => lignesFichier[ligne - 1] ?? ligne;

  return (
    <section className="rounded-carte border-2 border-ligne bg-white/80 p-6">
      <h2 className="mb-1 text-lg font-extrabold text-encre">
        Inviter des professeurs
      </h2>
      <p className="mb-4 max-w-[64ch] text-sm text-texte">
        Un classeur <code className="text-xs">.xlsx</code> aux colonnes{" "}
        <b>email</b>, <b>prénom</b>, <b>nom</b>, <b>établissement</b>. Chacun
        reçoit un lien et choisit son mot de passe : nous n&apos;en envoyons
        aucun. Rien ne part avant que vous ayez lu le rapport et confirmé.
      </p>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={telechargerModele}
          className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-fond-doux"
        >
          Télécharger le modèle
        </button>

        <label className="inline-flex cursor-pointer items-center rounded-full bg-primaire px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-primaire-fonce">
          Choisir un fichier
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void lireFichier(f);
              e.target.value = "";
            }}
          />
        </label>

        {nomFichier && <span className="text-sm text-texte">{nomFichier}</span>}
        {enCours && <span className="text-sm text-texte">Lecture…</span>}
      </div>

      {erreur && (
        <p className="rounded-carte border-2 border-negatif/40 bg-negatif/5 p-4 text-sm font-bold text-encre">
          {erreur}
        </p>
      )}

      {rapport && !rapport.ok && (
        <p className="rounded-carte border-2 border-negatif/40 bg-negatif/5 p-4 text-sm font-bold text-encre">
          {rapport.erreur}
        </p>
      )}

      {rapport?.ok && (
        <div className="rounded-carte border-2 border-ligne bg-fond-doux p-5">
          <p className="mb-3 font-extrabold text-encre">
            Simulation — rien n&apos;a encore été écrit ni envoyé.
          </p>

          <p className="mb-2 text-sm">
            <b className="text-[color:var(--color-maitrise)]">
              {valides.length} professeur{valides.length > 1 ? "s" : ""}
            </b>{" "}
            {valides.length > 1 ? "recevront" : "recevra"} un lien.
            {rejetees.length > 0 && (
              <>
                {" "}
                <b className="text-[color:var(--color-non-maitrise)]">
                  {rejetees.length} ligne{rejetees.length > 1 ? "s" : ""}
                </b>{" "}
                {rejetees.length > 1 ? "seront ignorées" : "sera ignorée"}.
              </>
            )}
          </p>

          {rejetees.length > 0 && (
            <ul className="mb-4 flex flex-col gap-1 text-sm">
              {rejetees.map((r) => (
                <li key={`${r.ligne}-${r.email}`}>
                  <b>ligne {numero(r.ligne)}</b> — {r.email || "(sans adresse)"} :{" "}
                  <span className="text-[color:var(--color-non-maitrise)]">
                    {r.motif}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {valides.length > 0 && (
            <ul className="mb-4 flex flex-col gap-1 text-sm">
              {valides.map((v) => (
                <li key={v.ligne}>
                  ligne {numero(v.ligne)} — <b>{v.email}</b>
                  {v.etablissement ? ` · ${v.etablissement}` : ""}
                  {v.prolongation && (
                    <span className="text-texte">
                      {" "}
                      · invitation expirée, le même lien est prolongé
                    </span>
                  )}
                  {v.comptePrealable && (
                    <span className="text-texte">
                      {" "}
                      · un compte existe déjà : il deviendra professeur
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {valides.length > 0 ? (
            <>
              <p className="mb-3 max-w-[64ch] text-sm text-texte">
                Chacun de ces comptes lira les réponses de{" "}
                <b className="text-encre">tous les élèves</b> de la plateforme,
                sans pouvoir les modifier. Chaque consultation sera enregistrée
                à son nom.
              </p>
              <button
                type="button"
                disabled={enCours}
                onClick={confirmer}
                className="cursor-pointer rounded-full bg-primaire px-7 py-3 text-sm font-extrabold text-white transition hover:bg-primaire-fonce disabled:cursor-not-allowed disabled:opacity-50"
              >
                {enCours
                  ? "Envoi…"
                  : `Confirmer et envoyer ${valides.length} invitation${valides.length > 1 ? "s" : ""}`}
              </button>
            </>
          ) : (
            <p className="text-sm">
              Aucune ligne retenue : corrigez le fichier et redéposez-le.
            </p>
          )}
        </div>
      )}

      <Resultat etat={envoi} />

      <details className="mt-6 border-t-2 border-ligne pt-5">
        <summary className="cursor-pointer text-sm font-bold text-encre">
          Inviter une seule adresse
        </summary>
        <form action={actionUnitaire} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-bold text-encre">
            Email
            <input name="email" type="email" required className={`${CHAMP} min-w-[240px] font-normal`} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold text-encre">
            Prénom
            <input name="prenom" className={`${CHAMP} w-[140px] font-normal`} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold text-encre">
            Nom
            <input name="nom" className={`${CHAMP} w-[140px] font-normal`} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold text-encre">
            Établissement
            <input name="etablissement" className={`${CHAMP} w-[200px] font-normal`} />
          </label>
          <button
            type="submit"
            disabled={unitaireEnCours}
            className="cursor-pointer rounded-full border-2 border-primaire px-6 py-2.5 text-sm font-extrabold text-primaire transition hover:bg-primaire/5 disabled:opacity-50"
          >
            {unitaireEnCours ? "Envoi…" : "Envoyer l'invitation"}
          </button>
        </form>
        <Resultat etat={etatUnitaire} />
      </details>
    </section>
  );
}

function Resultat({ etat }: { etat: EtatEnvoiPersonnel }) {
  if (!etat) return null;

  if ("erreur" in etat) {
    return (
      <p
        role="alert"
        className="rounded-carte mt-4 border-2 border-negatif/40 bg-negatif/5 p-4 text-sm font-bold"
      >
        {etat.erreur}
      </p>
    );
  }

  return (
    <div className="rounded-carte mt-4 border-2 border-ligne bg-white p-5 text-sm">
      <ul className="flex flex-col gap-1">
        {etat.resultats.map((r, i) => (
          <li key={i}>
            {r.ok ? "✓" : "✗"} {r.email || "(sans adresse)"}
            {r.motif ? ` — ${r.motif}` : ""}
            {r.simule ? " (envoi simulé)" : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
