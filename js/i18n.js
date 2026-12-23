'use strict';
// Le français est la langue source ; ce dictionnaire fournit l'anglais.
const EN = {
'Nouvelle discussion':'New chat','Rechercher (Ctrl+K)':'Search (Ctrl+K)','Modèles':'Models','Atelier':'Studio','Paramètres':'Settings','Discussions':'Chats',
'Aucune discussion.':'No chats yet.','Demande à NOVA…':'Ask NOVA…','L\'intelligence qui éclaire tes idées.':'The intelligence that lights up your ideas.',
'Général':'General','Code':'Code','Créatif':'Creative','Étude':'Study','Analyse':'Analyst','Réflexion':'Reasoning','Recherche':'Search',
'Renommer':'Rename','Supprimer':'Delete','Exporter':'Export','Annuler':'Cancel','Confirmer':'Confirm','Enregistrer':'Save','Fermer':'Close',
'Supprimer cette discussion ?':'Delete this chat?','Copier':'Copy','Régénérer':'Regenerate','Modifier':'Edit','J\'aime':'Like','Je n\'aime pas':'Dislike',
'Lire à voix haute':'Read aloud','Aperçu':'Preview','Réessayer':'Retry','Copié.':'Copied.','Enregistré.':'Saved.','Joindre':'Attach','Dicter':'Dictate','Envoyer':'Send',
'Clé API OpenRouter':'OpenRouter API key','Modèle':'Model','Automatique':'Automatic','Température':'Temperature','Limite de tokens':'Token limit',
'Langue':'Language','Thème':'Theme','Sombre':'Dark','Clair':'Light','Système':'System','Couleur d\'accent':'Accent colour',
'Basculement automatique si un modèle échoue':'Switch automatically if a model fails','Consignes pour l\'IA':'Instructions for the AI',
'Exporter toutes les discussions':'Export all chats','Supprimer toutes les données':'Delete all data','Supprimer toutes les données de cet appareil ?':'Delete all data on this device?',
'Quotas et limites':'Quotas and limits','Vérifier mon quota':'Check my quota','Actualiser':'Refresh','Favori':'Favourite','Choisir':'Select','Tester':'Test',
'Non vérifié':'Not checked','Vérifié':'Verified','Indisponible':'Unavailable','Images':'Images','Raisonnement':'Reasoning','Historique d\'utilisation':'Usage history',
'En ligne':'Online','Hors ligne':'Offline','IA prête':'AI ready','Clé requise':'Key needed','NOVA réfléchit':'NOVA is thinking','Génération…':'Generating…',
'Ajoute ta clé OpenRouter dans les Paramètres.':'Add your OpenRouter key in Settings.','Mot de passe d\'accès':'Access password','Se connecter':'Sign in','Se déconnecter':'Sign out'
};
let LANG = 'fr';
const t = s => (LANG === 'en' && EN[s]) || s;
