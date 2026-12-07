import type { Language } from '../../core/preferences/language.service';

export const PLAKONDO_TEXT: Record<
  Language,
  {
    description: string;
    teams: string;
    team: string;
    teamsPlural: string;
    teamHint: string;
    confirmDelete: (name: string) => string;
    loading: string;
    missing: string;
    loadError: string;
    invalidEvent: string;
    duplicateEvent: string;
    createError: string;
    deleteError: string;
    setupTabs: string;
    teamList: string;
    teamName: (number: number) => string;
    group: (number: number) => string;
    unassigned: string;
    groups: string;
    savingTeams: string;
    setupLoading: string;
    setupLoadError: string;
    setupSaveError: string;
    setupConflict: string;
    reloadTeams: string;
    confirmReloadTeams: string;
    unsavedTeams: string;
    retrySave: string;
    confirmLeave: string;
  }
> = {
  fr: {
    description: 'Choisissez un nom et le nombre d’équipes.',
    teams: 'Nombre d’équipes',
    team: 'équipe',
    teamsPlural: 'équipes',
    teamHint: 'Saisissez un nombre entier entre 1 et 64.',
    confirmDelete: (name) => `Supprimer l’événement « ${name} » ?`,
    loading: 'Chargement de l’événement…',
    missing: 'Événement introuvable.',
    loadError: 'Impossible de charger les événements. Vérifiez la connexion à Firebase.',
    invalidEvent: 'Saisissez un nom et un nombre entier d’équipes entre 1 et 64.',
    duplicateEvent: 'Un événement porte déjà ce nom.',
    createError:
      'Impossible de créer l’événement. Vérifiez la connexion à Firebase et les règles Firestore.',
    deleteError:
      'Impossible de supprimer l’événement. Vérifiez la connexion à Firebase et les règles Firestore.',
    setupTabs: 'Sections de l’événement',
    teamList: 'Équipes',
    teamName: (number) => `Équipe ${number}`,
    group: (number) => `Poule ${number}`,
    unassigned: 'Non affectée',
    groups: 'Poules',
    savingTeams: 'Enregistrement…',
    setupLoading: 'Chargement des équipes…',
    setupLoadError:
      'Impossible de charger les équipes. Vérifiez la connexion à Firebase et les règles Firestore.',
    setupSaveError:
      'Impossible d’enregistrer les équipes. Vérifiez la connexion à Firebase et les règles Firestore.',
    setupConflict: 'Les équipes ont été modifiées ailleurs. Rechargez-les avant d’enregistrer.',
    reloadTeams: 'Recharger les équipes',
    confirmReloadTeams: 'Recharger les équipes et abandonner vos modifications non enregistrées ?',
    unsavedTeams: 'Modifications non enregistrées',
    retrySave: 'Réessayer',
    confirmLeave: 'Les modifications ne sont pas enregistrées. Quitter et les abandonner ?',
  },
  eu: {
    description: 'Aukeratu izena eta talde kopurua.',
    teams: 'Talde kopurua',
    team: 'talde',
    teamsPlural: 'talde',
    teamHint: 'Sartu 1 eta 64 arteko talde kopuru oso bat.',
    confirmDelete: (name) => `"${name}" ekitaldia ezabatu?`,
    loading: 'Ekitaldia kargatzen…',
    missing: 'Ez da ekitaldia aurkitu.',
    loadError: 'Ezin dira ekitaldiak kargatu. Egiaztatu Firebase-rako konexioa.',
    invalidEvent: 'Sartu izen bat eta 1 eta 64 arteko talde kopuru oso bat.',
    duplicateEvent: 'Izen bereko ekitaldi bat badago jada.',
    createError:
      'Ezin da ekitaldia sortu. Egiaztatu Firebase-rako konexioa eta Firestore-ren arauak.',
    deleteError:
      'Ezin da ekitaldia ezabatu. Egiaztatu Firebase-rako konexioa eta Firestore-ren arauak.',
    setupTabs: 'Ekitaldiaren atalak',
    teamList: 'Taldeak',
    teamName: (number) => `${number}. taldea`,
    group: (number) => `${number}. multzoa`,
    unassigned: 'Esleitu gabe',
    groups: 'Multzoak',
    savingTeams: 'Gordetzen…',
    setupLoading: 'Taldeak kargatzen…',
    setupLoadError:
      'Ezin dira taldeak kargatu. Egiaztatu Firebase-rako konexioa eta Firestore-ren arauak.',
    setupSaveError:
      'Ezin dira taldeak gorde. Egiaztatu Firebase-rako konexioa eta Firestore-ren arauak.',
    setupConflict: 'Taldeak beste nonbait aldatu dira. Kargatu berriz gorde aurretik.',
    reloadTeams: 'Kargatu taldeak berriz',
    confirmReloadTeams: 'Taldeak berriz kargatu eta gorde gabeko aldaketak baztertu?',
    unsavedTeams: 'Gorde gabeko aldaketak',
    retrySave: 'Saiatu berriro',
    confirmLeave: 'Aldaketak ez dira gorde. Irten eta aldaketak baztertu?',
  },
};
