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
import { withEventMatchScores } from './core/tournament/event-teams';
import { createRoundRobinMatches, rankRoundRobin } from './core/tournament/tournament';
import { PLAKONDO_TEXT } from './plakondo-text';
import { ScoreSelect } from './score-select';

@Component({
  selector: 'app-event-tournament',
  imports: [NgTemplateOutlet, ScoreSelect],
  host: {
    '[class.presenting]': 'presenting()',
    '(document:fullscreenchange)': 'fullscreen.sync()',
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    <ng-template #standingsTable let-rows>
      <table
        [attr.aria-label]="text().standings"
        [attr.title]="presenting() ? null : text().standings"
      >
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{{ text().teamHeading }}</th>
            @for (column of text().standingColumns; track column.short) {
              <th scope="col" [attr.aria-label]="column.full">
                <abbr [title]="column.full">{{ column.short }}</abbr>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (team of rows; track team.teamId; let index = $index) {
            <tr>
              <td>{{ index + 1 }}</td>
              <th scope="row">{{ team.teamName }}</th>
              <td>{{ team.wins }}</td>
              <td>{{ team.bonuses }}</td>
              <td>{{ team.pointsConcededOnWins }}</td>
              <td>{{ team.totalPoints }}</td>
            </tr>
          }
        </tbody>
      </table>
    </ng-template>
    @if (presentationError(); as error) {
      <p role="alert">{{ error }}</p>
    }
    @if (presenting()) {
      <div
        class="show"
        role="region"
        aria-roledescription="carousel"
        [attr.aria-label]="text().tournament"
      >
        <div class="show-bar">
          <button
            type="button"
            class="step"
            (click)="step(-1)"
            [disabled]="slides().length < 2"
            [attr.aria-label]="text().previousGroup"
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path
                d="M15 5l-7 7 7 7"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            class="play"
            (click)="playing.set(!playing())"
            [attr.aria-pressed]="!playing()"
            [attr.aria-label]="playing() ? text().pause : text().play"
            [title]="playing() ? text().pause : text().play"
          >
            @if (playing()) {
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M8 5v14M16 5v14"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="3"
                  stroke-linecap="round"
                />
              </svg>
            } @else {
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m8 5 12 7-12 7z" fill="currentColor" />
              </svg>
            }
          </button>
          <button
            type="button"
            class="step"
            (click)="step(1)"
            [disabled]="slides().length < 2"
            [attr.aria-label]="text().nextGroup"
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path
                d="M9 5l7 7-7 7"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
          <div class="dots">
            @for (number of slides(); track number; let index = $index) {
              <button
                type="button"
                class="dot"
                [class.active]="index === slideIndex()"
                [attr.aria-current]="index === slideIndex() ? 'true' : null"
                [attr.aria-label]="text().group(number)"
                (click)="slideIndex.set(index)"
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
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </div>
        @if (slide(); as current) {
          <h2 class="show-title" aria-live="polite">{{ text().group(current.number) }}</h2>
          <div class="overview">
            <section>
              @if (current.matches.length === 0) {
                <p class="show-empty">{{ text().notEnoughTeams }}</p>
              }
              <ol class="results" [attr.aria-label]="text().matches">
                @for (match of current.matches; track match.teamAId + ':' + match.teamBId) {
                  <li>
                    <span
                      [class.winner]="
                        match.scoreA !== null &&
                        match.scoreB !== null &&
                        match.scoreA > match.scoreB
                      "
                      >{{ match.nameA }}</span
                    >
                    <strong>{{ match.scoreA ?? '–' }}</strong>
                    <strong>{{ match.scoreB ?? '–' }}</strong>
                    <span
                      [class.winner]="
                        match.scoreA !== null &&
                        match.scoreB !== null &&
                        match.scoreB > match.scoreA
                      "
                      >{{ match.nameB }}</span
                    >
                  </li>
                }
              </ol>
            </section>
            <section>
              <ng-container
                *ngTemplateOutlet="standingsTable; context: { $implicit: current.standings }"
              />
            </section>
          </div>
        } @else {
          <p>{{ text().notEnoughTeams }}</p>
        }
      </div>
    } @else {
      <div class="navigation">
        <button
          type="button"
          class="icon"
          [disabled]="group() <= 1"
          [attr.aria-label]="text().previousGroup"
          [title]="text().previousGroup"
          (click)="goToGroup(group() - 1)"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path
              d="M15 5l-7 7 7 7"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <select [attr.aria-label]="text().groups" (change)="selectGroup($event)">
          @for (item of state.groups(); track item.number) {
            <option [value]="item.number" [selected]="group() === item.number">
              {{ text().group(item.number) }}
            </option>
          }
        </select>
        <button
          type="button"
          class="icon"
          [disabled]="group() >= state.groups().length"
          [attr.aria-label]="text().nextGroup"
          [title]="text().nextGroup"
          (click)="goToGroup(group() + 1)"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path
              d="M9 5l7 7-7 7"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        @if (!mobile()) {
          <button
            type="button"
            class="icon fullscreen"
            [attr.aria-label]="text().fullscreen"
            [title]="text().fullscreen"
            (click)="start()"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        }
      </div>
      @if (matches().length === 0) {
        <p>{{ text().notEnoughTeams }}</p>
      } @else {
        <div class="overview">
          <section>
            <ol class="matches" [attr.aria-label]="text().matches" [title]="text().matches">
              @for (
                match of matches();
                track match.teamAId + ':' + match.teamBId;
                let index = $index
              ) {
                <li>
                  <span>{{ match.nameA }}</span>
                  @for (side of sides; track side) {
                    <app-score-select
                      [label]="
                        text().matchScore(index + 1, match[side === 'scoreA' ? 'nameA' : 'nameB'])
                      "
                      [score]="match[side]"
                      [opponent]="match[side === 'scoreA' ? 'scoreB' : 'scoreA']"
                      (scoreChange)="setScore(match, side, $event)"
                    />
                  }
                  <span>{{ match.nameB }}</span>
                </li>
              }
            </ol>
            @if (invalidScore()) {
              <p role="alert">{{ text().invalidMatchScore }}</p>
            }
          </section>
          <section>
            <ng-container *ngTemplateOutlet="standingsTable; context: { $implicit: standings() }" />
          </section>
        </div>
      }
    }
  `,
  styles: `
    :host(.presenting) {
      position: fixed;
      inset: 0;
      z-index: 1000;
      overflow: auto;
      background: var(--canvas);
      color: var(--ink);
      padding: clamp(1rem, 3vw, 3rem);
      font-size: clamp(1rem, 1.6vw, 1.6rem);
      container-type: inline-size;
    }
    .show-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .show-bar button {
      font-size: inherit;
      min-width: 2.75rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .show-bar .play svg {
      width: 1.15em;
      height: 1.15em;
    }
    .show-bar .step svg {
      width: 1.4em;
      height: 1.4em;
    }
    .dots {
      display: flex;
      gap: 0.4rem;
      margin-inline: auto;
    }
    .dot {
      width: 0.9rem;
      min-width: 0.9rem !important;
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
    .show-title {
      font-size: 2em;
      color: var(--accent);
      margin: 1rem 0 0.5rem;
    }
    .results {
      display: grid;
      gap: 0.6em;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .results li {
      display: grid;
      align-items: center;
      grid-template-columns: minmax(0, 1fr) 2.2em 2.2em minmax(0, 1fr);
      gap: 0.5em;
    }
    .results strong {
      text-align: center;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 0.3em;
      padding: 0.15em 0;
    }
    .results span {
      overflow-wrap: anywhere;
    }
    .results span:first-child {
      text-align: end;
    }
    .winner {
      font-weight: 700;
      color: var(--accent);
    }
    .navigation {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }
    button,
    select {
      border: 1px solid var(--line);
      border-radius: 0.4rem;
      background: var(--surface);
      color: inherit;
      min-height: 2.75rem;
      padding: 0.4rem;
    }
    button:disabled {
      opacity: 0.6;
    }
    .navigation .icon {
      min-width: 2.75rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
    }
    .navigation .fullscreen {
      margin-inline-start: auto;
    }
    .overview {
      display: grid;
      gap: 1.5rem;
    }
    @container (min-width: 48rem) {
      .overview {
        grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
      }
    }
    .navigation + .overview {
      margin-top: 1rem;
    }
    .matches {
      display: grid;
      gap: 0.5rem;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .matches li {
      display: grid;
      align-items: center;
      grid-template-columns: minmax(0, 1fr) auto auto minmax(0, 1fr);
      gap: 0.35rem;
    }
    .matches span {
      overflow-wrap: anywhere;
    }
    .matches span:first-child {
      text-align: end;
    }
    table {
      border-collapse: collapse;
      width: 100%;
    }
    th,
    td {
      border-bottom: 1px solid var(--line);
      padding: 0.35rem 0.25rem;
      text-align: center;
    }
    th:nth-child(2) {
      text-align: start;
      overflow-wrap: anywhere;
    }
    abbr {
      text-decoration: none;
    }
    @media (pointer: coarse) {
      button,
      select {
        min-height: 3rem;
      }
      .navigation .icon {
        min-width: 3rem;
      }
    }
    @media (max-width: 40rem) {
      .navigation {
        position: sticky;
        top: 0;
        z-index: 1;
        background: var(--canvas);
        padding-block: 0.5rem;
      }
      .navigation select {
        flex: 1;
      }
      .matches li {
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 0.6rem;
        padding: 0.5rem;
      }
    }
  `,
})
export class EventTournament {
  readonly eventId = input.required<string>();
  protected readonly mobile = injectMobileLayout();
  protected readonly state = inject(EventTeamsStore);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly group = linkedSignal(() => {
    this.eventId();
    return 1;
  });
  protected readonly invalidScore = signal(false);
  protected readonly sides = ['scoreA', 'scoreB'] as const;
  private readonly teams = computed(() => this.groupTeams(this.group()));
  protected readonly matches = computed(() => this.buildMatches(this.teams()));
  protected readonly standings = computed(() => rankRoundRobin(this.teams(), this.matches()));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly presenting = signal(false);
  protected readonly playing = signal(true);
  protected readonly presentationError = signal<string | null>(null);
  protected readonly fullscreen = createCarouselFullscreen(
    this.host.nativeElement,
    inject(DOCUMENT),
    () => this.stop(),
    (action) =>
      this.presentationError.set(
        action === 'enter' ? this.text().fullscreenFallback : this.text().fullscreenExitError,
      ),
  );
  protected readonly slides = computed(() =>
    this.state
      .groups()
      .map((item) => item.number)
      .filter((number) => this.groupTeams(number).length > 0),
  );
  protected readonly slideIndex = signal(0);
  protected readonly slide = computed(() => {
    const number = this.slides()[this.slideIndex()];
    if (number === undefined) return null;
    const teams = this.groupTeams(number);
    const matches = this.buildMatches(teams);
    return { number, matches, standings: rankRoundRobin(teams, matches) };
  });

  constructor() {
    effect(() => {
      if (this.presenting() && this.mobile()) this.stop();
    });
    effect((onCleanup) => {
      if (!this.presenting() || !this.playing() || this.slides().length < 2) return;
      this.slideIndex();
      onCleanup(scheduleCarouselAdvance(() => this.step(1)));
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.presenting()) this.stop();
    });
  }

  protected start(): void {
    if (this.mobile()) return;
    const index = this.slides().indexOf(this.group());
    this.presentationError.set(null);
    this.slideIndex.set(Math.max(index, 0));
    this.playing.set(true);
    this.presenting.set(true);
    void this.fullscreen.enter();
  }

  protected stop(): void {
    this.presenting.set(false);
    void this.fullscreen.exit();
  }

  protected step(offset: number): void {
    const count = this.slides().length;
    if (count === 0) return;
    this.slideIndex.update((index) => (index + offset + count) % count);
  }

  protected onKeydown(event: KeyboardEvent): void {
    handleCarouselKeydown(event, this.presenting(), {
      step: (offset) => this.step(offset),
      togglePlayback: () => this.playing.update((value) => !value),
      exit: () => this.stop(),
    });
  }

  private groupTeams(number: number) {
    return this.state
      .teams()
      .flatMap((team, index) =>
        team.group === number ? [{ id: String(index), name: team.name }] : [],
      );
  }

  private buildMatches(teams: { id: string; name: string }[]) {
    const allTeams = this.state.teams();
    const matches = createRoundRobinMatches(teams);
    // Keep the legacy order, with disjoint pairs in each round of a full group.
    const ordered =
      matches.length === 6 ? [0, 5, 1, 4, 2, 3].map((index) => matches[index]) : matches;
    return withEventMatchScores(ordered, this.state.scores()).map((match) => ({
      ...match,
      nameA: allTeams[Number(match.teamAId)].name,
      nameB: allTeams[Number(match.teamBId)].name,
    }));
  }

  protected selectGroup(event: Event): void {
    this.goToGroup(Number((event.target as HTMLSelectElement).value));
  }

  protected goToGroup(number: number): void {
    this.group.set(number);
    this.invalidScore.set(false);
  }

  protected setScore(
    match: ReturnType<typeof this.matches>[number],
    side: (typeof this.sides)[number],
    score: number | null,
  ): void {
    const changed = this.state.setScore({
      first: Number(match.teamAId),
      second: Number(match.teamBId),
      scoreA: match.scoreA,
      scoreB: match.scoreB,
      [side]: score,
    });
    this.invalidScore.set(!changed);
  }
}
