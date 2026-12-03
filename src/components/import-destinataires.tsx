"use client";

import { useState, useTransition } from "react";

import {
  confirmerImport,
  simulerImport,
  type RapportImport,
} from "@/app/admin/campagnes/actions";
import type { EtatEnvoi } from "@/app/admin/campagnes/actions";
import { COLONNES_IMPORT, chargerSheetJS } from "@/lib/sheetjs.ts";

/**
 * Import xlsx des destinataires (specs §11.2).
 *
 * Trois temps, et le deuxième est le seul qui compte : **on montre avant
 * d'écrire**. Déposer un fichier n'envoie rien ; il faut lire le rapport,
 * nommer la campagne, puis confirmer. Un import qui partirait au dépôt du
 * fichier enverrait des emails à des familles sur un glisser-déposer
 * malheureux, et aucun de ces emails ne se rattrape.
 *
 * Le classeur est lu **dans le navigateur** : seules les lignes extraites
 * partent vers le serveur, en JSON. Le serveur les revalide intégralement
 * (§11.2) — ce que cette page annonce n'engage personne.
 */

type Ligne = {
  email: string;
  nomDestinataire: string | null;
  elevePrenom: string | null;
  eleveNom: string | null;
  matiere: string;
  niveau: string;
};

/** Replie un en-tête pour le reconnaître malgré les accents et la casse. */
const plier = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Les codes attendus en base, à partir de ce qu'un humain a pu écrire. */
function codeMatiere(valeur: string): string {
  const v = plier(valeur);
  if (v.startsWith("math")) return "mathematiques";
  if (v.startsWith("fran")) return "francais";
  return v;
}

function codeNiveau(valeur: string): string {
  const v = plier(valeur).replace(/[\s.]/g, "");
  const table: Record<string, string> = {
    cm2: "cm2",
    "6e": "6e", "6eme": "6e", "6": "6e",
    "5e": "5e", "5eme": "5e", "5": "5e",
    "4e": "4e", "4eme": "4e", "4": "4e",
    "3e": "3e", "3eme": "3e", "3": "3e",
    "2nde": "2nde", seconde: "2nde", "2de": "2nde", "2": "2nde",
    "1ere": "1ere", premiere: "1ere", "1re": "1ere", "1": "1ere",
    terminale: "terminale", tale: "terminale", term: "terminale",
  };
  return table[v] ?? v;
}

