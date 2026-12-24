import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { distinctUntilChanged, map, switchMap } from 'rxjs';
import { PageTitleService } from '../../core/navigation/page-title.service';
import { LanguageService } from '../../core/preferences/language.service';
import { EventTabs, type EventTab } from '../../shared/events/event-tabs';
import {
  eligibleDrawClips,
  KaraokeDrawError,
  newestPassagesFirst,
  plannedSingerNames,
  scanClips,
  selectedFolderName,
  type KaraokeEvent,
  type KaraokeParticipant,
  type KaraokePlannedPassage,
} from './core/karaoke-event';
import {
  KARAOKE_EVENTS,
  KaraokeFolderMismatch,
  MAX_PROGRAMME,
} from './core/karaoke-events.repository';
import { eventState, eventWriteError } from './core/karaoke-events-state';
import { KaraokeFolderAccess, type LocalFolder } from './core/karaoke-folder-access';
import {
  PARTICIPANT_NAME_MAX_LENGTH,
  validateParticipantName,
  type ParticipantNameError,
} from './core/karaoke-participant-name';
import { KARAOKE_EVENTS_TEXT } from './karaoke-events-text';

type FolderError = 'wrongFolder' | 'folderEmpty' | 'folderUnavailable';

function readPassageSelection(form: HTMLFormElement) {
  const fields = new FormData(form);
  const clipId = fields.get('clip');
  const participants = fields.getAll('singers').map(Number);
  return typeof clipId === 'string' && clipId && participants.length
    ? { clipId, participants }
    : null;
}

class FolderIssue extends Error {
  constructor(readonly key: FolderError) {
    super(key);
  }
}

