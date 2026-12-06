import { Component, computed, effect, HostListener, inject, input, untracked } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import { EventTeamsStore } from './core/data/event-teams.store';
import type { TournamentEvent } from './core/data/tournament-events.repository';
import { isGroupFull, TEAM_NAME_MAX_LENGTH } from './core/tournament/event-teams';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-event-teams',
  providers: [EventTeamsStore],
  template: `
    @if (state.loading()) {
      <p role="status">{{ text().setupLoading }}</p>
    } @else if (state.loadError() && !state.loaded()) {
      <p role="alert">{{ text().setupLoadError }}</p>
    } @else {
      @if (state.loadError()) {
        <p role="alert">{{ text().setupLoadError }}</p>
      }
      <section class="setup-section" aria-labelledby="team-list-title">
        <h2 id="team-list-title">{{ text().teamList }}</h2>
        <div class="team-list">
          @for (team of state.teams(); track $index; let index = $index) {
            <div class="team-row">
              <label [for]="'team-' + index">{{ text().teamName(index + 1) }}</label>
              <input
                [id]="'team-' + index"
                [value]="team.name"
                [attr.maxlength]="teamNameMaxLength"
                (input)="setName(index, $event)"
                (blur)="flush()"
              />
              <select
                [attr.aria-label]="text().teamName(index + 1) + ' — ' + text().groups"
                [value]="team.group ?? ''"
                [disabled]="!team.name.trim()"
                (change)="setGroup(index, $event)"
              >
                <option value="">{{ text().unassigned }}</option>
                @for (group of state.groups(); track group.number) {
                  <option
                    [value]="group.number"
                    [disabled]="group.number !== team.group && isFull(group.slots)"
                  >
                    {{ text().group(group.number) }}
                  </option>
                }
              </select>
            </div>
          }
        </div>
        @if (state.conflict()) {
          <p role="alert">{{ text().setupConflict }}</p>
          <button
            type="button"
            [disabled]="state.saving() || !state.canReload()"
            (click)="reload()"
          >
            {{ text().reloadTeams }}
          </button>
        } @else if (state.saveError()) {
          <p role="alert">{{ text().setupSaveError }}</p>
          <button type="button" (click)="state.retry()">{{ text().retrySave }}</button>
        }
        @if (state.saving() || state.dirty()) {
          <p class="save-status" role="status">
            {{ state.saving() ? text().savingTeams : text().unsavedTeams }}
          </p>
        }
      </section>
      <section class="setup-section" aria-labelledby="groups-title">
        <h2 id="groups-title">{{ text().groups }}</h2>
        <div class="groups">
          @for (group of state.groups(); track group.number) {
            <article class="group">
              <h3>{{ text().group(group.number) }}</h3>
              <ol>
                @for (slot of group.slots; track $index) {
                  <li [class.empty]="slot === null">{{ slot ?? text().emptySlot }}</li>
                }
              </ol>
            </article>
          }
        </div>
      </section>
    }
  `,
  styles: `
    .setup-section {
      margin-top: 2rem;
    }
    .setup-section:first-of-type {
      margin-top: 0;
    }
    h2 {
      font-size: 1.15rem;
    }
    .team-list {
      display: grid;
      gap: 0.75rem;
    }
    .team-row {
      display: grid;
      grid-template-columns: minmax(5rem, auto) minmax(0, 1fr) minmax(8rem, 12rem);
      gap: 0.75rem;
      align-items: center;
    }
    input,
    select,
    button {
      font: inherit;
      padding: 0.6rem;
      border: 1px solid var(--line);
      border-radius: 0.4rem;
      background: var(--surface);
      color: inherit;
    }
    button {
      cursor: pointer;
      color: var(--accent-strong);
    }
    button:disabled {
      cursor: default;
      opacity: 0.6;
    }
    .save-status {
      margin-top: 1rem;
      color: var(--muted);
    }
    .empty {
      color: var(--muted);
    }
    .groups {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
      gap: 1rem;
    }
    .group {
      border: 1px solid var(--line);
      border-radius: 0.75rem;
      padding: 1rem;
    }
    .group h3 {
      margin: 0 0 0.75rem;
      font-size: 1rem;
    }
    .group ol {
      margin: 0;
      padding-left: 1.5rem;
    }
    .group li {
      padding: 0.25rem 0;
      overflow-wrap: anywhere;
    }
    [role='alert'] {
      color: var(--accent-strong);
    }
    @media (max-width: 36rem) {
      .team-row {
        grid-template-columns: 1fr;
        gap: 0.3rem;
      }
    }
  `,
})
export class EventTeams {
  readonly event = input.required<TournamentEvent>();
  protected readonly state = inject(EventTeamsStore);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly teamNameMaxLength = TEAM_NAME_MAX_LENGTH;
  protected readonly isFull = isGroupFull;
  private readonly eventKey = computed(() => `${this.event().id}:${this.event().teamCount}`);

  constructor() {
    effect((onCleanup) => {
      this.eventKey();
      const event = untracked(() => this.event());
      onCleanup(untracked(() => this.state.connect(event)));
    });
  }

  protected setName(index: number, event: Event): void {
    this.state.setName(index, (event.target as HTMLInputElement).value);
  }

  protected setGroup(index: number, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.state.setGroup(index, value ? Number(value) : null);
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (this.state.dirty() || this.state.saving()) event.preventDefault();
  }

  flush(): Promise<boolean> {
    return this.state.flush();
  }

  protected reload(): void {
    if (!this.state.canReload() || !globalThis.confirm(this.text().confirmReloadTeams)) return;
    this.state.reload();
  }
}
