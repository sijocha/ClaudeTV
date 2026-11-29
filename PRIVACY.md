# Politique de confidentialité de Moire

_Dernière mise à jour : 29 novembre 2026_

Moire est une application libre de visionnage de films et de séries pour Android et PC. C'est un fork de [Nuvio Mobile](https://github.com/NuvioMedia/NuvioMobile), distribué sous licence GNU GPL v3.0. Cette page explique quelles données Moire traite et où elles vont.

## Ce que Moire ne fait pas

- Moire n'a pas de serveur qui collecte vos données. Il n'y a ni publicité, ni pistage, ni statistiques d'utilisation.
- Moire n'envoie pas de rapports de plantage. Les rapports Sentry de Nuvio sont retirés de cette version.
- Moire ne vend ni ne partage aucune donnée.

## Ce qui reste sur votre appareil

Vos réglages, profils, addons installés, bibliothèque locale, progression de lecture et jetons de connexion aux services tiers sont enregistrés sur votre appareil, dans le stockage privé de l'application. Ils sont supprimés si vous désinstallez Moire ou effacez ses données.

## Services tiers que vous choisissez d'utiliser

Moire contacte d'autres services seulement pour fonctionner, ou quand vous les connectez vous-même. Chacun applique sa propre politique de confidentialité.

| Service | Pourquoi | Ce qui est envoyé |
| --- | --- | --- |
| Addons (Stremio et compatibles) | Catalogues, fiches, flux et sous-titres | Les identifiants des titres que vous consultez ou lancez |
| TMDB | Fiches, visuels, bandes-annonces, acteurs | Les identifiants des titres consultés |
| Trakt, Simkl, MDBList | Suivi, historique, listes, notes (si vous connectez un compte) | Ce que vous regardez, votre progression et vos listes |
| Services debrid (Real-Debrid, Premiumize, TorBox…) | Lecture via votre compte (si vous le connectez) | Les liens des flux que vous lancez |
| IntroDB | Repères pour passer l'intro et le générique | Les identifiants des épisodes lus |
| GitHub | Vérifier les mises à jour de Moire | Une simple requête vers la liste des versions publiées |
| Serveur de synchronisation (Moire Sync, optionnel) | Retrouver bibliothèque et progression sur plusieurs appareils | Votre compte, votre bibliothèque et votre progression, sur le serveur que vous configurez |

Vous pouvez déconnecter chaque service à tout moment depuis les réglages de Moire.

## Lecture pair-à-pair

Certains flux utilisent le pair-à-pair (P2P). Dans ce cas, votre adresse IP est visible par les autres pairs, comme pour tout logiciel P2P. Moire vous demande votre accord avant la première lecture P2P.

## Enfants

Moire ne s'adresse pas spécifiquement aux enfants et ne collecte aucune donnée les concernant.

## Contact

Pour toute question, ouvrez un ticket sur [le dépôt GitHub de Moire](https://github.com/sijocha/ClaudeTV/issues).
