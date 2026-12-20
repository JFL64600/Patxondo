import type { Language } from '../../core/preferences/language.service';

export const PLAKONDO_TEXT: Record<
  Language,
  {
    description: string;
    teams: string;
    team: string;
    teamHeading: string;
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
    addTeam: string;
    removeTeam: (name: string) => string;
    group: (number: number) => string;
    teamGroup: (team: string, group: number | null) => string;
    unassigned: string;
    groups: string;
    tournament: string;
    finals: string;
    finalsWaiting: Record<'unassigned' | 'unfinished' | 'insufficient', string>;
    bye: string;
    qualification: (group: number, position: number) => string;
    matchWinner: (match: number) => string;
    finalMatch: (match: number) => string;
    finalBracket: (number: number) => string;
    finalRound: (matches: number) => string;
    confirmFinalScoreChange: string;
    previousGroup: string;
    nextGroup: string;
    previousBracket: string;
    nextBracket: string;
    round: string;
    previousRound: string;
    nextRound: string;
    fullscreenFallback: string;
    fullscreenExitError: string;
    fullscreen: string;
    exitFullscreen: string;
    pause: string;
    play: string;
    matches: string;
    standings: string;
    notEnoughTeams: string;
    matchScore: (match: number, team: string) => string;
    invalidMatchScore: string;
    clearScore: string;
    cancel: string;
    blockedTeamEdit: string;
    blockedByFinals: string;
    standingColumns: readonly { short: string; full: string }[];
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
    teamHeading: 'Équipe',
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
    addTeam: 'Ajouter une équipe',
    removeTeam: (name) => `Supprimer ${name}`,
    group: (number) => `Poule ${number}`,
    teamGroup: (team, group) => `${team} — ${group === null ? 'Non affectée' : `Poule ${group}`}`,
    unassigned: 'Non affectée',
    groups: 'Poules',
    tournament: 'Déroulé',
    finals: 'Phases finales',
    finalsWaiting: {
      unassigned:
        'Nommez et affectez toutes les équipes à une poule pour établir les tableaux finaux.',
      unfinished: 'Terminez toutes les parties des poules pour établir les tableaux finaux.',
      insufficient:
        'La répartition des équipes ne permet pas un principal complet sans exempt avec tous les premiers et deuxièmes. Revoyez la répartition des poules.',
    },
    bye: 'Exempt',
    qualification: (group, position) => `Poule ${group} · place ${position}`,
    matchWinner: (match) => `Vainqueur de la partie ${match}`,
    finalMatch: (match) => `Partie ${match}`,
    finalBracket: (number) => (number === 1 ? 'Principale' : 'Consolante'),
    finalRound: (matches) => (matches === 1 ? 'Finale' : `1/${matches} de finale`),
    confirmFinalScoreChange:
      'Modifier ce résultat effacera les scores des parties suivantes concernées. Continuer ?',
    previousGroup: 'Poule précédente',
    nextGroup: 'Poule suivante',
    previousBracket: 'Tableau précédent',
    nextBracket: 'Tableau suivant',
    round: 'Tour',
    previousRound: 'Tour précédent',
    nextRound: 'Tour suivant',
    fullscreenFallback:
      'Le plein écran natif est indisponible. La présentation reste affichée dans la page.',
    fullscreenExitError: 'Impossible de quitter le plein écran. Utilisez la touche Échap.',
    fullscreen: 'Plein écran',
    exitFullscreen: 'Quitter le plein écran',
    pause: 'Pause',
    play: 'Lecture',
    matches: 'Parties',
    standings: 'Classement',
    notEnoughTeams: 'Affectez au moins deux équipes à cette poule pour afficher les parties.',
    matchScore: (match, team) => `Partie ${match} — Score de ${team}`,
    invalidMatchScore: 'Saisissez deux scores différents compris entre 0 et 13.',
    clearScore: 'Effacer',
    cancel: 'Annuler',
    blockedTeamEdit: 'Effacez les scores de cette équipe avant de la retirer de sa poule.',
    blockedByFinals:
      'Les équipes sont verrouillées car les tableaux des phases finales sont enregistrés.',
    standingColumns: [
      { short: 'V', full: 'Victoires' },
      { short: 'B', full: 'Bonus' },
      { short: 'C', full: 'Points concédés lors des victoires' },
      { short: 'T', full: 'Total des points marqués' },
    ],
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
    teamHeading: 'Taldea',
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
    addTeam: 'Gehitu talde bat',
    removeTeam: (name) => `Ezabatu ${name}`,
    group: (number) => `${number}. multzoa`,
    teamGroup: (team, group) =>
      `${team} — ${group === null ? 'Esleitu gabe' : `${group}. multzoa`}`,
    unassigned: 'Esleitu gabe',
    groups: 'Multzoak',
    tournament: 'Txapelketa',
    finals: 'Azken koadroak',
    finalsWaiting: {
      unassigned: 'Eman izena eta esleitu talde guztiak multzo bati azken koadroak osatzeko.',
      unfinished: 'Amaitu multzoetako partida guztiak azken koadroak osatzeko.',
      insufficient:
        'Taldeen banaketak ez du salbuespenik gabeko koadro nagusi osoa ahalbidetzen lehen eta bigarren guztiekin. Berrikusi multzoen banaketa.',
    },
    bye: 'Salbuetsia',
    qualification: (group, position) => `${group}. multzoa · ${position}. postua`,
    matchWinner: (match) => `${match}. partidaren irabazlea`,
    finalMatch: (match) => `${match}. partida`,
    finalBracket: (number) =>
      number === 1 ? 'Koadro nagusia' : `${number - 1}. bigarren mailako koadroa`,
    finalRound: (matches) => (matches === 1 ? 'Finala' : `Finalaren 1/${matches}`),
    confirmFinalScoreChange:
      'Emaitza hau aldatzeak ondorengo partiden puntuazioak ezabatuko ditu. Jarraitu nahi duzu?',
    previousGroup: 'Aurreko multzoa',
    nextGroup: 'Hurrengo multzoa',
    previousBracket: 'Aurreko koadroa',
    nextBracket: 'Hurrengo koadroa',
    round: 'Txanda',
    previousRound: 'Aurreko txanda',
    nextRound: 'Hurrengo txanda',
    fullscreenFallback: 'Pantaila osoa ez dago erabilgarri. Aurkezpena orrian erakusten da.',
    fullscreenExitError: 'Ezin da pantaila osotik irten. Erabili Esc tekla.',
    fullscreen: 'Pantaila osoa',
    exitFullscreen: 'Irten pantaila osotik',
    pause: 'Pausatu',
    play: 'Erreproduzitu',
    matches: 'Partidak',
    standings: 'Sailkapena',
    notEnoughTeams: 'Esleitu gutxienez bi talde multzo honi partidak ikusteko.',
    matchScore: (match, team) => `${match}. partida — ${team} taldearen puntuazioa`,
    invalidMatchScore: 'Sartu 0 eta 13 arteko bi puntuazio desberdin.',
    clearScore: 'Ezabatu',
    cancel: 'Utzi',
    blockedTeamEdit: 'Ezabatu taldearen puntuazioak multzotik kendu aurretik.',
    blockedByFinals: 'Taldeak blokeatuta daude azken koadroak gorde direlako.',
    standingColumns: [
      { short: 'G', full: 'Garaipenak' },
      { short: 'B', full: 'Bonusak' },
      { short: 'J', full: 'Garaipenetan jasotako puntuak' },
      { short: 'O', full: 'Lortutako puntuak guztira' },
    ],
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
