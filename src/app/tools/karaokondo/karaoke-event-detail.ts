import { Component, computed, effect, inject, OnDestroy, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { distinctUntilChanged, map, switchMap } from 'rxjs';
import { PageTitleService } from '../../core/navigation/page-title.service';
import { LanguageService } from '../../core/preferences/language.service';
import { EventTabs } from '../../shared/events/event-tabs';
import { scanClips, selectedFolderName, type KaraokeEvent } from './core/karaoke-event';
import { KARAOKE_EVENTS, KaraokeFolderMismatch } from './core/karaoke-events.repository';
import { eventState, eventWriteError } from './core/karaoke-events-state';
import { KaraokeFolderAccess, type LocalFolder } from './core/karaoke-folder-access';
import {
  normalizeName,
  PARTICIPANT_NAME_MAX_LENGTH,
  validateParticipantName,
  type ParticipantNameError,
} from './core/karaokondo-session';
import { KARAOKE_EVENTS_TEXT } from './karaoke-events-text';
import { KARAOKONDO_TEXT } from './karaokondo-text';

type FolderError = 'wrongFolder' | 'folderEmpty' | 'folderUnavailable';

class FolderIssue extends Error {
  constructor(readonly key: FolderError) {
    super(key);
  }
}

@Component({
  imports: [EventTabs],
  templateUrl: './karaoke-event-detail.html',
  styleUrl: './karaoke-events.css',
})
export class KaraokeEventDetail implements OnDestroy {
  private readonly pageTitle = inject(PageTitleService);
  private readonly repository = inject(KARAOKE_EVENTS);
  private readonly route = inject(ActivatedRoute);
  private readonly folders = inject(KaraokeFolderAccess);
  private readonly language = inject(LanguageService);
  private readonly eventId = this.route.paramMap.pipe(
    map((params) => params.get('id') ?? ''),
    distinctUntilChanged(),
  );
  protected readonly text = computed(() => KARAOKE_EVENTS_TEXT[this.language.language()]);
  protected readonly common = computed(() => KARAOKONDO_TEXT[this.language.language()]);
  protected readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.language.language(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
  );
  protected readonly state = toSignal(
    this.eventId.pipe(switchMap((id) => eventState(this.repository.observe(id)))),
    { requireSync: true },
  );
  protected readonly tabs = ['catalogue', 'participants', 'programme', 'history'] as const;
  protected readonly tab = signal<(typeof this.tabs)[number]>('catalogue');
  protected readonly tabItems = computed(() =>
    this.tabs.map((id) => ({
      id,
      label: this.text()[id],
      ...(id === 'catalogue' && {
        action: { label: this.text().refresh, disabled: this.busy(), busy: this.refreshing() },
      }),
    })),
  );
  protected readonly maxNameLength = PARTICIPANT_NAME_MAX_LENGTH;
  protected readonly busy = signal(false);
  protected readonly refreshing = signal(false);
  protected readonly error = signal<{
    id: string;
    key: ParticipantNameError | FolderError | 'selectionRequired' | 'writeError' | 'tooLarge';
  } | null>(null);
  protected readonly history = computed(() => {
    const state = this.state();
    return state.status === 'ready' && state.value
      ? [...state.value.history].sort((a, b) => b.playedAt - a.playedAt || a.id.localeCompare(b.id))
      : [];
  });

  constructor() {
    effect(() => {
      const state = this.state();
      this.pageTitle.title.set(state.status === 'ready' ? (state.value?.name ?? null) : null);
    });
  }

  ngOnDestroy(): void {
    this.pageTitle.title.set(null);
  }

  /** Rereads the event's source folder, without offering to choose a different one. */
  protected async refresh(event: KaraokeEvent, input: HTMLInputElement): Promise<void> {
    if (this.busy()) return;
    this.tab.set('catalogue');
    if (!this.folders.canRemember) {
      // Must open synchronously, while the click still counts as a user gesture.
      input.click();
      return;
    }
    await this.write(event.id, async () => {
      const folder = (await this.reopen(event.id)) ?? (await this.folders.pick());
      if (folder) await this.applyRefresh(event, folder);
    });
  }

  protected async refreshFrom(event: KaraokeEvent, input: HTMLInputElement): Promise<void> {
    const files = Array.from(input.files ?? []);
    input.value = '';
    const name = selectedFolderName(files);
    if (!name || this.busy()) return;
    await this.write(event.id, () => this.applyRefresh(event, { name, files }));
  }

  private async reopen(id: string): Promise<LocalFolder | null> {
    try {
      return await this.folders.reopen(id);
    } catch {
      throw new FolderIssue('folderUnavailable');
    }
  }

  private async applyRefresh(event: KaraokeEvent, folder: LocalFolder): Promise<void> {
    if (folder.name !== event.sourceFolder) throw new FolderIssue('wrongFolder');
    const clips = scanClips(folder.files);
    if (!clips.length) throw new FolderIssue('folderEmpty');
    this.refreshing.set(true);
    try {
      await this.repository.refreshClips(event.id, event.sourceFolder, clips);
    } catch (error) {
      if (error instanceof KaraokeFolderMismatch) throw new FolderIssue('wrongFolder');
      throw error;
    } finally {
      this.refreshing.set(false);
    }
    await this.folders.remember(event.id, folder);
  }

  protected async add(
    submit: SubmitEvent,
    event: KaraokeEvent,
    input: HTMLInputElement,
  ): Promise<void> {
    submit.preventDefault();
    const result = validateParticipantName(
      input.value,
      new Set(event.participants.map((person) => normalizeName(person.name))),
    );
    if (typeof result === 'string') {
      this.error.set({ id: event.id, key: result });
      return;
    }
    await this.write(event.id, async () => {
      await this.repository.addParticipant(event.id, result.name);
      input.value = '';
    });
  }

  protected async remove(id: string, participantId: string): Promise<void> {
    await this.write(id, () => this.repository.removeParticipant(id, participantId));
  }

  protected async record(submit: SubmitEvent, id: string, form: HTMLFormElement): Promise<void> {
    submit.preventDefault();
    const fields = new FormData(form);
    const clipId = fields.get('clip');
    const participants = fields.getAll('singers').filter((value) => typeof value === 'string');
    if (typeof clipId !== 'string' || !clipId || !participants.length) {
      this.error.set({ id, key: 'selectionRequired' });
      return;
    }
    await this.write(id, async () => {
      await this.repository.recordPassage(id, clipId, participants);
      form.reset();
    });
  }

  private async write(id: string, action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set({
        id,
        key: error instanceof FolderIssue ? error.key : eventWriteError(error),
      });
    } finally {
      this.busy.set(false);
    }
  }
}
