import { Component, computed, inject, input, model, output } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import { EventCard } from './event-card';
import { EVENT_TEXT } from './event-text';

export interface EventListItem {
  readonly id: string;
  readonly name: string;
  readonly link: string;
  readonly description?: string;
}

@Component({
  selector: 'app-events-page',
  imports: [EventCard],
  templateUrl: './events-page.html',
  styleUrl: './events-page.css',
})
export class EventsPage {
  readonly heading = input<string>();
  readonly canCreate = input(true);
  readonly events = input.required<readonly EventListItem[]>();
  readonly creating = input(false);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly canRemove = input(false);
  readonly removing = input(false);
  /** Builds the confirmation asked before emitting `remove`. */
  readonly confirmRemove = input<(name: string) => string>();
  readonly query = model('');
  readonly create = output<void>();
  readonly remove = output<EventListItem>();

  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => EVENT_TEXT[this.language.language()]);
  protected readonly filteredEvents = computed(() => {
    const language = this.language.language();
    const query = this.query().trim().toLocaleLowerCase(language);
    return this.events().filter((event) => event.name.toLocaleLowerCase(language).includes(query));
  });

  protected requestRemove(event: EventListItem): void {
    const confirmation = this.confirmRemove();
    if (this.removing() || (confirmation && !globalThis.confirm(confirmation(event.name)))) return;
    this.remove.emit(event);
  }
}
