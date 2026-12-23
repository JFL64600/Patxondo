import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ThemeService } from './core/preferences/theme.service';
import { LanguageService } from './core/preferences/language.service';
import { PageTitleService } from './core/navigation/page-title.service';

const HEADER_TEXT = {
  fr: {
    skip: 'Aller au contenu',
    tools: 'Liste des outils',
    portal: 'accueil du portail',
    home: 'accueil',
    events: 'événements',
    language: 'Langue',
    darkMode: 'Mode sombre',
    lightModeAction: 'Activer le mode clair',
    darkModeAction: 'Activer le mode sombre',
  },
  eu: {
    skip: 'Joan edukira',
    tools: 'Tresnen zerrenda',
    portal: 'atariaren hasiera',
    home: 'hasiera',
    events: 'ekitaldiak',
    language: 'Hizkuntza',
    darkMode: 'Modu iluna',
    lightModeAction: 'Aktibatu modu argia',
    darkModeAction: 'Aktibatu modu iluna',
  },
} as const;

@Component({
  imports: [RouterLink, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly preferences = inject(ThemeService);
  protected readonly language = inject(LanguageService);
  protected readonly pageTitle = inject(PageTitleService);
  protected readonly text = computed(() => HEADER_TEXT[this.language.language()]);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly toolName = computed(() => this.tool()?.name ?? null);
  /** On an event page, the tool name leads back to the tool's event list. */
  protected readonly isEventDetail = computed(() => {
    const tool = this.tool();
    return !!tool && new RegExp(`^${tool.path}/events/[^/?#]+`).test(this.url());
  });
  protected readonly toolPath = computed(() => this.tool()?.path ?? '/');
  private readonly tool = computed(() => {
    const url = this.url();
    return TOOLS.find(({ path }) => new RegExp(`^${path}(?:/|\\?|#|$)`).test(url)) ?? null;
  });
}

const TOOLS = [
  { name: 'Plakondo', path: '/plakondo' },
  { name: 'Karaokondo', path: '/karaokondo' },
] as const;