@Component({
  imports: [EventTabs, NgTemplateOutlet],
  templateUrl: './karaoke-event-detail.html',
  styleUrl: './karaoke-events.css',
})
export class KaraokeEventDetail implements OnDestroy {
  private readonly pageTitle = inject(PageTitleService);
  private readonly repository = inject(KARAOKE_EVENTS);
  private readonly route = inject(ActivatedRoute);
  private readonly folders = inject(KaraokeFolderAccess);
  private readonly language = inject(LanguageService);
  private readonly injector = inject(Injector);
  private readonly addName = viewChild<ElementRef<HTMLInputElement>>('addName');
  private readonly eventId = this.route.paramMap.pipe(
    map((params) => params.get('id') ?? ''),
    distinctUntilChanged(),
  );
  protected readonly text = computed(() => KARAOKE_EVENTS_TEXT[this.language.language()]);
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
  protected readonly addingFor = signal<string | null>(null);
  protected readonly tabItems = computed(() =>
    this.tabs.map<EventTab<(typeof this.tabs)[number]>>((id) => ({
      id,
      label: this.text()[id],
      ...(id === 'catalogue' && {
        action: { label: this.text().refresh, disabled: this.busy(), busy: this.refreshing() },
      }),
      ...(id === 'participants' && {
        action: {
          label: this.text().addParticipant,
          icon: 'plus',
          disabled: this.busy(),
          expanded: this.tab() === id && this.addingFor() !== null,
        },
      }),
    })),
  );
  protected readonly maxNameLength = PARTICIPANT_NAME_MAX_LENGTH;
  protected readonly busy = signal(false);
  protected readonly refreshing = signal(false);
  protected readonly canDraw = computed(() => {
    const state = this.state();
    return (
      state.status === 'ready' &&
      state.value !== null &&
      state.value.participants.length >= 2 &&
      state.value.programme.length < MAX_PROGRAMME &&
      eligibleDrawClips(state.value).length > 0
    );
  });
  private readonly passageSelection = signal<ReturnType<typeof readPassageSelection>>(null);
  protected readonly error = signal<{
    id: string;
    key:
      | ParticipantNameError
      | FolderError
      | KaraokeDrawError['key']
      | 'selectionRequired'
      | 'writeError'
      | 'tooLarge';
  } | null>(null);
  protected readonly history = computed(() => {
    const state = this.state();
    return state.status === 'ready' && state.value
      ? [...state.value.history].sort(newestPassagesFirst)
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

  protected selectTab(tab: (typeof this.tabs)[number]): void {
    this.tab.set(tab);
    this.error.set(null);
    if (tab !== 'participants') this.addingFor.set(null);
    if (tab !== 'programme') this.passageSelection.set(null);
  }

  protected tabAction(
    tab: (typeof this.tabs)[number],
    event: KaraokeEvent,
    folder: HTMLInputElement,
  ): void {
    if (this.busy()) return;
    if (tab === 'catalogue') {
      void this.refresh(event, folder);
    } else if (tab === 'participants') {
      this.selectTab(tab);
      this.addingFor.set(event.id);
      afterNextRender(() => this.addName()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  /** Rereads the event's source folder, without offering to choose a different one. */
  protected async refresh(event: KaraokeEvent, input: HTMLInputElement): Promise<void> {
    if (this.busy()) return;
    this.selectTab('catalogue');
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

  protected addOnLeave(
    focus: FocusEvent,
    event: KaraokeEvent,
    row: HTMLLIElement,
    input: HTMLInputElement,
  ): void {
    if (focus.relatedTarget instanceof Node && row.contains(focus.relatedTarget)) return;
    if (input.value.trim()) void this.add(event, input);
  }

  protected cancelAdd(): void {
    if (this.busy()) return;
    this.addingFor.set(null);
    this.error.set(null);
  }

  protected async add(event: KaraokeEvent, input: HTMLInputElement): Promise<void> {
    if (this.busy() || this.addingFor() !== event.id) return;
    const result = validateParticipantName(input.value, event.participants);
    if (typeof result === 'string') {
      this.error.set({ id: event.id, key: result });
      return;
    }
    await this.write(event.id, async () => {
      await this.repository.addParticipant(event.id, result.name);
      this.addingFor.set(null);
    });
  }

  protected async rename(
    event: KaraokeEvent,
    participant: KaraokeParticipant,
    input: HTMLInputElement,
  ): Promise<void> {
    if (this.busy() || input.value === participant.name) return;
    this.error.set(null);
    const result = validateParticipantName(input.value, event.participants, participant.id);
    if (typeof result === 'string') {
      input.value = participant.name;
      this.error.set({ id: event.id, key: result });
      return;
    }
    input.value = result.name;
    if (result.name === participant.name) return;
    const saved = await this.write(event.id, () =>
      this.repository.renameParticipant(event.id, participant.id, result.name),
    );
    if (!saved) input.value = participant.name;
  }

  protected async remove(id: string, participantId: number): Promise<void> {
    await this.write(id, () => this.repository.removeParticipant(id, participantId));
  }

  protected updatePassageSelection(form: HTMLFormElement): void {
    this.passageSelection.set(readPassageSelection(form));
  }

  protected canSchedule(event: KaraokeEvent): boolean {
    const selection = this.passageSelection();
    return (
      event.programme.length < MAX_PROGRAMME &&
      selection !== null &&
      event.clips.some(({ id }) => id === selection.clipId) &&
      selection.participants.every((id) => event.participants.some((person) => person.id === id))
    );
  }

  protected async schedule(submit: SubmitEvent, id: string, form: HTMLFormElement): Promise<void> {
    submit.preventDefault();
    const selection = readPassageSelection(form);
    if (!selection) {
      this.error.set({ id, key: 'selectionRequired' });
      return;
    }
    await this.write(id, async () => {
      await this.repository.schedulePassage(id, selection.clipId, selection.participants);
      form.reset();
      this.passageSelection.set(null);
    });
  }

  protected async draw(id: string): Promise<void> {
    await this.write(id, () => this.repository.drawRandomPassage(id));
  }

  protected async finish(id: string, passageId: string): Promise<void> {
    await this.write(id, () => this.repository.finishPassage(id, passageId));
  }

  protected async removePassage(id: string, passageId: string): Promise<void> {
    await this.write(id, () => this.repository.removePassage(id, passageId));
  }

  protected passageSingers(
    passage: KaraokePlannedPassage,
    participants: readonly KaraokeParticipant[],
  ): string {
    return passage.melee ? this.text().melee : plannedSingerNames(passage, participants).join(', ');
  }

  private async write(id: string, action: () => Promise<void>): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      return true;
    } catch (error) {
      this.error.set({
        id,
        key:
          error instanceof FolderIssue || error instanceof KaraokeDrawError
            ? error.key
            : eventWriteError(error),
      });
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
