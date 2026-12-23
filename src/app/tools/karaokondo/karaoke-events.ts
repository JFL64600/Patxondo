import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LanguageService } from '../../core/preferences/language.service';
import { EventsPage, type EventListItem } from '../../shared/events/events-page';
import { scanClips, type KaraokeClip } from './core/karaoke-event';
import { KARAOKE_EVENTS } from './core/karaoke-events.repository';
import { eventState, eventWriteError, KaraokeLocalFolders } from './core/karaoke-events-state';
import { KARAOKE_EVENTS_TEXT } from './karaoke-events-text';
import { KARAOKONDO_TEXT } from './karaokondo-text';

@Component({
  imports: [EventsPage],
  templateUrl: './karaoke-events.html',
  styleUrl: './karaoke-events.css',
})
export class KaraokeEvents {
  private readonly repository = inject(KARAOKE_EVENTS);
  private readonly folders = inject(KaraokeLocalFolders);
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => KARAOKE_EVENTS_TEXT[this.language.language()]);
  protected readonly common = computed(() => KARAOKONDO_TEXT[this.language.language()]);
  protected readonly state = toSignal(eventState(this.repository.list()), { requireSync: true });
  protected readonly events = computed<readonly EventListItem[]>(() => {
    const state = this.state();
    return state.status === 'ready'
      ? state.value.map(({ id, name, clipCount }) => ({
          id,
          name,
          description: this.text().clipCount(clipCount),
          link: `/karaokondo/events/${encodeURIComponent(id)}`,
        }))
      : [];
  });
  protected readonly creating = signal(false);
  protected readonly busy = signal(false);
  protected readonly clips = signal<readonly KaraokeClip[] | null>(null);
  protected readonly writeError = signal<'writeError' | 'tooLarge' | null>(null);

  protected setCreating(creating: boolean): void {
    this.clips.set(null);
    this.writeError.set(null);
    this.creating.set(creating);
  }

  protected chooseFolder(input: HTMLInputElement): void {
    if (input.files?.length) this.clips.set(scanClips(input.files));
    input.value = '';
  }

  protected async create(event: SubmitEvent, name: string): Promise<void> {
    event.preventDefault();
    const clips = this.clips();
    if (this.busy() || !name.trim() || !clips?.length) return;
    await this.write(async () => {
      const id = await this.repository.create(name, clips);
      this.folders.select(
        id,
        clips.map(({ filename }) => filename),
      );
      this.setCreating(false);
    });
  }

  protected async remove(event: EventListItem): Promise<void> {
    if (this.busy() || !globalThis.confirm(this.text().confirmDelete(event.name))) return;
    await this.write(async () => {
      await this.repository.remove(event.id);
      this.folders.forget(event.id);
    });
  }

  private async write(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.writeError.set(null);
    try {
      await action();
    } catch (error) {
      this.writeError.set(eventWriteError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
