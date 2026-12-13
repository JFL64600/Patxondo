# Cahier des charges — Plakondo

## Évolutions à prévoir

### Phases finales

- [ ] Enregistrer dans Firestore les tableaux de phase finale lorsque l’organisateur les valide.
      Avant validation, conserver un aperçu recalculé à partir des résultats de poule. Après
      validation, conserver les qualifiés, leur placement, les exempts et les identifiants des
      parties, sans recalcul automatique si les résultats de poule changent. Si des scores de phase
      finale ont été saisis, demander une confirmation explicite avant de régénérer les tableaux
      et préciser que ces scores seront perdus.
- [ ] Permettre la saisie des scores des parties de phase finale.
- [x] Attribuer les exempts aux équipes les mieux classées, puis répartir les équipes d’une même
      poule pour qu’elles se rencontrent le plus tard possible, sans réattribuer les exempts.
- [x] Ajouter un mode plein écran pour les phases finales avec navigation et lecture/pause.
- [x] Présenter un tableau à la fois, avec flèches et sélecteur, sans règles affichées ni compteurs
      d’équipes et de places.

### Gestion des équipes

- [ ] Permettre la suppression d’une équipe d’un événement.
- [ ] Permettre l’ajout d’une équipe à un événement existant.
