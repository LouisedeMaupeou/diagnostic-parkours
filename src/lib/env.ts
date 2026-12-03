/**
 * Vérification de la configuration, exécutée au build (cf. next.config.ts).
 *
 * Le principe, repris d'admissible : une variable dont l'absence casse une
 * fonction *silencieusement* doit faire échouer le build, pas se découvrir en
 * production. C'est le cas de l'envoi d'emails — sans clé, les invitations
 * sont écrites en console et aucune famille ne reçoit son lien — et de l'URL
 * publique, sans laquelle tous les liens envoyés pointent vers localhost
 * (§14, §15).
 */

type Manquante = { nom: string; pourquoi: string };

export function verifierEnvironnement(env: NodeJS.ProcessEnv = process.env) {
  const requisesPartout: Manquante[] = [
    {
      nom: "NEXT_PUBLIC_SUPABASE_URL",
      pourquoi: "aucune connexion à la base",
    },
    {
      nom: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      pourquoi: "aucune session utilisateur possible",
    },
    {
      nom: "SUPABASE_SERVICE_ROLE_KEY",
      pourquoi:
        "le contenu d'une passation ne peut pas être servi sans le corrigé, et les réponses d'un élève non connecté ne peuvent pas être écrites (§4.2)",
    },
  ];

  const requisesEnProduction: Manquante[] = [
    {
      nom: "RESEND_API_KEY",
      pourquoi:
        "les emails ne partiraient pas : ni invitation au diagnostic, ni confirmation de compte (§14)",
    },
    {
      nom: "NEXT_PUBLIC_SITE_URL",
      pourquoi:
        "les liens de diagnostic et de confirmation pointeraient vers localhost (§8)",
    },
    {
      nom: "CLE_JETONS",
      pourquoi:
        "les jetons des liens de diagnostic seraient dérivés d'une clé de développement publique, donc devinables (§8.2)",
    },
    {
      nom: "EMAIL_EXPEDITEUR",
      pourquoi:
        "les invitations partiraient de l'adresse de test partagée de Resend (onboarding@resend.dev), que Resend ne délivre qu'au titulaire du compte : les familles ne recevraient rien, et aucune erreur ne le dirait (§14)",
    },
  ];

  // `next build` bascule NODE_ENV en production même en local : ce n'est pas le
  // bon signal. On durcit sur un déploiement de production réel — VERCEL_ENV
  // est posé par la plateforme — ou sur demande explicite.
  const deploiementProduction =
    env.VERCEL_ENV === "production" || env.VERIFIER_PROD === "1";

  const manquantesPartout = requisesPartout.filter(
    ({ nom }) => !env[nom]?.trim(),
  );
  const manquantesProd = requisesEnProduction.filter(
    ({ nom }) => !env[nom]?.trim(),
  );

  const bloquantes = deploiementProduction
    ? [...manquantesPartout, ...manquantesProd]
    : manquantesPartout;

  if (bloquantes.length > 0) {
    const detail = bloquantes.map((m) => `  - ${m.nom} : ${m.pourquoi}`).join("\n");
    throw new Error(
      `Configuration incomplète (${bloquantes.length} variable(s) manquante(s)) :\n${detail}\n\n` +
        `Renseigne-les dans .env.local en local, ou dans les variables d'environnement du déploiement.`,
    );
  }
}
