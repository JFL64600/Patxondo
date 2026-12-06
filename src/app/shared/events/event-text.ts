import type { Language } from '../../core/preferences/language.service';

export const EVENT_TEXT: Record<
  Language,
  {
    title: string;
    create: string;
    search: string;
    single: string;
    plural: string;
    loading: string;
    unavailable: string;
    noResults: string;
    noResultsHint: string;
    empty: string;
    emptyHint: string;
    newEvent: string;
    name: string;
    cancel: string;
    add: string;
    saving: string;
    open: (name: string) => string;
    remove: (name: string) => string;
  }
> = {
  fr: {
    title: 'Événements',
    create: 'Créer un événement',
    search: 'Rechercher un événement',
    single: 'événement',
    plural: 'événements',
    loading: 'Chargement des événements…',
    unavailable: 'Aucun événement à afficher',
    noResults: 'Aucun événement trouvé',
    noResultsHint: 'Essayez avec un autre nom.',
    empty: 'Aucun événement pour le moment',
    emptyHint: 'Créez votre premier événement pour commencer.',
    newEvent: 'Nouvel événement',
    name: 'Nom de l’événement',
    cancel: 'Annuler',
    add: 'Ajouter',
    saving: 'Enregistrement…',
    open: (name) => `Ouvrir ${name}`,
    remove: (name) => `Supprimer ${name}`,
  },
  eu: {
    title: 'Ekitaldiak',
    create: 'Sortu ekitaldia',
    search: 'Bilatu ekitaldiak',
    single: 'ekitaldi',
    plural: 'ekitaldi',
    loading: 'Ekitaldiak kargatzen…',
    unavailable: 'Ez dago erakusteko ekitaldirik',
    noResults: 'Ez da ekitaldirik aurkitu',
    noResultsHint: 'Saiatu beste izen batekin.',
    empty: 'Oraindik ez dago ekitaldirik',
    emptyHint: 'Sortu zure lehen ekitaldia hasteko.',
    newEvent: 'Ekitaldi berria',
    name: 'Ekitaldiaren izena',
    cancel: 'Utzi',
    add: 'Gehitu',
    saving: 'Gordetzen…',
    open: (name) => `Ireki ${name}`,
    remove: (name) => `Ezabatu ${name}`,
  },
};
