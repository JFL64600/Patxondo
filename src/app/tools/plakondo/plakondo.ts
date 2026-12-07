import { Component, computed, inject, signal } from '@angular/core';
import { firebaseProviders } from '../../core/firebase/firebase.providers';
import { LanguageService } from '../../core/preferences/language.service';
import { EventCreation } from '../../shared/events/event-creation';
import { EventsPage, type EventListItem } from '../../shared/events/events-page';
import { TournamentEventsStore } from './core/data/tournament-events.store';
import {
  EVENT_NAME_MAX_LENGTH,
  MAX_TEAM_COUNT,
  isValidEventName,
  isSupportedTeamCount,
} from './core/tournament/event-validation';
import { PLAKONDO_TEXT } from './plakondo-text';

@Component({
  imports: [EventCreation, EventsPage],
  providers: [...firebaseProviders, TournamentEventsStore],
  selector: 'app-plakondo',
  styleUrl: './plakondo.css',
  templateUrl: './plakondo.html',
})
export class Plakondo {
  protected readonly store = inject(TournamentEventsStore);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  protected readonly nameMaxLength = EVENT_NAME_MAX_LENGTH;
  protected readonly maxTeamCount = MAX_TEAM_COUNT;
  protected readonly creating = signal(false);
  protected readonly eventName = signal('');
  protected readonly teamCount = signal<number | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly isDeleting = signal(false);
  protected readonly searchTerm = signal('');
  protected readonly validEvent = computed(() => {
    return isValidEventName(this.eventName()) && isSupportedTeamCount(this.teamCount());
  });
  protected readonly events = computed<readonly EventListItem[]>(() =>
    this.store.events().map((event) => ({
      id: event.id,
      name: event.name,
      description: `${event.teamCount} ${event.teamCount === 1 ? this.text().team : this.text().teamsPlural}`,
      link: `/plakondo/events/${encodeURIComponent(event.id)}`,
    })),
  );

  protected startCreating(): void {
    this.store.clearSaveError();
    this.eventName.set('');
    this.teamCount.set(null);
    this.creating.set(true);
  }

  protected cancelCreating(): void {
    if (this.isSaving()) return;
    this.store.clearSaveError();
    this.creating.set(false);
  }

  protected updateTeamCount(input: HTMLInputElement): void {
    this.teamCount.set(input.value === '' ? null : input.valueAsNumber);
  }

  protected async createEvent(): Promise<void> {
    const teamCount = this.teamCount();
    if (!this.validEvent() || teamCount === null || this.isSaving()) return;
    this.isSaving.set(true);
    try {
      const event = await this.store.create(this.eventName(), teamCount);
      if (event) {
        this.creating.set(false);
        this.searchTerm.set('');
      }
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async removeEvent(event: EventListItem): Promise<void> {
    if (this.isDeleting() || !globalThis.confirm(this.text().confirmDelete(event.name))) {
      return;
    }

    this.isDeleting.set(true);
    try {
      await this.store.remove(event.id);
    } finally {
      this.isDeleting.set(false);
    }
  }
}
