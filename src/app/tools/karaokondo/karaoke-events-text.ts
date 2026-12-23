import type { Language } from '../../core/preferences/language.service';

const FR = {
  eventName: 'Nom de l’évènement',
  create: 'Créer l’évènement',
  cancel: 'Annuler',
  confirmDelete: (name: string) =>
    `Supprimer « ${name} », son catalogue, ses participants et son historique ?`,
  clipCount: (count: number) => `${count} ${count === 1 ? 'clip' : 'clips'}`,
  publicAccess:
    'Ces évènements sont publics. Toute personne peut les consulter, les modifier ou les supprimer. Évitez les noms complets et les données personnelles.',
  privacy: 'Seules les métadonnées des clips sont enregistrées en ligne, jamais les vidéos.',
  missingFolder:
    'Aucun dossier vidéo n’est sélectionné dans cet onglet. Le catalogue enregistré reste consultable.',
  matching: (found: number, total: number) => `${found} sur ${total} dans le dossier sélectionné.`,
  unconfigured: 'Le projet Firebase de Karaokondo n’est pas encore configuré.',
  loadError: 'Impossible de charger les données de Karaokondo.',
  writeError:
    'Impossible d’enregistrer la modification. Vérifiez la connexion et les données de l’évènement.',
  tooLarge: 'Cet évènement dépasse la capacité de stockage de Firestore.',
  loading: 'Chargement de l’évènement…',
  missingEvent: 'Cet évènement est introuvable ou a été supprimé.',
  back: 'Retour aux évènements',
  sections: 'Sections de l’évènement',
  catalogue: 'Catalogue',
  participants: 'Participants',
  programme: 'Déroulé',
  history: 'Historique',
  programmePlaceholder: 'Le déroulé de la soirée sera défini plus tard.',
  noParticipants: 'Aucun participant pour le moment.',
  noHistory: 'Aucun passage enregistré.',
  selectClip: 'Clip du passage',
  chooseClip: 'Choisir un clip',
  singers: 'Participants au passage',
  record: 'Enregistrer le passage',
  selectionRequired: 'Sélectionnez un clip et au moins un participant.',
  addBeforeRecording: 'Ajoutez des participants pour pouvoir enregistrer un passage.',
};

export const KARAOKE_EVENTS_TEXT: Record<Language, typeof FR> = {
  fr: FR,
  eu: {
    eventName: 'Ekitaldiaren izena',
    create: 'Sortu ekitaldia',
    cancel: 'Utzi',
    confirmDelete: (name) =>
      `« ${name} » ekitaldia, haren katalogoa, parte-hartzaileak eta historia ezabatu?`,
    clipCount: (count) => `${count} klip`,
    publicAccess:
      'Ekitaldi hauek publikoak dira. Edonork ikus, alda edo ezaba ditzake. Ez erabili izen-abizenik edo datu pertsonalik.',
    privacy: 'Klipen metadatuak bakarrik gordetzen dira sarean, inoiz ez bideoak.',
    missingFolder:
      'Ez da bideo-karpetarik hautatu fitxa honetan. Gordetako katalogoa ikus daiteke.',
    matching: (found, total) => `${total} klipetik ${found} aurkitu dira hautatutako karpetan.`,
    unconfigured: 'Karaokondoren Firebase proiektua oraindik ez dago konfiguratuta.',
    loadError: 'Ezin dira Karaokondoren datuak kargatu.',
    writeError: 'Ezin da aldaketa gorde. Egiaztatu konexioa eta ekitaldiaren datuak.',
    tooLarge: 'Ekitaldi honek Firestoreren biltegiratze-muga gainditzen du.',
    loading: 'Ekitaldia kargatzen…',
    missingEvent: 'Ekitaldi hau ez da aurkitu edo ezabatu egin da.',
    back: 'Itzuli ekitaldietara',
    sections: 'Ekitaldiaren atalak',
    catalogue: 'Katalogoa',
    participants: 'Parte-hartzaileak',
    programme: 'Egitaraua',
    history: 'Historia',
    programmePlaceholder: 'Saioko egitaraua geroago zehaztuko da.',
    noParticipants: 'Oraingoz ez dago parte-hartzailerik.',
    noHistory: 'Ez da emanaldirik gorde.',
    selectClip: 'Emanaldiko klipa',
    chooseClip: 'Aukeratu klip bat',
    singers: 'Emanaldiko parte-hartzaileak',
    record: 'Gorde emanaldia',
    selectionRequired: 'Aukeratu klip bat eta gutxienez parte-hartzaile bat.',
    addBeforeRecording: 'Gehitu parte-hartzaileak emanaldi bat gorde ahal izateko.',
  },
};
