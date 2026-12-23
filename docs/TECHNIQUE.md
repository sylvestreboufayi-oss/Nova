# Documentation technique

## Fichiers

- `index.html`, `css/style.css` : interface
- `js/app.js` : discussions, saisie, fichiers, affichage
- `js/panels.js` : modèles, paramètres, atelier, aperçu, connexion
- `js/api.js` : OpenRouter, streaming SSE, bascule, recherche
- `js/store.js` : IndexedDB ; `js/md.js` : Markdown sûr ; `js/i18n.js` : anglais
- `server.js` : Express (fichiers statiques et relais)
- `preview.html` : aperçu HTML isolé (bac à sable)
- `vendor/` : KaTeX, highlight.js, PDF.js (chargé seulement pour un PDF)

## API du serveur

| Route | Rôle |
|---|---|
| `GET /api/health` | configuration active |
| `POST /api/login`, `/api/logout` | session (cookie HttpOnly signé, 7 jours) |
| `GET /api/models`, `/api/key` | modèles et quota |
| `POST /api/chat` | relais en streaming, modèles gratuits seulement par défaut |
| `GET /api/search?q=` | recherche Tavily (facultative) |

## Bascule

Modèle choisi ou classement automatique, puis `openrouter/free`. On change de modèle sur erreur 400, 404,
408, 429 ou 5xx, seulement si aucun texte n'a été reçu. Délais : 45 s avant le début, 60 s entre deux morceaux.

## Sécurité

Texte échappé avant affichage, CSP stricte, aperçu en bac à sable, validation des requêtes,
limitation par IP, contrôle d'origine, seuls les fichiers de l'interface sont servis.

## Images et vidéos

`API.media` dans `js/api.js` est le point d'extension pour un futur fournisseur.
