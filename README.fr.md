# Knowledge Base

[English](README.md) · [中文](README.zh-CN.md) · [Español](README.es.md)

Knowledge Base est une base de connaissances personnelle conçue pour les échanges d’apprentissage avec ChatGPT. Elle transforme les conversations en notes lisibles en continu, exemples et solutions interactives, à la manière d’un manuel.

Les cours proposent une lecture continue et une table des matières complète. Les notes peuvent intégrer des exemples choisis ; les solutions prennent en charge les démonstrations mathématiques, les autres méthodes et les explications complémentaires dépliables. ChatGPT peut organiser, modifier et supprimer du contenu par MCP, avec annulation de la dernière opération. Markdown, LaTeX, code, pièces jointes et suivi privé de l’apprentissage sont pris en charge.

Par exemple : « Organise ce que nous venons d’étudier dans ma base de connaissances » ou « Annule la dernière modification ».

Le projet vise ChatGPT, Codex et ChatGPT Sites pour un usage personnel. La disponibilité dépend du compte et des autorisations de la plateforme. La prise en charge d’autres clients IA ou hébergements n’est pas garantie. La révision DeepSeek est facultative.

## Nouveautés

Les illustrations SVG adaptées à la largeur de lecture peuvent maintenant être alignées sur le texte voisin ; sur petit écran, elles restent empilées. Une correction évite aussi que les modèles mathématiques disparaissent lors de leur retour dans la zone visible.

La recherche utilise des index et facilite la détection des doublons. Les notes et solutions acceptent des illustrations SVG validées et des modèles mathématiques interactifs chargés à la demande. Les visualisations ont été testées dans un environnement de développement séparé ; les opérations MCP hébergées et le refus d’accès à un autre utilisateur restent à vérifier pour chaque déploiement.

Avant de mettre à niveau une base existante, sauvegardez les données et vérifiez les migrations 0018–0019 sur une copie. Voir le [guide de déploiement](docs/deployment.md).

## Premiers pas

Node.js 22.13 ou ultérieur et npm sont nécessaires. Exécutez `npm run install:ci`, `npm run db:migrate`, puis `npm run dev -- --hostname 127.0.0.1` et ouvrez l’adresse locale affichée. L’identité locale de développement nécessite `npm run db:seed`, qui ajoute aussi des exemples : ne l’exécutez pas sur une base déployée. L’authentification de développement est limitée à l’interface de boucle locale. Consultez le guide de [déploiement et MCP](docs/deployment.md) avant de créer un Site privé.

L’application utilise React, TypeScript, Vinext, Drizzle, D1 et R2 ; les migrations se trouvent dans `drizzle/`. Le plugin Sites Vite inclus conserve sa [licence](scripts/vite/sites-vite-plugin.LICENSE).

Le projet est distribué sous [licence MIT](LICENSE). Les composants tiers conservent leurs propres licences ; voir les [mentions tierces](THIRD_PARTY_NOTICES.md).

L’installation, la compilation, les migrations D1 sur base vide, le démarrage et les opérations MCP de base ont été vérifiés localement sur l’instantané indépendant précédent. Un Site privé séparé a été déployé avec cet instantané précédent et la connexion du propriétaire a réussi ; la lecture et l’écriture MCP hébergées ainsi que le refus d’accès à un autre utilisateur restent à vérifier. Voir le [guide de déploiement](docs/deployment.md) et le [suivi du projet](PROGRESS.md).
