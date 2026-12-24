# Cahier des charges — Karaokondo (Patxondo)

La V1 de Patxondo propose des évènements Firestore, un catalogue en lecture seule issu d’un
dossier local, une liste de participants et un déroulé. Le micro du premier passage lance son
clip local dans le déroulé. Les passages n’ont pas de date dans le déroulé ; ils sont datés
et transférés dans l’historique à la fin de la vidéo, mais pas si la lecture est annulée.
Les données de cette V1 sont publiques en lecture et en écriture ; les vidéos restent
locales. Le prototype de tirage solo est conservé dans le code, hors du parcours évènement.
Les sections suivantes décrivent la cible au-delà de cette V1.

## 1. Contexte

L'association utilise aujourd'hui un classeur Excel à macros (`Karaoké.xlsm`) pour animer ses soirées
karaoké. Ce classeur tire au sort une chanson et les personnes qui la chantent, affiche un compte à rebours
puis lance la vidéo correspondante dans le lecteur vidéo de Windows.

L'objectif est de reproduire et d'améliorer ce fonctionnement sous la forme d'un nouvel outil du portail
Patxondo, accessible depuis un navigateur.

### Contrainte principale

**Les vidéos ne sont jamais hébergées sur le site ni envoyées sur Internet.** Elles restent sur le poste de
l'animateur (disque, clé USB) et sont lues localement par le navigateur. Le site ne stocke que le catalogue
(métadonnées) et la configuration des soirées.

Toutes les vidéos du catalogue ne sont pas forcément présentes sur le poste (place disque limitée). C'est
un cas normal, que l'outil doit gérer de façon transparente.

## 2. Intégration dans Patxondo

- Nouvel outil dans `src/app/tools/karaokondo`, chargé à la demande, route racine `/karaokondo`.
- Une carte « Karaokondo » sur la page d'accueil du portail, à côté de Plakondo.
- Respect du layout, des thèmes clair/sombre et de la palette existants.
- Libellés traduits en **français** et en **basque**, comme le reste du portail.
- Compatible avec le déploiement GitHub Pages actuel (`build:pages`) : aucun serveur n'est nécessaire pour
  lire les vidéos.
- Persistance du catalogue et des participants via un contrat de dépôt (*repository*), sur le modèle de
  `tools/plakondo/core/data` : un adaptateur Firestore pour le partage, et éventuellement un adaptateur
  local (IndexedDB) pour un usage hors ligne.

## 3. Glossaire

| Terme | Définition |
|---|---|
| Catalogue | Liste de toutes les chansons connues, avec leurs métadonnées. |
| Participant | Personne présente à la soirée, susceptible de chanter. |
| Soirée | Une session de jeu : participants présents, filtres actifs, historique des tirages. |
| Dossier vidéos | Dossier local choisi par l'animateur, qui contient les fichiers MP4. |
| Chanson disponible | Chanson du catalogue dont au moins une version est trouvée dans le dossier vidéos. |
| Chanson éligible | Chanson disponible, sélectionnée et conforme aux filtres de la soirée. |

## 4. Modèle de données

### 4.1 Chanson

Reprend les colonnes de la feuille **Musique**.

| Champ | Type | Obligatoire | Règle / valeur par défaut |
|---|---|---|---|
| `id` | string | oui | Identifiant technique. |
| `artiste` | string | oui | Colonne « Chanteur ». |
| `titre` | string | oui | Colonne « Titre ». |
| `nbChanteurs` | entier | non | `0` = tout le monde ; vide = 1 (solo). |
| `langue` | `FR` \| `EN` \| `ES` | oui | Excel : `A` = anglais, `E` = espagnol, vide = français. |
| `difficulte` | `ADULTE` \| `ENFANT` | oui | Excel : `E` = enfant, `A` ou vide = adulte. |
| `theme` | string | non | Ex. `Disney`, `Noël`. |
| `fichier` | string | non | Nom du fichier karaoké (sans voix). |
| `fichierAvecChant` | string | non | Nom du fichier avec voix. |
| `selectionnee` | booléen | oui | Colonne « Sélection » (`X`). Par défaut `true` à l'import. |

Au moins un des deux champs `fichier` / `fichierAvecChant` doit être renseigné pour qu'une chanson puisse
être jouée.

### 4.2 Participant

Reprend les colonnes de la feuille **Participant**.

| Champ | Type | Obligatoire | Règle |
|---|---|---|---|
| `id` | string | oui | Identifiant technique. |
| `nom` | string | oui | Unique dans la liste. |
| `sexe` | `H` \| `F` | non | Conservé mais non utilisé par le tirage (voir §9). |
| `niveau` | `ADULTE` \| `ENFANT` | oui | Par défaut `ADULTE`. |
| `preference` | string | non | Nom d'un artiste du catalogue. |

### 4.3 Soirée (état de jeu)

