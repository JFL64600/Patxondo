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
import { EventTournament } from './event-tournament';
import { EventFinals } from './event-finals';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  selector: 'app-event-teams',
  imports: [EventTournament, EventFinals],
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
                <label class="visually-hidden" [for]="'team-' + index">
                  {{ text().teamName(index + 1) }}
                </label>
                <input
                  [id]="'team-' + index"
                  [value]="team.name"
                  [placeholder]="text().teamName(index + 1)"
                  [attr.maxlength]="teamNameMaxLength"
                  [disabled]="state.finalBrackets() !== null"
                  (input)="setName(index, $event)"
                  (blur)="flush()"
                />
                <select
                  [attr.aria-label]="text().teamName(index + 1) + ' — ' + text().groups"
                  [disabled]="!team.name.trim() || state.finalBrackets() !== null"
                  (change)="setGroup(index, $event)"
                >
                  <option
                    value=""
                    [attr.aria-label]="text().unassigned"
                    [selected]="team.group === null"
                  >
                    —
                  </option>
                  @for (group of state.groups(); track group.number) {
                    <option
                      [value]="group.number"
                      [attr.aria-label]="text().group(group.number)"
                      [selected]="team.group === group.number"
                      [disabled]="group.number !== team.group && isFull(group.slots)"
                    >
                      {{ group.number }}
                    </option>
                  }
                </select>
              </div>
            }
          </div>
          @if (blockedTeamEdit()) {
            <p role="alert">
              {{ state.finalBrackets() ? text().blockedByFinals : text().blockedTeamEdit }}
            </p>
          }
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
        <section
          id="event-panel-tournament"
          role="tabpanel"
          aria-labelledby="event-tab-tournament"
          tabindex="0"
          [hidden]="activeTab() !== 'tournament'"
        >
          @if (state.loaded()) {
            <app-event-tournament [eventId]="eventKey()" />
          }
        </section>
        <section
          id="event-panel-finals"
          role="tabpanel"
          aria-labelledby="event-tab-finals"
          tabindex="0"
          [hidden]="activeTab() !== 'finals'"
        >
          @if (state.loaded()) {
            <app-event-finals [eventId]="eventKey()" [active]="activeTab() === 'finals'" />
          }
        </section>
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
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .event-detail {
      container-type: inline-size;
      padding: 1.5rem;
      border: 1px solid var(--line);
      border-radius: 0.9rem;
      background: var(--surface);
    }
    .team-list,
    .groups {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
    .team-list {
      gap: 0.75rem;
    }
    @container (min-width: 36rem) {
      .team-list,
      .groups {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @container (min-width: 54rem) {
      .team-list,
      .groups {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    @container (min-width: 72rem) {
      .team-list,
      .groups {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }
    .team-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 3.75rem;
      gap: 0.5rem;
      align-items: stretch;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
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
    .team-row input,
    .team-row select {
      min-width: 0;
      min-height: 2.75rem;
    }
    .team-row select {
      padding-inline: 0.5rem;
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
      flex-wrap: wrap;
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
  `,
})
export class EventTeams {
  readonly event = input.required<TournamentEvent>();
  protected readonly state = inject(EventTeamsStore);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly teamNameMaxLength = TEAM_NAME_MAX_LENGTH;
  protected readonly isFull = isGroupFull;
  protected readonly tabs = ['teamList', 'groups', 'tournament', 'finals'] as const;
  protected readonly activeTab = signal<(typeof this.tabs)[number]>('teamList');
  protected readonly blockedTeamEdit = signal(false);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');
  protected readonly eventKey = computed(() => `${this.event().id}:${this.event().teamCount}`);

  constructor() {
    effect((onCleanup) => {
      this.eventKey();
      const event = untracked(() => this.event());
      this.activeTab.set('teamList');
      this.blockedTeamEdit.set(false);
      onCleanup(untracked(() => this.state.connect(event)));
    });
  }

  protected setName(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const changed = this.state.setName(index, input.value);
    this.blockedTeamEdit.set(!changed);
    if (!changed) input.value = this.state.teams()[index].name;
  }

  protected setGroup(index: number, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const changed = this.state.setGroup(index, select.value ? Number(select.value) : null);
    this.blockedTeamEdit.set(
      !changed && (this.state.finalBrackets() !== null || this.state.hasScores(index)),
    );
    if (!changed) select.value = String(this.state.teams()[index].group ?? '');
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
