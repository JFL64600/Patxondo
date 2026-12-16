import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import {
  drawRound,
  finishRound,
  localVideos,
  normalizeName,
  PARTICIPANT_NAME_MAX_LENGTH,
  validateParticipantName,
  type Draw,
  type DrawError,
  type LocalVideo,
  type ParticipantNameError,
} from './core/karaokondo-session';
import { KaraokondoStore } from './core/karaokondo.store';
import { KARAOKONDO_TEXT } from './karaokondo-text';

interface Playback {
  readonly url: string;
  readonly countdown: number | null;
}

@Component({
  providers: [KaraokondoStore],
  selector: 'app-karaokondo',
  styleUrl: './karaokondo.css',
  templateUrl: './karaokondo.html',
})
export class Karaokondo {
  private readonly document = inject(DOCUMENT);
  private readonly language = inject(LanguageService);
  protected readonly store = inject(KaraokondoStore);
  protected readonly text = computed(() => KARAOKONDO_TEXT[this.language.language()]);
  protected readonly videos = signal<LocalVideo[] | null>(null);
  protected readonly draw = signal<Draw | null>(null);
  protected readonly playback = signal<Playback | null>(null);
  protected readonly started = signal(false);
  protected readonly fullscreen = signal(false);
  protected readonly fullscreenError = signal(false);
  protected readonly nameMaxLength = PARTICIPANT_NAME_MAX_LENGTH;
  protected readonly nameError = signal<ParticipantNameError | null>(null);
  protected readonly stageError = signal<DrawError | 'playbackError' | null>(null);
  protected readonly recentRounds = computed(() => [...this.store.session().history].reverse());
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopPlayback());
  }

  protected chooseVideos(input: HTMLInputElement): void {
    if (this.playback() || !input.files) return;
    this.videos.set(localVideos(input.files));
    input.value = '';
    this.clearDraw();
  }

  protected addParticipant(event: SubmitEvent, input: HTMLInputElement): void {
    event.preventDefault();
    if (this.playback()) return;
    const names = new Set(this.store.session().participants.map(({ name }) => normalizeName(name)));
    const result = validateParticipantName(input.value, names);
    if (typeof result === 'string') {
      this.nameError.set(result);
      return;
    }
    this.store.update((session) => ({
      ...session,
      participants: [...session.participants, { name: result.name, present: true }],
    }));
    input.value = '';
    this.nameError.set(null);
    this.clearDraw();
  }

  protected setPresence(name: string, present: boolean): void {
    this.store.update((session) => ({
      ...session,
      participants: session.participants.map((person) =>
        person.name === name ? { ...person, present } : person,
      ),
    }));
    this.clearDraw();
  }

  protected removeParticipant(name: string): void {
    this.store.update((session) => ({
      ...session,
      participants: session.participants.filter((person) => person.name !== name),
      cycle: session.cycle.filter((singer) => singer !== name),
    }));
    this.clearDraw();
  }

  protected drawSong(): void {
    const result = drawRound(this.videos() ?? [], this.store.session(), this.draw()?.video.id);
    this.draw.set(typeof result === 'string' ? null : result);
    this.stageError.set(typeof result === 'string' ? result : null);
  }

  protected sing(): void {
    const draw = this.draw();
    if (!draw || this.playback()) return;
    this.stageError.set(null);
    this.playback.set({ url: URL.createObjectURL(draw.video.file), countdown: 3 });
    this.timer = setInterval(() => {
      const current = this.playback();
      if (!current || current.countdown === null) return;
      if (current.countdown === 0) {
        this.clearTimer();
        this.playback.set({ ...current, countdown: null });
      } else {
        this.playback.set({ ...current, countdown: current.countdown - 1 });
      }
    }, 1000);
  }

  protected stopPlayback(): void {
    this.clearTimer();
    const playback = this.playback();
    this.playback.set(null);
    this.started.set(false);
    if (playback) URL.revokeObjectURL(playback.url);
  }

  protected playbackFailed(): void {
    this.stopPlayback();
    this.stageError.set('playbackError');
  }

  protected finish(): void {
    const draw = this.draw();
    if (!draw || !this.started()) return;
    this.store.update((session) => finishRound(session, draw));
    this.stopPlayback();
    this.clearDraw();
  }

  protected async toggleFullscreen(stage: HTMLElement): Promise<void> {
    this.fullscreenError.set(false);
    try {
      if (this.document.fullscreenElement === stage) {
        await this.document.exitFullscreen();
      } else {
        await stage.requestFullscreen();
      }
    } catch {
      this.fullscreenError.set(true);
    }
  }

  protected syncFullscreen(stage: HTMLElement): void {
    this.fullscreen.set(this.document.fullscreenElement === stage);
  }

  protected newSession(): void {
    if (!this.document.defaultView?.confirm(this.text().confirmReset)) return;
    this.store.update((session) => ({ ...session, history: [], cycle: [] }));
    this.clearDraw();
  }

  private clearDraw(): void {
    this.draw.set(null);
    this.stageError.set(null);
  }

  private clearTimer(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}
