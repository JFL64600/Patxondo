import { computed, inject, Injectable, signal, untracked } from '@angular/core';
import {
  canRecordMatchScore,
  createEmptyTeams,
  createEventGroups,
  isGroupFull,
  type EventMatchScore,
  type EventTeam,
  type EventTeamSetup,
} from '../tournament/event-teams';
import {
  createFinalBrackets,
  getFinalMatchDescendants,
  resolveFinalBracketMatches,
  validateFinalBracketScores,
  type FinalBracket,
  type FinalBracketScore,
} from '../tournament/final-brackets';
import { evaluateMatchScore } from '../tournament/tournament';
import {
  EventSetupConflictError,
  TOURNAMENT_EVENTS_REPOSITORY,
  type TournamentEvent,
} from './tournament-events.repository';

@Injectable()
export class EventTeamsStore {
  private readonly repository = inject(TOURNAMENT_EVENTS_REPOSITORY);
  private readonly event = signal<TournamentEvent | null>(null);
  readonly teams = signal<readonly EventTeam[]>([]);
  private readonly matchScores = signal<readonly EventMatchScore[]>([]);
  readonly scores = this.matchScores.asReadonly();
  readonly finalBrackets = signal<readonly FinalBracket[] | null>(null);
  readonly finalScores = signal<readonly FinalBracketScore[]>([]);
  readonly loading = signal(true);
  readonly loaded = signal(false);
  readonly loadError = signal(false);
  readonly saveError = signal(false);
  readonly dirty = signal(false);
  readonly saving = signal(false);
  private readonly serverSetup = signal<EventTeamSetup | null>(null);
  private readonly baseRevision = signal(0);
  private readonly saveConflict = signal(false);
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSave: Promise<void> | null = null;
  private editVersion = 0;
  private generation = 0;
  readonly conflict = computed(
    () =>
      this.saveConflict() ||
      (!this.saving() &&
        this.dirty() &&
        (this.serverSetup()?.revision ?? 0) !== this.baseRevision()),
  );
  readonly canReload = computed(() => (this.serverSetup()?.revision ?? 0) !== this.baseRevision());
  readonly groups = computed(() => {
    const event = this.event();
    return event
      ? createEventGroups(
          this.teams().map((team) => ({ ...team, name: team.name.trim() })),
          event.teamCount,
        )
      : [];
  });

  connect(event: TournamentEvent): () => void {
    const generation = ++this.generation;
    this.event.set(event);
    this.loading.set(true);
    this.loaded.set(false);
    this.loadError.set(false);
    this.saveError.set(false);
    this.saveConflict.set(false);
    this.dirty.set(false);
    this.saving.set(false);
    this.baseRevision.set(0);
    this.editVersion = 0;
    this.pendingSave = null;
    this.serverSetup.set(null);
    this.teams.set([]);
    this.matchScores.set([]);
    this.finalBrackets.set(null);
    this.finalScores.set([]);
    const unsubscribe = this.repository.watchSetup(
      event,
      (setup) =>
        untracked(() => {
          if (generation !== this.generation) return;
          const first = !this.loaded();
          const revision = setup?.revision ?? 0;
          if (revision < this.baseRevision()) return;
          this.serverSetup.set(setup);
          this.loading.set(false);
          this.loaded.set(true);
          this.loadError.set(false);
          if (!this.dirty() && (first || revision !== this.baseRevision())) {
            this.applySetup(setup, event.teamCount);
          }
        }),
      () =>
        untracked(() => {
          if (generation !== this.generation) return;
          this.loading.set(false);
          this.loadError.set(true);
        }),
    );
    return () => {
      this.clearTimer();
      this.generation++;
      unsubscribe();
    };
  }

  setName(index: number, name: string): boolean {
    if (this.finalBrackets() || (!name.trim() && this.hasScores(index))) return false;
    this.updateTeam(index, (team) => ({ name, group: name.trim() ? team.group : null }));
    return true;
  }

  setGroup(index: number, group: number | null): boolean {
    if (this.finalBrackets()) return false;
    if (group !== this.teams()[index].group && this.hasScores(index)) return false;
    if (group !== null) {
      const target = this.groups().find((item) => item.number === group);
      if (
        !target ||
        !this.teams()[index].name.trim() ||
        (this.teams()[index].group !== group && isGroupFull(target.slots))
      )
        return false;
    }
    this.updateTeam(index, (team) => ({ ...team, group }));
    return true;
  }

  hasScores(index: number): boolean {
    return this.scores().some(({ first, second }) => first === index || second === index);
  }

  setScore(score: EventMatchScore): boolean {
    const { first, second, scoreA, scoreB } = score;
    if (!canRecordMatchScore(this.teams(), score)) return false;

    this.matchScores.update((scores) => {
      const remaining = scores.filter((item) => item.first !== first || item.second !== second);
      return scoreA === null && scoreB === null ? remaining : [...remaining, score];
    });
    this.scheduleSave();
    return true;
  }

  hasDependentFinalScores(
    bracketIndex: number,
    matchNumber: number,
    scoreA: number | null,
    scoreB: number | null,
  ): boolean {
    const bracket = this.finalBrackets()?.[bracketIndex];
    const current = this.finalScores().find(
      (score) => score.bracket === bracketIndex && score.match === matchNumber,
    );
    if (!bracket || !current) return false;
    const currentWinner = current.scoreA > current.scoreB ? 'first' : 'second';
    const nextWinner =
      scoreA === null || scoreB === null || scoreA === scoreB
        ? null
        : scoreA > scoreB
          ? 'first'
          : 'second';
    if (currentWinner === nextWinner) return false;
    const descendants = getFinalMatchDescendants(bracket, matchNumber);
    return this.finalScores().some(
      (score) => score.bracket === bracketIndex && descendants.has(score.match),
    );
  }

