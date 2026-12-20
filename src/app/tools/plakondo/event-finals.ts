import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import { EventTeamsStore } from './core/data/event-teams.store';
import {
  createCarouselFullscreen,
  handleCarouselKeydown,
  scheduleCarouselAdvance,
} from './core/presentation/fullscreen-carousel';
import { injectMobileLayout } from './core/presentation/mobile-layout';
import {
  createFinalBrackets,
  resolveFinalBracketMatches,
  type FinalMatchParticipants,
  type FinalBracketScore,
} from './core/tournament/final-brackets';
import { isScoreInRange } from './core/tournament/tournament';
import { PLAKONDO_TEXT } from './plakondo-text';
import { ScoreSelect } from './score-select';

type ScorePair = { scoreA: number | null; scoreB: number | null };

@Component({
  selector: 'app-event-finals',
  imports: [NgTemplateOutlet, ScoreSelect],
  host: {
    '[class.presenting]': 'presenting()',
    tabindex: '-1',
    '(document:fullscreenchange)': 'fullscreen.sync()',
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    @let finals = result();
    @if (presentationError(); as error) {
      <p role="alert">{{ error }}</p>
    }
    @if (finals.status !== 'ready') {
      <p role="status">{{ text().finalsWaiting[finals.status] }}</p>
    } @else {
      @if (!presenting() && scoreError()) {
        <p role="alert">{{ text().invalidMatchScore }}</p>
      }
      <div
        [class.show]="presenting()"
        [class.mobile]="mobile()"
        [attr.role]="presenting() ? 'region' : null"
        [attr.aria-roledescription]="presenting() ? 'carousel' : null"
        [attr.aria-label]="presenting() ? text().finals : null"
      >
        <div class="navigation" [class.show-bar]="presenting()">
          <button
            type="button"
            class="step"
            [disabled]="presenting() ? finals.brackets.length < 2 : selected() === 0"
            [attr.aria-label]="text().previousBracket"
            [title]="text().previousBracket"
            (click)="step(-1)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          @if (presenting()) {
            <button
              type="button"
              class="play"
              [attr.aria-pressed]="!playing()"
              [attr.aria-label]="playing() ? text().pause : text().play"
              [title]="playing() ? text().pause : text().play"
              (click)="playing.set(!playing())"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                @if (playing()) {
                  <path d="M8 5v14M16 5v14" />
                } @else {
                  <path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none" />
                }
              </svg>
            </button>
          } @else {
            <select [attr.aria-label]="text().finals" (change)="selectBracket($event)">
              @for (bracket of finals.brackets; track $index; let index = $index) {
                <option [value]="index" [selected]="index === selected()">
                  {{ text().finalBracket(index + 1) }}
                </option>
              }
            </select>
          }
          <button
            type="button"
            class="step"
            [disabled]="
              presenting() ? finals.brackets.length < 2 : selected() === finals.brackets.length - 1
            "
            [attr.aria-label]="text().nextBracket"
            [title]="text().nextBracket"
            (click)="step(1)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          @if (presenting()) {
            <div class="dots">
              @for (bracket of finals.brackets; track $index; let index = $index) {
                <button
                  type="button"
                  class="dot"
                  [class.active]="index === selected()"
                  [attr.aria-current]="index === selected() ? 'true' : null"
                  [attr.aria-label]="text().finalBracket(index + 1)"
                  (click)="selected.set(index)"
                ></button>
              }
            </div>
            <button
              type="button"
              class="close"
              [attr.aria-label]="text().exitFullscreen"
              [title]="text().exitFullscreen"
              (click)="stop()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
              </svg>
            </button>
          } @else if (!mobile()) {
            <button
              type="button"
              class="fullscreen"
              [attr.aria-label]="text().fullscreen"
              [title]="text().fullscreen"
              (click)="start()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
              </svg>
            </button>
          }
        </div>
        <ng-template #slot let-slot>
          @switch (slot.kind) {
            @case ('team') {
              <strong
                [attr.title]="
                  presenting() ? null : text().qualification(slot.team.group, slot.team.position)
                "
                >{{ slot.team.teamName }}</strong
              >
            }
            @case ('bye') {
              <span class="bye">{{ text().bye }}</span>
            }
            @case ('winner') {
              <span>{{ text().matchWinner(slot.match) }}</span>
            }
          }
        </ng-template>
        <ng-template #matchCard let-match>
          <div class="match-card">
            @let resolved = resolvedMatches().get(match.number);
            @let scores = scoresFor(match.number);
            @for (row of scoreRows; track row.slot) {
              @let team = resolved?.[row.slot];
              <div class="slot">
                <span class="slot-name">
                  <ng-container
                    *ngTemplateOutlet="
                      slot;
                      context: {
                        $implicit: team ? { kind: 'team', team } : match[row.slot],
                      }
                    "
                  />
                </span>
                @if (presenting()) {
                  @if (resolved?.score; as saved) {
                    <strong class="slot-score">{{ saved[row.score] }}</strong>
                  }
                } @else if (team && resolved?.first && resolved?.second) {
                  <app-score-select
                    [label]="text().matchScore(match.number, team.teamName)"
                    [score]="scores[row.score]"
                    [opponent]="scores[row.opponent]"
                    [disabled]="state.saving()"
                    (scoreChange)="saveFinalScore(match.number, row.score, $event)"
                  />
                }
              </div>
            }
          </div>
        </ng-template>
        @if (current(); as bracket) {
          <article>
            @if (mobile()) {
              <div class="match-list">
                <div class="navigation">
                  <button
                    type="button"
                    [disabled]="selectedRound() === 0"
                    [attr.aria-label]="text().previousRound"
                    (click)="selectedRound.update((index) => index - 1)"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M15 5l-7 7 7 7" />
                    </svg>
                  </button>
                  <select [attr.aria-label]="text().round" (change)="selectRound($event)">
                    @for (round of bracket.rounds; track $index) {
                      <option [value]="$index" [selected]="$index === selectedRound()">
                        {{ text().finalRound(round.length) }}
                      </option>
                    }
                  </select>
                  <button
                    type="button"
                    [disabled]="selectedRound() >= bracket.rounds.length - 1"
                    [attr.aria-label]="text().nextRound"
                    (click)="selectedRound.update((index) => index + 1)"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
                <ol>
                  @for (match of bracket.rounds[selectedRound()]; track match.number) {
                    <li>
                      <small class="match-label">{{ text().finalMatch(match.number) }}</small>
                      <ng-container *ngTemplateOutlet="matchCard; context: { $implicit: match }" />
                    </li>
                  }
                </ol>
              </div>
            } @else {
              <div class="bracket">
                @for (column of columns(); track $index) {
                  <section
                    class="round"
                    [class.left]="column.side === 'left'"
                    [class.right]="column.side === 'right'"
                    [class.final]="column.side === 'final'"
                  >
                    <h3>{{ text().finalRound(column.matchCount) }}</h3>
                    <ol>
                      @for (match of column.matches; track match.number) {
                        <li>
                          <small class="match-label">{{ text().finalMatch(match.number) }}</small>
                          <ng-container
                            *ngTemplateOutlet="matchCard; context: { $implicit: match }"
                          />
                        </li>
                      }
                    </ol>
                  </section>
                }
              </div>
            }
          </article>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    :host(.presenting) {
      position: fixed;
      inset: 0;
      z-index: 1000;
      overflow: auto;
      background: var(--canvas);
      color: var(--ink);
      padding: clamp(1rem, 3vw, 3rem);
      font-size: clamp(1rem, 1.6vw, 1.6rem);
    }
    .navigation {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .mobile .navigation {
      display: grid;
      grid-template-columns: 3rem minmax(0, 1fr) 3rem;
    }
    .mobile .navigation select {
      min-width: 0;
      width: 100%;
      height: 3rem;
    }
    button,
    select {
      border: 1px solid var(--line);
      border-radius: 0.4rem;
      background: var(--surface);
      color: inherit;
      font: inherit;
      min-height: 2.75rem;
      padding: 0.4rem;
    }
    button {
      min-width: 2.75rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.6;
      cursor: default;
    }
    @media (pointer: coarse) {
      button,
      select {
        min-height: 3rem;
        min-width: 3rem;
      }
    }
    button svg {
      width: 1.5rem;
      height: 1.5rem;
    }
    svg path {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .play path[fill] {
      fill: currentColor;
      stroke: none;
    }
    .fullscreen {
      margin-inline-start: auto;
    }
    .show-bar svg {
      width: 1.4em;
      height: 1.4em;
    }
    .show-bar .play svg {
      width: 1.15em;
      height: 1.15em;
    }
    .dots {
      display: flex;
      gap: 0.4rem;
      margin-inline: auto;
    }
    .dot {
      min-width: 0.9rem;
      width: 0.9rem;
      height: 0.9rem;
      min-height: 0;
      padding: 0;
      border-radius: 50%;
      background: var(--line);
    }
    .dot.active {
      background: var(--accent);
      border-color: var(--accent);
    }
    article {
      margin-top: 0.5rem;
    }
    h3 {
      font-size: 1em;
      margin-top: 0;
    }
    .bracket {
      display: flex;
      gap: 0.75rem;
      overflow-x: auto;
      padding-bottom: 1rem;
    }
    .match-list {
      display: grid;
      gap: 1.25rem;
      margin-top: 1rem;
    }
    .match-list ol {
      gap: 0.75rem;
    }
    .round {
      flex: 1 0 6rem;
      display: flex;
      flex-direction: column;
    }
    :host(:not(.presenting)) .round {
      flex-basis: 9rem;
    }
    .round h3 {
      text-align: center;
    }
    .round.final .match-card {
      border-color: var(--accent);
    }
    ol {
      display: flex;
      flex-direction: column;
      justify-content: space-around;
      gap: 1rem;
      flex: 1;
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .match-label {
      display: block;
      padding-inline: 0.5rem;
    }
    .match-card {
      border: 1px solid var(--line);
      border-radius: 0.5rem;
      padding-inline: 0.5rem;
    }
    .slot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.5rem;
      min-height: 3.5rem;
    }
    .slot-name {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .slot + .slot {
      border-top: 1px solid var(--line);
    }
    small,
    .bye {
      color: var(--muted);
    }
  `,
})
export class EventFinals {
  readonly eventId = input.required<string>();
  readonly active = input(true);
  protected readonly mobile = injectMobileLayout();
  protected readonly state = inject(EventTeamsStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly result = computed(() => {
    const saved = this.state.finalBrackets();
    return saved
      ? { status: 'ready' as const, brackets: saved }
      : createFinalBrackets(this.state.teams(), this.state.scores());
  });
  protected readonly selected = linkedSignal<{ event: string; count: number }, number>({
    source: () => ({ event: this.eventId(), count: this.result().brackets.length }),
    computation: (source, previous) =>
      previous?.source.event === source.event
        ? Math.min(previous.value, Math.max(0, source.count - 1))
        : 0,
  });
  protected readonly current = computed(() => this.result().brackets[this.selected()] ?? null);
  protected readonly selectedRound = linkedSignal<
    { event: string; bracket: number; count: number },
    number
  >({
    source: () => ({
      event: this.eventId(),
      bracket: this.selected(),
      count: this.current()?.rounds.length ?? 0,
    }),
    computation: (source, previous) =>
      previous?.source.event === source.event && previous.source.bracket === source.bracket
        ? Math.min(previous.value, Math.max(0, source.count - 1))
        : 0,
  });
  protected readonly resolvedMatches = computed(() => {
    const bracket = this.current();
    return bracket
      ? resolveFinalBracketMatches(bracket, this.selected(), this.state.finalScores())
      : new Map<number, FinalMatchParticipants>();
  });
  protected readonly scoreRows = [
    { slot: 'first', score: 'scoreA', opponent: 'scoreB' },
    { slot: 'second', score: 'scoreB', opponent: 'scoreA' },
  ] as const;
  private readonly drafts = linkedSignal(() => {
    this.eventId();
    return new Map<string, { scores: ScorePair; base: FinalBracketScore | null; teams: string }>();
  });
  protected readonly columns = computed(() => {
    const bracket = this.current();
    if (!bracket) return [];
    const rounds = bracket.rounds.slice(0, -1);
    return [
      ...rounds.map((round) => ({
        side: 'left',
        matchCount: round.length,
        matches: round.slice(0, round.length / 2),
      })),
      { side: 'final', matchCount: 1, matches: bracket.rounds[bracket.rounds.length - 1] },
      ...rounds
        .slice()
        .reverse()
        .map((round) => ({
          side: 'right',
          matchCount: round.length,
          matches: round.slice(round.length / 2),
        })),
    ];
  });
  protected readonly presenting = signal(false);
  protected readonly playing = signal(true);
  protected readonly presentationError = signal<string | null>(null);
  protected readonly scoreError = signal(false);
  protected readonly fullscreen = createCarouselFullscreen(
    this.host.nativeElement,
    inject(DOCUMENT),
    () => this.stop(),
    (action) =>
      this.presentationError.set(
        action === 'enter' ? this.text().fullscreenFallback : this.text().fullscreenExitError,
      ),
  );

  constructor() {
    effect((onCleanup) => {
      this.eventId();
      onCleanup(() => {
        if (this.presenting()) this.stop();
      });
    });
    effect(() => {
      if (this.presenting() && (this.mobile() || !this.active() || !this.current())) this.stop();
    });
    effect((onCleanup) => {
      if (!this.presenting() || !this.playing() || this.result().brackets.length < 2) return;
      this.selected();
      onCleanup(scheduleCarouselAdvance(() => this.step(1)));
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.presenting()) this.stop();
    });
  }

  protected selectBracket(event: Event): void {
    this.selected.set(Number((event.target as HTMLSelectElement).value));
  }

  protected selectRound(event: Event): void {
    this.selectedRound.set(Number((event.target as HTMLSelectElement).value));
  }

  protected scoresFor(matchNumber: number): ScorePair {
    const match = this.resolvedMatches().get(matchNumber);
    const base = match?.score ?? null;
    const draft = this.drafts().get(`${this.selected()}:${matchNumber}`);
    return draft && draft.base === base && draft.teams === this.teamKey(match)
      ? draft.scores
      : (base ?? { scoreA: null, scoreB: null });
  }

  private teamKey(match: FinalMatchParticipants | undefined): string {
    return `${match?.first?.teamId ?? ''}:${match?.second?.teamId ?? ''}`;
  }

  protected saveFinalScore(matchNumber: number, side: keyof ScorePair, score: number | null): void {
    if (this.presenting()) return;
    this.scoreError.set(false);
    const match = this.resolvedMatches().get(matchNumber);
    if (!match?.first || !match.second) return;
    const key = `${this.selected()}:${matchNumber}`;
    const drafts = new Map(this.drafts());
    const scores = { ...this.scoresFor(matchNumber), [side]: score };
    const { scoreA, scoreB } = scores;
    if (score !== null && !isScoreInRange(score)) {
      this.scoreError.set(true);
      return;
    }
    if ((scoreA === null) !== (scoreB === null)) {
      if (score !== null && !this.state.freezeFinalBrackets()) {
        this.scoreError.set(true);
        return;
      }
      drafts.set(key, { scores, base: match.score, teams: this.teamKey(match) });
      this.drafts.set(drafts);
      return;
    }
    drafts.delete(key);
    this.drafts.set(drafts);
    if (
      this.state.hasDependentFinalScores(this.selected(), matchNumber, scoreA, scoreB) &&
      !globalThis.confirm(this.text().confirmFinalScoreChange)
    ) {
      return;
    }
    if (scoreA === null && !match.score) return;
    this.scoreError.set(!this.state.setFinalScore(this.selected(), matchNumber, scoreA, scoreB));
  }

  protected step(offset: number): void {
    const count = this.result().brackets.length;
    if (count < 1) return;
    this.selected.update((index) =>
      this.presenting()
        ? (index + offset + count) % count
        : Math.max(0, Math.min(index + offset, count - 1)),
    );
  }

  protected start(): void {
    if (this.mobile() || !this.active() || !this.current()) return;
    this.presentationError.set(null);
    this.playing.set(true);
    this.presenting.set(true);
    this.host.nativeElement.focus();
    void this.fullscreen.enter();
  }

  protected stop(): void {
    this.presenting.set(false);
    void this.fullscreen.exit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    handleCarouselKeydown(event, this.presenting(), {
      step: (offset) => this.step(offset),
      togglePlayback: () => this.playing.update((value) => !value),
      exit: () => this.stop(),
    });
  }
}
