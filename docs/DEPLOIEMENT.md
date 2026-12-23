# Déploiement

## GitHub Pages (gratuit, sans serveur)

Déjà actif sur la branche `main`. Chaque envoi met le site à jour.

## Hébergeur Node (clé cachée)

Sur un hébergeur qui exécute Node.js (vérifie ses conditions et son offre gratuite) :

1. Connecte le dépôt GitHub.
2. Commande d'installation : `npm install` ; commande de lancement : `npm start`.
3. Variables d'environnement : `OPENROUTER_API_KEY`, `ACCESS_PASSWORD` (long),
   `SESSION_SECRET` (long et aléatoire), `HOST=0.0.0.0`, `TRUST_PROXY=1`.
4. Utilise HTTPS.

Le serveur refuse de démarrer sur Internet sans mot de passe.
