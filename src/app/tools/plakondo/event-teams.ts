import {
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  signal,
  untracked,
  viewChildren,
} from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import { EventTeamsStore } from './core/data/event-teams.store';
import type { TournamentEvent } from './core/data/tournament-events.repository';
import { isGroupFull, TEAM_NAME_MAX_LENGTH } from './core/tournament/event-teams';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-event-teams',
  providers: [EventTeamsStore],
  template: `
    @if (state.loaded()) {
      <div
        class="tabs"
        role="tablist"
        [attr.aria-label]="text().setupTabs"
        (keydown)="onTabKeydown($event)"
      >
        @for (tab of tabs; track tab) {
          <button
            #tabButton
            type="button"
            role="tab"
            [id]="'event-tab-' + tab"
            [attr.aria-controls]="'event-panel-' + tab"
            [attr.aria-selected]="activeTab() === tab"
            [tabIndex]="activeTab() === tab ? 0 : -1"
            (click)="activeTab.set(tab)"
          >
            {{ text()[tab] }}
          </button>
        }
      </div>
    }
    <div class="event-detail">
      @if (state.loading()) {
        <p role="status">{{ text().setupLoading }}</p>
      } @else if (state.loadError() && !state.loaded()) {
        <p role="alert">{{ text().setupLoadError }}</p>
      } @else {
        @if (state.loadError()) {
          <p role="alert">{{ text().setupLoadError }}</p>
        }
        <section
          id="event-panel-teamList"
          role="tabpanel"
          aria-labelledby="event-tab-teamList"
          [hidden]="activeTab() !== 'teamList'"
        >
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
                  [disabled]="!team.name.trim()"
                  (change)="setGroup(index, $event)"
                >
                  <option value="" [selected]="team.group === null">
                    {{ text().unassigned }}
                  </option>
                  @for (group of state.groups(); track group.number) {
                    <option
                      [value]="group.number"
                      [selected]="team.group === group.number"
                      [disabled]="group.number !== team.group && isFull(group.slots)"
                    >
                      {{ text().group(group.number) }}
                    </option>
                  }
                </select>
              </div>
            }
          </div>
        </section>
        <section
          id="event-panel-groups"
          role="tabpanel"
          aria-labelledby="event-tab-groups"
          tabindex="0"
          [hidden]="activeTab() !== 'groups'"
        >
          <div class="groups">
            @for (group of state.groups(); track group.number) {
              <article class="group">
                <h2>{{ text().group(group.number) }}</h2>
                <ol>
                  @for (slot of group.slots; track $index) {
                    <li>{{ slot }}</li>
                  }
                </ol>
              </article>
            }
          </div>
        </section>
        @if (state.conflict()) {
          <p role="alert">{{ text().setupConflict }}</p>
          <button type="button" [disabled]="state.saving() || !state.canReload()" (click)="reload()">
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
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .event-detail {
      padding: 1.5rem;
      border: 1px solid var(--line);
      border-radius: 0.9rem;
      background: var(--surface);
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
    .tabs {
      display: flex;
      gap: 1rem;
      margin-bottom: 1.5rem;
      border-bottom: 1px solid var(--line);
    }
    .tabs button {
      padding: 0.8rem 0.25rem;
      border: 0;
      border-bottom: 3px solid transparent;
      border-radius: 0;
      background: none;
      color: var(--muted);
    }
    .tabs button[aria-selected='true'] {
      border-color: var(--accent-strong);
      color: var(--accent-strong);
      font-weight: 700;
    }
    .save-status {
      margin-top: 1rem;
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
    .group h2 {
      margin: 0 0 0.75rem;
      font-size: 1rem;
    }
    .group ol {
      margin: 0;
      padding-left: 1.5rem;
    }
    .group li {
      min-height: calc(1lh + 0.5rem);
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
  protected readonly tabs = ['teamList', 'groups'] as const;
  protected readonly activeTab = signal<(typeof this.tabs)[number]>('teamList');
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');
  private readonly eventKey = computed(() => `${this.event().id}:${this.event().teamCount}`);

  constructor() {
    effect((onCleanup) => {
      this.eventKey();
      const event = untracked(() => this.event());
      this.activeTab.set('teamList');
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

  protected onTabKeydown(event: KeyboardEvent): void {
    const count = this.tabs.length;
    const current = this.tabs.indexOf(this.activeTab());
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
        next = (current + count - 1) % count;
        break;
      case 'ArrowRight':
        next = (current + 1) % count;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.activeTab.set(this.tabs[next]);
    this.tabButtons()[next]?.nativeElement.focus();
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