export function ImportDestinataires() {
  const [rapport, setRapport] = useState<RapportImport | null>(null);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [libelle, setLibelle] = useState("");
  const [envoi, setEnvoi] = useState<EtatEnvoi>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nomFichier, setNomFichier] = useState<string | null>(null);
  const [lignesFichier, setLignesFichier] = useState<number[]>([]);
  const [enCours, demarrer] = useTransition();

  async function telechargerModele() {
    setErreur(null);
    try {
      const XLSX = await chargerSheetJS();
      const classeur = XLSX.utils.book_new();
      const feuille = XLSX.utils.aoa_to_sheet([
        [...COLONNES_IMPORT],
        [
          "parent@exemple.fr",
          "Mme Dupont",
          "Léa",
          "Dupont",
          "mathematiques",
          "6e",
        ],
      ]);
      XLSX.utils.book_append_sheet(classeur, feuille, "Destinataires");
      XLSX.writeFile(classeur, "modele-destinataires.xlsx");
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

      // L'en-tête est la première ligne qui contient « email » : un fichier
      // exporté d'un tableur commence souvent par un titre ou une ligne vide.
      const indexEntete = grille.findIndex((l) =>
        l.some((c) => plier(String(c)) === "email"),
      );
      if (indexEntete === -1) {
        setErreur(
          "Aucune colonne « email » trouvée. Partez du modèle ci-dessus.",
        );
        return;
      }

      const entete = grille[indexEntete].map((c) => plier(String(c)));
      const colonne = (...noms: string[]) =>
        entete.findIndex((c) => noms.includes(c));

      const iEmail = colonne("email");
      const iNom = colonne("nom", "nom du destinataire", "nom du parent");
      const iPrenomEleve = colonne("prenom eleve", "prenom de l'eleve", "prenom");
      const iNomEleve = colonne("nom eleve", "nom de l'eleve");
      const iMatiere = colonne("matiere");
      const iNiveau = colonne("niveau", "classe");

      if (iMatiere === -1 || iNiveau === -1) {
        setErreur(
          "Il manque la colonne « matière » ou « niveau ». Partez du modèle.",
        );
        return;
      }

      const cellule = (l: string[], i: number) =>
        i >= 0 ? String(l[i] ?? "").trim() : "";

      // On retient le numéro de ligne **du tableur**, en-tête et lignes vides
      // comprises : c'est celui que l'administrateur voit en rouvrant son
      // fichier pour corriger. Un rapport qui compterait les lignes de
      // données l'enverrait chercher la mauvaise famille.
      const retenues: { ligneFichier: number; donnees: Ligne }[] = [];
      grille.slice(indexEntete + 1).forEach((l, i) => {
        if (!l.some((c) => String(c).trim() !== "")) return;
        retenues.push({
          ligneFichier: indexEntete + 2 + i,
          donnees: {
            email: cellule(l, iEmail),
            nomDestinataire: cellule(l, iNom) || null,
            elevePrenom: cellule(l, iPrenomEleve) || null,
            eleveNom: cellule(l, iNomEleve) || null,
            matiere: codeMatiere(cellule(l, iMatiere)),
            niveau: codeNiveau(cellule(l, iNiveau)),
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
      setErreur("Le fichier ne contient aucune ligne de destinataire.");
      return;
    }

    setLignes(extraites);
    demarrer(async () => setRapport(await simulerImport(extraites)));
  }

  function confirmer() {
    demarrer(async () => {
      const resultat = await confirmerImport(libelle, lignes);
      setEnvoi(resultat);
      setRapport(null);
      setLignes([]);
    });
  }

  const valides = rapport?.ok ? rapport.valides : [];
  const rejetees = rapport?.ok ? rapport.rejetees : [];

  return (
    <section className="rounded-carte border-2 border-ligne bg-white/80 p-6">
      <h3 className="mb-1 text-lg font-extrabold text-encre">
        Importer un fichier de destinataires
      </h3>
      <p className="mb-4 max-w-[62ch] text-sm text-texte">
        Un classeur <code className="text-xs">.xlsx</code> aux colonnes{" "}
        <b>email</b>, <b>nom</b>, <b>prénom élève</b>, <b>nom élève</b>,{" "}
        <b>matière</b>, <b>niveau</b>. Rien n&apos;est envoyé avant que vous
        ayez lu le rapport et confirmé.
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

        {nomFichier && (
          <span className="text-sm text-texte">{nomFichier}</span>
        )}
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
              {valides.length} destinataire{valides.length > 1 ? "s" : ""}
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
                  <b>ligne {lignesFichier[r.ligne - 1] ?? r.ligne}</b> — {r.email || "(sans adresse)"} :{" "}
                  <span className="text-[color:var(--color-non-maitrise)]">
                    {r.motif}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {valides.length > 0 && (
            <details className="mb-4 text-sm">
              <summary className="cursor-pointer font-bold">
                Voir les {valides.length} destinataires retenus
              </summary>
              <ul className="mt-2 flex flex-col gap-1">
                {valides.map((v) => (
                  <li key={v.ligne}>
                    ligne {lignesFichier[v.ligne - 1] ?? v.ligne} — {v.email} — {v.diagnostic}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {valides.length > 0 ? (
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-sm font-bold text-encre">
                Nom de la campagne
                <input
                  value={libelle}
                  onChange={(e) => setLibelle(e.target.value)}
                  placeholder="6ème — collège Jules Ferry — janvier"
                  className="min-w-[280px] rounded-full border-2 border-ligne bg-white px-5 py-2.5 text-base font-normal outline-none focus:border-primaire"
                />
              </label>
              <button
                type="button"
                disabled={enCours || libelle.trim() === ""}
                onClick={confirmer}
                className="cursor-pointer rounded-full bg-primaire px-7 py-3 text-sm font-extrabold text-white transition hover:bg-primaire-fonce disabled:cursor-not-allowed disabled:opacity-50"
              >
                {enCours
                  ? "Envoi…"
                  : `Confirmer et envoyer ${valides.length} lien${valides.length > 1 ? "s" : ""}`}
              </button>
            </div>
          ) : (
            <p className="text-sm">
              Aucune ligne retenue : corrigez le fichier et redéposez-le.
            </p>
          )}
        </div>
      )}

      {envoi && "resultats" in envoi && (
        <div className="rounded-carte mt-4 border-2 border-ligne bg-white p-5 text-sm">
          <p className="mb-2 font-extrabold text-encre">
            Campagne « {envoi.libelle} » envoyée.
          </p>
          <ul className="flex flex-col gap-1">
            {envoi.resultats.map((r, i) => (
              <li key={i}>
                {r.ok ? "✓" : "✗"} {r.email}
                {r.motif ? ` — ${r.motif}` : ""}
                {r.simule ? " (envoi simulé)" : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {envoi && "erreur" in envoi && (
        <p className="rounded-carte mt-4 border-2 border-negatif/40 bg-negatif/5 p-4 text-sm font-bold">
          {envoi.erreur}
        </p>
      )}
    </section>
  );
}
