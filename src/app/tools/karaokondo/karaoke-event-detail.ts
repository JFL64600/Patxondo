import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { distinctUntilChanged, map, switchMap } from 'rxjs';
import { LanguageService } from '../../core/preferences/language.service';
import { countAvailable, scanClips, type KaraokeEvent } from './core/karaoke-event';
import { KARAOKE_EVENTS } from './core/karaoke-events.repository';
import { eventState, eventWriteError, KaraokeLocalFolders } from './core/karaoke-events-state';
import {
  normalizeName,
  PARTICIPANT_NAME_MAX_LENGTH,
  validateParticipantName,
  type ParticipantNameError,
} from './core/karaokondo-session';
import { KARAOKE_EVENTS_TEXT } from './karaoke-events-text';
import { KARAOKONDO_TEXT } from './karaokondo-text';

@Component({
  imports: [RouterLink],
  templateUrl: './karaoke-event-detail.html',
  styleUrl: './karaoke-events.css',
})
export class KaraokeEventDetail {
  private readonly repository = inject(KARAOKE_EVENTS);
  private readonly route = inject(ActivatedRoute);
  private readonly folders = inject(KaraokeLocalFolders);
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
  protected readonly maxNameLength = PARTICIPANT_NAME_MAX_LENGTH;
  protected readonly busy = signal(false);
  protected readonly error = signal<{
    id: string;
    key: ParticipantNameError | 'selectionRequired' | 'writeError' | 'tooLarge';
  } | null>(null);
  protected readonly history = computed(() => {
    const state = this.state();
    return state.status === 'ready' && state.value
      ? [...state.value.history].sort((a, b) => b.playedAt - a.playedAt || a.id.localeCompare(b.id))
      : [];
  });
  protected readonly available = computed(() => {
    const state = this.state();
    if (state.status !== 'ready' || !state.value) return null;
    const filenames = this.folders.filenames(state.value.id);
    return filenames ? countAvailable(state.value.clips, filenames) : null;
  });

  protected chooseFolder(id: string, input: HTMLInputElement): void {
    if (input.files?.length) {
      this.folders.select(
        id,
        scanClips(input.files).map(({ filename }) => filename),
      );
    }
    input.value = '';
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
      this.error.set({ id, key: eventWriteError(error) });
    } finally {
      this.busy.set(false);
    }
  }
}