  freezeFinalBrackets(): boolean {
    if (this.finalBrackets()) return true;
    const result = createFinalBrackets(this.teams(), this.scores());
    if (result.status !== 'ready') return false;
    this.finalBrackets.set(result.brackets);
    this.scheduleSave();
    return true;
  }

  setFinalScore(
    bracketIndex: number,
    matchNumber: number,
    scoreA: number | null,
    scoreB: number | null,
  ): boolean {
    if (!this.finalBrackets() && !this.freezeFinalBrackets()) return false;
    const brackets = this.finalBrackets();
    const bracket = brackets?.[bracketIndex];
    const participants = bracket
      ? resolveFinalBracketMatches(bracket, bracketIndex, this.finalScores()).get(matchNumber)
      : null;
    if (!brackets || !bracket || !participants?.first || !participants.second) return false;
    const hasNoScore = scoreA === null && scoreB === null;
    if (
      !hasNoScore &&
      (scoreA === null || scoreB === null || !evaluateMatchScore(scoreA, scoreB).valid)
    ) {
      return false;
    }

    let scores = this.finalScores().filter(
      (score) => score.bracket !== bracketIndex || score.match !== matchNumber,
    );
    const current = this.finalScores().find(
      (score) => score.bracket === bracketIndex && score.match === matchNumber,
    );
    const currentWinner = current ? current.scoreA > current.scoreB : null;
    const nextWinner = scoreA !== null && scoreB !== null ? scoreA > scoreB : null;
    const changedWinner = current !== undefined && (hasNoScore || currentWinner !== nextWinner);
    if (changedWinner) {
      const descendants = getFinalMatchDescendants(bracket, matchNumber);
      scores = scores.filter(
        (score) => score.bracket !== bracketIndex || !descendants.has(score.match),
      );
    }
    if (!hasNoScore) {
      if (scoreA === null || scoreB === null) return false;
      scores = [...scores, { bracket: bracketIndex, match: matchNumber, scoreA, scoreB }];
    }
    validateFinalBracketScores(brackets, scores);
    this.finalBrackets.set(brackets);
    this.finalScores.set(scores);
    this.scheduleSave();
    return true;
  }

  async flush(): Promise<boolean> {
    const generation = this.generation;
    this.clearTimer();
    while (this.dirty() || this.pendingSave) {
      if (
        generation !== this.generation ||
        this.conflict() ||
        this.loadError() ||
        this.saveError()
      ) {
        return false;
      }
      if (!this.pendingSave) this.pendingSave = this.saveOnce();
      const pending = this.pendingSave;
      await pending;
      if (this.pendingSave === pending) this.pendingSave = null;
    }
    return generation === this.generation;
  }

  retry(): void {
    this.saveError.set(false);
    void this.flush();
  }

  reload(): void {
    const event = this.event();
    if (!event || !this.canReload() || this.saving()) return;
    this.clearTimer();
    this.applySetup(this.serverSetup(), event.teamCount);
    this.saveConflict.set(false);
    this.saveError.set(false);
  }

  private async saveOnce(): Promise<void> {
    const generation = this.generation;
    const event = this.event();
    if (!event) throw new Error('Cannot save teams without an event.');
    const teams = this.teams().map((team) => ({ ...team, name: team.name.trim() }));
    const scores = this.scores();
    const editVersion = this.editVersion;
    this.saving.set(true);
    try {
      const finalBrackets = this.finalBrackets();
      const revision = finalBrackets
        ? await this.repository.saveSetup(
            event,
            teams,
            this.baseRevision(),
            scores,
            finalBrackets,
            this.finalScores(),
          )
        : await this.repository.saveSetup(event, teams, this.baseRevision(), scores);
      if (generation !== this.generation) return;
      const observed = this.serverSetup();
      this.baseRevision.set(revision);
      if (observed && observed.revision > revision && this.editVersion === editVersion) {
        this.applySetup(observed, event.teamCount);
      } else {
        if (!observed || observed.revision <= revision)
          this.serverSetup.set({
            revision,
            teams,
            scores,
            ...(this.finalBrackets() ? { finalBrackets: this.finalBrackets()! } : {}),
            ...(this.finalBrackets() ? { finalScores: this.finalScores() } : {}),
          });
        this.dirty.set(this.editVersion !== editVersion);
      }
      this.saveConflict.set(false);
    } catch (error) {
      if (generation !== this.generation) return;
      if (error instanceof EventSetupConflictError) this.saveConflict.set(true);
      else this.saveError.set(true);
    } finally {
      if (generation === this.generation) this.saving.set(false);
    }
  }

  private applySetup(setup: EventTeamSetup | null, teamCount: number): void {
    this.teams.set(setup?.teams ?? createEmptyTeams(teamCount));
    this.matchScores.set(setup?.scores ?? []);
    this.finalBrackets.set(setup?.finalBrackets ?? null);
    this.finalScores.set(setup?.finalScores ?? []);
    this.baseRevision.set(setup?.revision ?? 0);
    this.dirty.set(false);
  }

  private updateTeam(index: number, update: (team: EventTeam) => EventTeam): void {
    this.teams.update((teams) =>
      teams.map((team, current) => (current === index ? update(team) : team)),
    );
    this.scheduleSave();
  }

  private scheduleSave(): void {
    this.dirty.set(true);
    this.editVersion++;
    this.saveError.set(false);
    this.clearTimer();
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.flush();
    }, 600);
  }

  private clearTimer(): void {
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = null;
  }
}
