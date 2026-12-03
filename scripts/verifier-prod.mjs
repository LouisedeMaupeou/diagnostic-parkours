/**
 * Contrôle la configuration **comme en production**, sans lancer un build
 * (specs §15).
 *
 *   npm run verifier-prod
 *
 * Même fonction que celle appelée par `next.config.ts`, avec le drapeau qui
 * durcit les exigences. Utile avant de renseigner les variables chez
 * l'hébergeur : on voit ce qui manquerait, et pourquoi cela compte, en deux
 * secondes plutôt qu'en deux minutes de build refusé.
 *
 * Attention : il contrôle le fichier `.env.local`, c'est-à-dire la
 * configuration *locale*. Il ne voit pas celle de Vercel — seul le build
 * là-bas la vérifie.
 */

process.env.VERIFIER_PROD = "1";

const { verifierEnvironnement } = await import("../src/lib/env.ts");

try {
  verifierEnvironnement();
  console.log(
    "\n  ✓ Configuration complète pour un déploiement de production.\n" +
      "    (vérifié sur .env.local, pas sur les variables de l'hébergeur)\n",
  );
} catch (erreur) {
  console.error(`\n  ✗ ${erreur.message}\n`);
  process.exit(1);
}
