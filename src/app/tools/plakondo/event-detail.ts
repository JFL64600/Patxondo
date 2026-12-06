import { Component, computed, effect, inject, OnDestroy, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { firebaseProviders } from '../../core/firebase/firebase.providers';
import { PageTitleService } from '../../core/navigation/page-title.service';
import { LanguageService } from '../../core/preferences/language.service';
import { TournamentEventsStore } from './core/data/tournament-events.store';
import { PLAKONDO_TEXT } from './plakondo-text';
import { EventTeams } from './event-teams';

@Component({
  imports: [EventTeams],
  providers: [...firebaseProviders, TournamentEventsStore],
  template: `
    <section class="event-page">
      @if (event(); as current) {
        <section class="event-detail">
          <app-event-teams [event]="current" />
        </section>
      } @else if (store.loading()) {
        <p role="status">{{ text().loading }}</p>
      } @else if (store.error(); as error) {
        <p role="alert">{{ error }}</p>
      } @else {
        <p role="alert">{{ text().missing }}</p>
      }
    </section>
  `,
  styles: `
    .event-page {
      max-width: 60rem;
      margin: 0 auto;
      padding: 2rem;
    }
    .event-detail {
      padding: 1.5rem;
      border: 1px solid var(--line);
      border-radius: 0.9rem;
      background: var(--surface);
    }
    @media (max-width: 36rem) {
      .event-page {
        padding: 1.25rem;
      }
    }
  `,
})
export class EventDetail implements OnDestroy {
  protected readonly store = inject(TournamentEventsStore);
  private readonly pageTitle = inject(PageTitleService);
  private readonly teams = viewChild(EventTeams);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => PLAKONDO_TEXT[this.language.language()]);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly event = computed(() => {
    const id = this.params().get('id');
    return this.store.events().find((event) => event.id === id) ?? null;
  });
  constructor() {
    effect(() => this.pageTitle.title.set(this.event()?.name ?? null));
  }

  async canLeave(): Promise<boolean> {
    const saved = await (this.teams()?.flush() ?? Promise.resolve(true));
    return saved || globalThis.confirm(this.text().confirmLeave);
  }

  ngOnDestroy(): void {
    this.pageTitle.title.set(null);
  }
}
