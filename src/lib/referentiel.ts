/**
 * Référentiel des matières et des niveaux (§3).
 *
 * Il est écrit ici *et* en base (migration `referentiels`). La duplication est
 * assumée : les tables portent les clés étrangères et l'intégrité, le module
 * TypeScript porte l'affichage et l'ordre, et aucune page publique n'a besoin
 * d'une requête pour dessiner la grille d'accueil. L'invariant §12 — le rôle
 * `anon` ne lit aucune table — serait sinon impossible à tenir sur la page la
 * plus visitée du site.
 *
 * Toute modification doit se faire des deux côtés, et les codes doivent rester
 * identiques : un contrôle le vérifie sur `/health`.
 */

export const MATIERES = [
  { code: "mathematiques", libelle: "Mathématiques", ordre: 1 },
  { code: "francais", libelle: "Français", ordre: 2 },
] as const;

export type CodeMatiere = (typeof MATIERES)[number]["code"];

export const NIVEAUX = [
  { code: "6e", libelle: "6ème", libelleLong: "Entrée en 6ème", ordre: 2 },
  { code: "5e", libelle: "5ème", libelleLong: "Entrée en 5ème", ordre: 3 },
  { code: "4e", libelle: "4ème", libelleLong: "Entrée en 4ème", ordre: 4 },
  { code: "3e", libelle: "3ème", libelleLong: "Entrée en 3ème", ordre: 5 },
  { code: "2nde", libelle: "2nde", libelleLong: "Entrée en 2nde", ordre: 6 },
  { code: "1ere", libelle: "1ère", libelleLong: "Entrée en 1ère", ordre: 7 },
  {
    code: "terminale",
    libelle: "Terminale",
    libelleLong: "Entrée en Terminale",
    ordre: 8,
  },
] as const;

export type CodeNiveau = (typeof NIVEAUX)[number]["code"];

export function matiere(code: string) {
  return MATIERES.find((m) => m.code === code);
}

export function niveau(code: string) {
  return NIVEAUX.find((n) => n.code === code);
}

/**
 * Les diagnostics intégrés en v1 (§3). Les autres combinaisons
 * s'affichent « bientôt disponible ».
 *
 * Cette liste n'est pas la vérité — la vérité est la table `diagnostics` et
 * son drapeau `publie`. Elle sert à dessiner l'accueil sans requête tant que
 * l'étape 2 (import des sujets) n'est pas livrée ; l'accueil lira la base à
 * partir de l'étape 3.
 */
export const DIAGNOSTICS_PREVUS: ReadonlyArray<{
  matiere: CodeMatiere;
  niveau: CodeNiveau;
  dureeMin: number;
}> = [
  { matiere: "mathematiques", niveau: "6e", dureeMin: 35 },
  { matiere: "francais", niveau: "6e", dureeMin: 30 },
  { matiere: "francais", niveau: "5e", dureeMin: 35 },
  { matiere: "francais", niveau: "4e", dureeMin: 40 },
  { matiere: "francais", niveau: "3e", dureeMin: 30 },
];

export function estPrevu(codeMatiere: string, codeNiveau: string) {
  return DIAGNOSTICS_PREVUS.some(
    (d) => d.matiere === codeMatiere && d.niveau === codeNiveau,
  );
}
