# NOVA AI

Assistant IA web connecté à OpenRouter (modèles gratuits `:free`).

Site : https://sylvestreboufayi-oss.github.io/Nova/

## Deux façons de l'utiliser

| | Sans serveur (GitHub Pages) | Avec le serveur Node |
|---|---|---|
| Clé OpenRouter | saisie dans Paramètres, gardée dans le navigateur | dans `.env`, jamais envoyée au navigateur |
| NOVA Search | Wikipédia | Wikipédia, ou le Web avec une clé Tavily |
| Mot de passe, limitation des requêtes | non | oui |

## Installation (serveur)

Il faut Node.js 20.12 ou plus récent.

    git clone https://github.com/sylvestreboufayi-oss/Nova.git
    cd Nova
    npm install
    cp .env.example .env   # puis renseigne OPENROUTER_API_KEY
    npm start              # http://127.0.0.1:3000

Tests : `npm test`

## Fonctions

Discussions multiples (renommer, supprimer, rechercher, exporter), réponses en continu, arrêt, régénération,
modification, avis, Markdown, code coloré, tableaux, formules, modes Code / Créatif / Étude / Analyse,
fichiers (images, PDF avec texte, code, CSV, texte), panneau des modèles, bascule automatique, FR / EN.

## Limites

- Pas de génération d'images ni de vidéos : aucun service connecté.
- La recherche web intégrée d'OpenRouter est payante, elle n'est pas utilisée.
- Les PDF scannés (sans texte) et les fichiers Word ne sont pas lus.
- Le choix « Automatique » est un classement indicatif, pas une mesure de qualité.
- Les discussions restent sur l'appareil (pas de synchronisation).

Voir [docs/TECHNIQUE.md](docs/TECHNIQUE.md) et [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md).
Ne publie jamais ta clé ni ton fichier `.env`.
