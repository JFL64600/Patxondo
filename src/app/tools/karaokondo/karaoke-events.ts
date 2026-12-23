import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LanguageService } from '../../core/preferences/language.service';
import { EventCreation } from '../../shared/events/event-creation';
import { EventsPage, type EventListItem } from '../../shared/events/events-page';
import { scanClips, selectedFolderName, type KaraokeClip } from './core/karaoke-event';
import { KARAOKE_EVENTS } from './core/karaoke-events.repository';
import { eventState, eventWriteError } from './core/karaoke-events-state';
import { KaraokeFolderAccess, type LocalFolder } from './core/karaoke-folder-access';
import { KARAOKE_EVENTS_TEXT } from './karaoke-events-text';
import { KARAOKONDO_TEXT } from './karaokondo-text';

@Component({
  imports: [EventsPage, EventCreation],
  templateUrl: './karaoke-events.html',
  styleUrl: './karaoke-events.css',
})
export class KaraokeEvents {
  private readonly repository = inject(KARAOKE_EVENTS);
  private readonly folders = inject(KaraokeFolderAccess);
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
  protected readonly nameMaxLength = 120;
  protected readonly eventName = signal('');
  protected readonly creating = signal(false);
  protected readonly busy = signal(false);
  protected readonly selection = signal<{
    readonly folder: LocalFolder;
    readonly clips: readonly KaraokeClip[];
  } | null>(null);
  protected readonly writeError = signal<'writeError' | 'tooLarge' | 'folderReadError' | null>(
    null,
  );

  protected setCreating(creating: boolean): void {
    this.selection.set(null);
    this.eventName.set('');
    this.writeError.set(null);
    this.creating.set(creating);
  }

  protected async browse(input: HTMLInputElement): Promise<void> {
    if (!this.folders.canRemember) {
      input.click();
      return;
    }
    try {
      const folder = await this.folders.pick();
      if (folder) this.select(folder);
    } catch {
      this.writeError.set('folderReadError');
    }
  }

  protected chooseFolder(input: HTMLInputElement): void {
    const files = Array.from(input.files ?? []);
    const name = selectedFolderName(files);
    if (name) this.select({ name, files });
    input.value = '';
  }

  protected async create(): Promise<void> {
    const name = this.eventName();
    const selection = this.selection();
    if (this.busy() || !name.trim() || !selection?.clips.length) return;
    await this.write(async () => {
      const id = await this.repository.create(name, selection.folder.name, selection.clips);
      await this.folders.remember(id, selection.folder);
      this.setCreating(false);
    });
  }

  protected async remove(event: EventListItem): Promise<void> {
    if (this.busy() || !globalThis.confirm(this.text().confirmDelete(event.name))) return;
    await this.write(async () => {
      await this.repository.remove(event.id);
      await this.folders.forget(event.id);
    });
  }

  private select(folder: LocalFolder): void {
    this.selection.set({ folder, clips: scanClips(folder.files) });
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
