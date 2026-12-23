import type { Language } from '../../core/preferences/language.service';

const FR = {
  confirmDelete: (name: string) =>
    `Supprimer « ${name} », son catalogue, ses participants et son historique ?`,
  clipCount: (count: number) => `${count} ${count === 1 ? 'clip' : 'clips'}`,
  creationHint:
    'Le dossier des vidéos ne pourra plus être changé. Seules les métadonnées des clips sont enregistrées.',
  refresh: 'Rafraîchir les clips',
  wrongFolder: 'Ce n’est pas le dossier source de l’évènement.',
  folderEmpty:
    'Le dossier source ne contient plus aucune vidéo reconnue. Le catalogue est conservé.',
  folderReadError:
    'Impossible de lire ce dossier. Vérifiez l’accès ou choisissez un autre dossier.',
  folderUnavailable:
    'Le dossier source est inaccessible (déplacé, renommé ou supprimé). Le catalogue est conservé.',
  unconfigured: 'Le projet Firebase de Karaokondo n’est pas encore configuré.',
  loadError: 'Impossible de charger les données de Karaokondo.',
  writeError:
    'Impossible d’enregistrer la modification. Vérifiez la connexion et les données de l’évènement.',
  tooLarge: 'Cet évènement dépasse la capacité de stockage de Firestore.',
  loading: 'Chargement de l’évènement…',
  missingEvent: 'Cet évènement est introuvable ou a été supprimé.',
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
    confirmDelete: (name) =>
      `« ${name} » ekitaldia, haren katalogoa, parte-hartzaileak eta historia ezabatu?`,
    clipCount: (count) => `${count} klip`,
    creationHint:
      'Bideoen karpeta ezin izango da aldatu. Klipen metadatuak bakarrik gordetzen dira.',
    refresh: 'Freskatu klipak',
    wrongFolder: 'Hau ez da ekitaldiaren iturburu-karpeta.',
    folderEmpty: 'Iturburu-karpetak ez du bideo bateragarririk jada. Katalogoa gordetzen da.',
    folderReadError:
      'Ezin da karpeta hau irakurri. Egiaztatu sarbidea edo aukeratu beste karpeta bat.',
    folderUnavailable:
      'Iturburu-karpeta ez dago eskuragarri (lekuz aldatua, berrizendatua edo ezabatua). Katalogoa gordetzen da.',
    unconfigured: 'Karaokondoren Firebase proiektua oraindik ez dago konfiguratuta.',
    loadError: 'Ezin dira Karaokondoren datuak kargatu.',
    writeError: 'Ezin da aldaketa gorde. Egiaztatu konexioa eta ekitaldiaren datuak.',
    tooLarge: 'Ekitaldi honek Firestoreren biltegiratze-muga gainditzen du.',
    loading: 'Ekitaldia kargatzen…',
    missingEvent: 'Ekitaldi hau ez da aurkitu edo ezabatu egin da.',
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
