import { NgTemplateOutlet } from '@angular/common';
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
  createRoundRobinMatches,
  MAX_SCORE,
  MIN_SCORE,
  rankRoundRobin,
} from './core/tournament/tournament';
import { PLAKONDO_TEXT } from './plakondo-text';

const SLIDE_DURATION_MS = 5000;

@Component({
  selector: 'app-event-tournament',
  imports: [NgTemplateOutlet],
  host: {
    '[class.presenting]': 'presenting()',
    '(document:fullscreenchange)': 'onFullscreenChange()',
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    <ng-template #standingsTable let-rows let-labelId="labelId">
      <table [attr.aria-labelledby]="labelId">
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
              <h3>{{ text().matches }}</h3>
              @if (current.matches.length === 0) {
                <p class="show-empty">{{ text().notEnoughTeams }}</p>
              }
              <ol class="results">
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
              <h3 id="show-standings">{{ text().standings }}</h3>
              <ng-container
                *ngTemplateOutlet="
                  standingsTable;
                  context: { $implicit: current.standings, labelId: 'show-standings' }
                "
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
      </div>
      @if (matches().length === 0) {
        <p>{{ text().notEnoughTeams }}</p>
      } @else {
        <div class="overview">
          <section>
            <h2>{{ text().matches }}</h2>
            <ol class="matches">
              @for (
                match of matches();
                track match.teamAId + ':' + match.teamBId;
                let index = $index
              ) {
                <li>
                  <span>{{ match.nameA }}</span>
                  @for (side of sides; track side) {
                    <select
                      [attr.aria-label]="
                        text().matchScore(index + 1, match[side === 'scoreA' ? 'nameA' : 'nameB'])
                      "
                      (change)="setScore(match, side, $event)"
                    >
                      <option value="" [selected]="match[side] === null">—</option>
                      @for (points of scoreOptions; track points) {
                        <option
                          [value]="points"
                          [selected]="match[side] === points"
                          [disabled]="match[side === 'scoreA' ? 'scoreB' : 'scoreA'] === points"
                        >
                          {{ points }}
                        </option>
                      }
                    </select>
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
            <h2 id="group-standings">{{ text().standings }}</h2>
            <ng-container
              *ngTemplateOutlet="
                standingsTable;
                context: { $implicit: standings(), labelId: 'group-standings' }
              "
            />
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
    h3 {
      font-size: 1.2em;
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
    h2 {
      font-size: 1.1rem;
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
  `,
})
export class EventTournament {
  readonly eventId = input.required<string>();
  protected readonly state = inject(EventTeamsStore);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly group = linkedSignal(() => {
    this.eventId();
    return 1;
  });
  protected readonly invalidScore = signal(false);
  protected readonly sides = ['scoreA', 'scoreB'] as const;
  protected readonly scoreOptions = Array.from(
    { length: MAX_SCORE - MIN_SCORE + 1 },
    (_, index) => index + MIN_SCORE,
  );
  private readonly teams = computed(() => this.groupTeams(this.group()));
  protected readonly matches = computed(() => this.buildMatches(this.teams()));
  protected readonly standings = computed(() => rankRoundRobin(this.teams(), this.matches()));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly presenting = signal(false);
  protected readonly playing = signal(true);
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
    effect((onCleanup) => {
      if (!this.presenting() || !this.playing() || this.slides().length < 2) return;
      this.slideIndex();
      const timer = setTimeout(() => this.step(1), SLIDE_DURATION_MS);
      onCleanup(() => clearTimeout(timer));
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.presenting()) this.stop();
    });
  }

  protected start(): void {
    const index = this.slides().indexOf(this.group());
    this.slideIndex.set(Math.max(index, 0));
    this.playing.set(true);
    this.presenting.set(true);
    this.host.nativeElement.requestFullscreen?.().catch(() => {});
  }

  protected stop(): void {
    this.presenting.set(false);
    if (document.fullscreenElement === this.host.nativeElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  protected step(offset: number): void {
    const count = this.slides().length;
    if (count === 0) return;
    this.slideIndex.update((index) => (index + offset + count) % count);
  }

  protected onFullscreenChange(): void {
    if (this.presenting() && !document.fullscreenElement) this.presenting.set(false);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!this.presenting()) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => this.step(-1),
      ArrowRight: () => this.step(1),
      ' ': () => this.playing.update((value) => !value),
      Escape: () => this.stop(),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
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
    const scores = new Map(
      this.state.scores().map((score) => [`${score.first}:${score.second}`, score]),
    );
    const matches = createRoundRobinMatches(teams);
    // Keep the legacy order, with disjoint pairs in each round of a full group.
    const ordered =
      matches.length === 6 ? [0, 5, 1, 4, 2, 3].map((index) => matches[index]) : matches;
    return ordered.map((match) => {
      const score = scores.get(`${match.teamAId}:${match.teamBId}`);
      return {
        ...match,
        nameA: allTeams[Number(match.teamAId)].name,
        nameB: allTeams[Number(match.teamBId)].name,
        scoreA: score?.scoreA ?? null,
        scoreB: score?.scoreB ?? null,
      };
    });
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
    event: Event,
  ): void {
    const select = event.target as HTMLSelectElement;
    const changed = this.state.setScore({
      first: Number(match.teamAId),
      second: Number(match.teamBId),
      scoreA: match.scoreA,
      scoreB: match.scoreB,
      [side]: select.value === '' ? null : Number(select.value),
    });
    this.invalidScore.set(!changed);
    if (!changed) select.value = String(match[side] ?? '');
  }
}