| Champ | Description |
|---|---|
| `participantsPresents` | Sous-ensemble des participants qui jouent ce soir. |
| `langues` | Langues autorisées (FR, EN, ES cochables). |
| `themes` | Thèmes autorisés (optionnel, tous par défaut). |
| `chansonsDejaTirees` | Historique des chansons tirées. |
| `cycleChanteurs` | Participants déjà désignés dans le cycle en cours. |
| `nbPreferencesUtilisees` | Compteur par participant (plafond, voir §6.3). |
| `dernierArtiste` | Artiste de la dernière chanson tirée. |

L'état de soirée est sauvegardé localement (stockage du navigateur) pour qu'un rechargement de page ne
fasse pas perdre l'historique. Un bouton « Nouvelle soirée » le réinitialise.

## 5. Fonctionnalités

### 5.1 Import depuis Excel

- Import du fichier `Karaoké.xlsm` existant (ou d'un `.xlsx` / `.csv` de même structure), lu dans le
  navigateur, sans exécuter les macros.
- Feuille **Musique** → chansons ; feuille **Participant** → participants.
- Conversion des codes Excel (`A`, `E`, vide…) vers les valeurs du modèle (§4).
- Rapport d'import : nombre de lignes importées, lignes ignorées (titre ou nom vide) et doublons détectés.
- Choix entre **remplacer** et **fusionner** avec le catalogue existant (clé de fusion : artiste + titre).
- Export du catalogue au même format, pour sauvegarde.

### 5.2 Gestion du catalogue

- Liste filtrable et triable : artiste, titre, langue, difficulté, thème, sélection, disponibilité.
- Ajout, modification et suppression d'une chanson.
- Sélection ou désélection en masse des lignes **actuellement filtrées** (équivalent du bouton `CmdCoche`
  d'Excel).
- Indicateur de disponibilité par chanson une fois le dossier vidéos choisi : disponible, partiellement
  disponible (une seule des deux versions), indisponible.

### 5.3 Gestion des participants

- Liste, ajout, modification, suppression.
- Choix de la préférence via une liste d'artistes issue du catalogue, avec recherche (remplace la plage fixe
  `Musique!$B$3:$B$509` d'Excel).
- Cases « présent ce soir » pour composer la soirée sans supprimer les participants habituels.

### 5.4 Choix du dossier vidéos

- Bouton « Choisir le dossier des vidéos ».
- Chrome / Edge : utilisation de la File System Access API (`showDirectoryPicker`). Le droit d'accès est
  mémorisé (IndexedDB) et redemandé en un clic à la soirée suivante.
- Firefox / Safari : repli sur `<input type="file" webkitdirectory>`. Le dossier est à resélectionner à
  chaque ouverture.
- Lecture récursive du dossier, extensions acceptées : `.mp4`, `.webm`, `.m4v`, `.mkv` (lecture selon le
  navigateur).
- Correspondance entre `fichier` / `fichierAvecChant` et les fichiers trouvés : comparaison **insensible à
  la casse**, aux accents et aux espaces multiples (le catalogue actuel contient par exemple
  `Zazie -  je suis un homme.mp4`, `AC  DC - Highway to Hell.mp4`).
- Résumé affiché : *N chansons disponibles sur M sélectionnées*.
- Aucune donnée vidéo n'est transmise au serveur ni à Firestore.

### 5.5 Écran de jeu

Écran plein écran, lisible de loin (projection sur télévision ou vidéoprojecteur).

1. **Tirer au sort** : affiche le titre, l'artiste et le ou les chanteurs désignés (« Tout le monde !! » pour
   les chansons collectives).
2. **Relancer** : nouveau tirage si le résultat ne convient pas (la chanson rejetée n'est pas comptée comme
   chantée).
3. **Chantez !** :
   - si les deux versions sont disponibles, demande « avec ou sans voix » ;
   - si une seule version est disponible, elle est choisie automatiquement ;
   - compte à rebours **3 → 2 → 1 → C'est parti !** avec flashs (reprise de `frmChantez`), durée de chaque
     étape réglable (≈ 1 s par défaut) ;
   - lecture de la vidéo en plein écran dans le navigateur (`<video>` + `URL.createObjectURL`).
4. À la fin de la vidéo (ou sur « Terminer »), retour à l'écran de tirage et chanson marquée comme chantée.
5. Filtres visibles et modifiables pendant la soirée : langues, thèmes.
6. Historique de la soirée consultable.

Raccourcis clavier recommandés : `Espace` = tirer, `Entrée` = chanter, `Échap` = quitter la vidéo.

## 6. Règles de tirage

### 6.1 Tirage de la chanson

Une chanson est éligible si :

- elle est sélectionnée ;
- elle est **disponible** (au moins une version présente dans le dossier vidéos) ;
- sa langue fait partie des langues cochées ;
- son thème fait partie des thèmes autorisés (si un filtre de thème est actif) ;
- elle n'a pas déjà été chantée dans la soirée ;
- son artiste est différent de celui de la chanson précédente (règle assouplie si c'est la seule
  possibilité restante) ;
- son nombre de chanteurs est compatible avec le nombre de participants présents (une chanson à 4 voix
  n'est pas proposée à 3 participants, sauf `0` = tout le monde).

Le tirage se fait **uniformément parmi la liste des chansons éligibles** (et non par essais aléatoires
successifs comme dans Excel).

Si aucune chanson n'est éligible, l'outil affiche un message explicite et ne boucle jamais :

- « Vous avez tout chanté !! » si toutes les chansons éligibles ont été chantées ;
- « Aucune chanson ne correspond aux filtres » sinon, avec l'indication du filtre bloquant (langue, thème,
  dossier vidéos absent…).

### 6.2 Désignation des chanteurs

- `nbChanteurs = 0` → « Tout le monde !! », pas de tirage de personnes.
- Les chanteurs sont tirés parmi les participants **présents**.
- Rotation équitable : on tire en priorité parmi les participants qui n'ont pas encore chanté dans le cycle ;
  quand il n'en reste plus assez, le cycle repart à zéro.
- Une même personne n'apparaît jamais deux fois sur la même chanson.

### 6.3 Préférences

- Pour une chanson **solo**, si un participant présent a l'artiste de la chanson comme préférence, il est
  désigné en priorité.
- Plafond : **3** attributions par préférence et par personne au cours d'une soirée (constante
  `kMaxPreference` d'Excel), paramétrable.
- Si plusieurs participants partagent la même préférence, on tire au sort parmi eux.

### 6.4 Règle adulte / enfant

- Une chanson de difficulté `ADULTE` doit être chantée par **au moins un adulte**.
- Une chanson `ENFANT` peut être chantée par n'importe qui.
- Si le groupe tiré ne contient pas d'adulte pour une chanson adulte, l'outil tire une chanson `ENFANT`
  pour ce groupe. S'il n'en existe aucune d'éligible, il retire un groupe contenant un adulte.

## 7. Exigences non fonctionnelles

- **Confidentialité** : aucune vidéo ni aucun nom de fichier local n'est envoyé hors du navigateur, en
  dehors des noms déjà présents dans le catalogue.
- **Hors ligne** : une fois l'outil chargé, une soirée doit pouvoir se dérouler sans connexion Internet
  (catalogue en cache local).
- **Performance** : le catalogue cible est d'environ 500 chansons et 20 participants ; tirage instantané,
  analyse du dossier vidéos en moins de 2 s pour 500 fichiers.
- **Navigateurs** : Chrome et Edge récents (expérience complète), Firefox et Safari récents (dossier à
  resélectionner à chaque soirée).
- **Formats vidéo** : MP4 H.264/AAC garanti ; les autres formats dépendent du navigateur. Un fichier illisible
  affiche un message clair au lieu d'un écran noir.
- **Accessibilité** : textes de grande taille sur l'écran de jeu, contrastes suffisants dans les deux thèmes,
  navigation au clavier.

## 8. Tests attendus

Tests unitaires (Vitest) sur les règles métier, indépendants de l'interface :

- conversion des codes Excel vers le modèle ;
- correspondance des noms de fichiers (casse, accents, doubles espaces) ;
- filtrage des chansons éligibles (langue, thème, disponibilité, déjà chantée, artiste précédent,
  nombre de chanteurs) ;
- absence de boucle infinie quand aucune chanson n'est éligible ;
- rotation des chanteurs et réinitialisation du cycle ;
- priorité et plafond des préférences ;
- règle adulte / enfant et repli vers une chanson enfant.

Le tirage aléatoire doit pouvoir recevoir un générateur injecté pour rendre les tests déterministes.

## 9. Hors périmètre (version 1)

- Hébergement ou streaming des vidéos.
- Lecture de vidéos YouTube ou de plateformes en ligne.
- Affichage synchronisé des paroles (les vidéos karaoké les contiennent déjà).
- Notation des chanteurs, scores, classement.
- Utilisation du champ `sexe` dans le tirage (conservé pour une évolution future, par exemple des duos
  mixtes).
- Pilotage à distance depuis un téléphone.

## 10. Écarts volontaires par rapport au classeur Excel

| Comportement Excel | Comportement attendu |
|---|---|
| Le tirage ignore la présence réelle des vidéos. | Seules les chansons disponibles sont tirées. |
| Une chanson est marquée chantée dès son tirage. | Elle est marquée chantée après la lecture. |
| Tirage par essais aléatoires, pouvant boucler ou sortir un titre hors filtre. | Tirage dans la liste des éligibles, message clair si elle est vide. |
| Une cellule vide interrompt le chargement des listes. | Les lignes vides sont ignorées et signalées. |
| Historique perdu à la fermeture du formulaire. | Historique de soirée sauvegardé localement. |
| Fonctionne uniquement sous Excel Windows 32 bits avec macros. | Fonctionne dans tout navigateur récent. |
| Le compte à rebours dépend de la vitesse du PC (boucle `DoEvents`). | Durée fixe en secondes. |
| Le chanteur préféré n'est pas pris en compte pour les chansons à plusieurs voix. | Inchangé (règle conservée pour le solo uniquement). |
