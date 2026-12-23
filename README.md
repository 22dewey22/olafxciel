# OLAF × CIEL

Extension navigateur qui compare le cahier **CIEL / ECLAIR** avec le planning **OLAF**, directement dans la grille du cahier : un congé ou un stage posé d'un côté et pas de l'autre se voit tout de suite.

**Version 0.5.1** · Manifest V3 · Chrome, Edge et Firefox 121+ · [Changelog](CHANGELOG.md)

> Projet personnel, non officiel : il n'est ni édité ni soutenu par les éditeurs de CIEL / ECLAIR ou d'OLAF. Il nécessite un compte sur ces deux outils.

---

## Ce que fait l'extension

### Contours CIEL ↔ OLAF

Chaque case congé ou stage du cahier reçoit un contour et une pastille de couleur selon ce qu'OLAF contient pour le même agent, le même jour.

| Couleur | Signification |
|---|---|
| 🟢 Vert | Congé validé dans OLAF, ou stage présent dans OLAF |
| 🟠 Orange | Congé en attente dans OLAF |
| 🔴 Rouge | Présent dans CIEL, absent d'OLAF |
| 🟣 Violet | Type inversé (congé d'un côté, stage de l'autre) |
| 🔵 Bleu clair | Présent dans OLAF, rien dans CIEL |
| 🔵 Bleu | OLAF pas encore chargé |

La comparaison porte sur toute la période affichée, même à cheval sur plusieurs mois, et se refait à chaque changement de période.

### Correspondances de noms

Les agents sont rapprochés automatiquement d'après leur nom, y compris les noms composés. Une fois OLAF chargé :

- un **?** orange à droite d'un nom signale une ligne sans agent OLAF correspondant (rien n'est comparé sur cette ligne) ;
- un clic sur ce repère, ou sur le **⇄** qui apparaît au survol des autres lignes, ouvre un sélecteur pour choisir l'agent OLAF à la main, revenir au rapprochement automatique, ou déclarer la ligne « pas dans OLAF » ;
- les choix manuels sont listés dans les paramètres et se retirent d'un clic.

### Demandes de remplacement

Les jours de repos qui portent une demande de remplacement sont signalés par une étoile ★ dans la ligne des cycles. Le détail s'affiche au survol.

### Poser un congé depuis CIEL

Le panneau permet de poser un congé OLAF sans quitter le cahier. Les types proposés sont ceux de votre profil OLAF ; les conflits éventuels sont affichés avant validation.

### Visite guidée

À la première utilisation, un tuto présente chaque zone en la mettant en lumière. Le bouton **Voir le tuto** du panneau permet de le relancer.

---

## Installation

### Chrome / Edge

1. Récupérez l'archive `olafxciel-x.y.z.zip` (ou clonez le dépôt) et dézippez-la.
2. Ouvrez `chrome://extensions` (ou `edge://extensions`) et activez le **mode développeur**.
3. **Charger l'extension non empaquetée**, puis sélectionnez le dossier qui contient `manifest.json`.

### Firefox

- Version signée : fichier `.xpi` (Mozilla Add-ons).
- Pour tester : `about:debugging#/runtime/this-firefox`, **Charger un module complémentaire temporaire**, puis `manifest.json`.

### Depuis les sources

```bash
git clone https://github.com/22dewey22/olafxciel.git
cd olafxciel && ./build.sh   # → dist/olafxciel-<version>.zip
```

Aucune dépendance ni étape de compilation : `build.sh` se contente de zipper les sources.

---

## Prise en main

1. **Ouvrez le cahier** ECLAIR. Le panneau « OLAF × CIEL » apparaît ; il se déplace par son bandeau et se réduit avec **–**.
2. **Connectez-vous à OLAF** : bouton **Ouvrir OLAF**, connexion dans l'onglet, retour sur le cahier. La pastille du panneau passe au vert.
3. **Chargez OLAF** avec le bouton du même nom. Par la suite, OLAF se recharge tout seul au changement de période (option activée par défaut).
4. **Apprenez vos cases**, une seule fois : dans **⚙ Paramètres**, choisissez **Congé** ou **Stage**, puis cliquez dans le cahier sur une case de ce type. Toutes les cases de la même classe sont reconnues. Repassez sur **Normal** pour finir.
5. **Vérifiez les noms** : traitez les éventuels **?** orange (voir « Correspondances de noms »).

Le cycle de travail est lu dans ECLAIR. Dans les paramètres, vous pouvez seulement changer les jours comptés comme travaillés, et revenir à la configuration ECLAIR d'un clic.

---

## Connexion à OLAF

Deux possibilités :

- **Session du navigateur** (recommandé) : si vous êtes connecté à OLAF dans un onglet, l'extension réutilise cette session. Rien à saisir.
- **Identifiants dans le panneau** (optionnel) : login et mot de passe OLAF, mémorisés seulement si vous cochez **Mémoriser**.

---

## Confidentialité

- L'extension ne communique qu'avec le site du cahier et avec OLAF. **Aucun serveur tiers, aucune télémétrie.**
- Les données de planning restent en mémoire, le temps de la session : elles ne sont pas enregistrées.
- Sont enregistrés dans le stockage local de l'extension : vos réglages (classes de cases apprises, jours travaillés, position du panneau), les correspondances manuelles sous forme d'**identifiants numériques uniquement, sans aucun nom**, et vos identifiants OLAF si vous avez choisi de les mémoriser.
- Les identifiants mémorisés ne sont pas chiffrés : sur un poste partagé, préférez la session du navigateur.

### Permissions demandées

| Permission | Usage |
|---|---|
| `storage` | Réglages de l'extension (voir ci-dessus) |
| `*://www.icnagenda.fr/ciel/*` | Lecture et annotation du cahier |
| `*://olafatco.dsna.aviation-civile.gouv.fr/*` | Requêtes OLAF depuis le script d'arrière-plan |

---

## FAQ

**Les contours n'apparaissent pas.**
Vérifiez que l'interrupteur **Contours CIEL ↔ OLAF** est actif, puis rechargez le cahier. Si les cases restent sans contour, elles ne sont pas encore apprises (étape 4 de la prise en main).

**OLAF reste « non connecté ».**
Ouvrez OLAF dans un onglet du même navigateur et connectez-vous, puis cliquez **Charger OLAF**. Vérifiez qu'aucun bloqueur ne filtre les requêtes vers OLAF.

**Une ligne entière reste sans comparaison.**
Regardez s'il y a un **?** orange à droite du nom : l'agent n'a pas été retrouvé dans OLAF. Cliquez dessus pour l'associer.

**Le module congés indique « non disponible ».**
Votre profil OLAF ne propose pas de congé auto-posable sur l'affectation courante. Passez par OLAF directement.

---

## Structure du dépôt

```
manifest.json        Manifest V3 commun Chrome / Edge / Firefox
background.js        Script d'arrière-plan : relais des requêtes OLAF
shared/              Constantes, stockage, règles de classification
content/core/        Accès au DOM du cahier, orchestration
content/agents/      Lignes du cahier et rapprochement des noms
content/services/    Client OLAF, contours, remplacements, congés
content/ui/          Panneau, correspondances, visite guidée
```

---

## Signaler un problème

Ouvrez une [issue GitHub](https://github.com/22dewey22/olafxciel/issues) en précisant le navigateur, la version de l'extension et ce que vous observez.

**Ne joignez pas de capture d'écran du cahier non floutée, ni de nom d'agent, ni d'identifiant** : les issues sont publiques.

---

## Licence

MIT, voir [LICENSE](LICENSE).
