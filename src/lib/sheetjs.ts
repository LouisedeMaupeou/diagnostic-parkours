/**
 * Chargement de SheetJS depuis son CDN (specs §11.3).
 *
 * **Pourquoi pas npm.** Le paquet `xlsx` publié sur npm est figé à une version
 * vulnérable à la pollution de prototype : un classeur fabriqué peut y
 * injecter des propriétés dans `Object.prototype`. SheetJS distribue ses
 * versions corrigées depuis son propre CDN, et c'est celui-ci qui fait foi.
 * Or le chemin d'attaque est exactement le nôtre — un fichier déposé par un
 * utilisateur dans un écran d'administration.
 *
 * **Pourquoi dans le navigateur.** Le classeur n'arrive jamais sur le serveur :
 * il est lu dans la page, et seules les lignes extraites sont envoyées, en
 * JSON. Le serveur ne désérialise donc aucun format complexe, et il revalide
 * tout de son côté (§11.2) — ce que le navigateur annonce n'engage personne.
 *
 * **Intégrité.** Le script est chargé avec son empreinte SHA-384 : si le CDN
 * servait un autre fichier, le navigateur refuserait de l'exécuter. Un import
 * de fichier qui exécuterait du code tiers non vérifié dans la page qui porte
 * la session d'un administrateur serait une mauvaise affaire.
 *
 * Pour changer de version : télécharger le fichier, puis
 *   openssl dgst -sha384 -binary xlsx.full.min.js | openssl base64 -A
 */

const VERSION = "0.20.3";
const URL_CDN = `https://cdn.sheetjs.com/xlsx-${VERSION}/package/dist/xlsx.full.min.js`;
const EMPREINTE =
  "sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT";

/** La poignée de SheetJS dont nous avons besoin — rien de plus. */
export type SheetJS = {
  utils: {
    book_new: () => unknown;
    book_append_sheet: (classeur: unknown, feuille: unknown, nom: string) => void;
    aoa_to_sheet: (lignes: unknown[][]) => unknown;
    sheet_to_json: (
      feuille: unknown,
      options: { header: 1; raw: false; defval: string },
    ) => string[][];
  };
  read: (donnees: ArrayBuffer, options: { type: "array" }) => {
    SheetNames: string[];
    Sheets: Record<string, unknown>;
  };
  writeFile: (classeur: unknown, nom: string) => void;
};

declare global {
  interface Window {
    XLSX?: SheetJS;
  }
}

let chargement: Promise<SheetJS> | null = null;

/** Charge SheetJS une fois pour toutes, et rend la poignée. */
export function chargerSheetJS(): Promise<SheetJS> {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (chargement) return chargement;

  chargement = new Promise<SheetJS>((resoudre, rejeter) => {
    const balise = document.createElement("script");
    balise.src = URL_CDN;
    balise.integrity = EMPREINTE;
    balise.crossOrigin = "anonymous";
    balise.onload = () =>
      window.XLSX
        ? resoudre(window.XLSX)
        : rejeter(new Error("SheetJS chargé mais introuvable."));
    balise.onerror = () => {
      chargement = null;
      rejeter(
        new Error(
          "Le chargement de SheetJS a échoué. Vérifiez la connexion, ou que " +
            "le CDN n'est pas bloqué par le réseau.",
        ),
      );
    };
    document.head.appendChild(balise);
  });

  return chargement;
}

/** Les colonnes du modèle d'import (§11.2), dans l'ordre. */
export const COLONNES_IMPORT = [
  "email",
  "nom",
  "prénom élève",
  "nom élève",
  "matière",
  "niveau",
] as const;

/** Les colonnes du modèle d'invitation des professeurs (§10, §11.4). */
export const COLONNES_IMPORT_PERSONNEL = [
  "email",
  "prénom",
  "nom",
  "établissement",
] as const;
