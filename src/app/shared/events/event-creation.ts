import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { LanguageService } from '../../core/preferences/language.service';
import { EVENT_TEXT } from './event-text';

@Component({
  selector: 'app-event-creation',
  templateUrl: './event-creation.html',
  styleUrl: './event-creation.css',
})
export class EventCreation {
  private readonly language = inject(LanguageService);
  protected readonly text = computed(() => EVENT_TEXT[this.language.language()]);
  readonly description = input.required<string>();
  readonly nameValue = input.required<string>();
  readonly nameMaxLength = input.required<number>();
  readonly saving = input(false);
  readonly submitDisabled = input(false);
  readonly save = output<void>();
  readonly cancel = output<void>();
  readonly nameChange = output<string>();
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  constructor() {
    afterNextRender(() => this.nameInput()?.nativeElement.focus());
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (!this.saving() && !this.submitDisabled()) this.save.emit();
  }
}
