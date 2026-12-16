import { TestBed } from '@angular/core/testing';
import { Karaokondo } from './karaokondo';

describe('Karaokondo', () => {
  beforeEach(() => {
    localStorage.removeItem('patxondo.karaokondo.v1');
    localStorage.removeItem('patxondo.language');
  });

  afterEach(() => {
    localStorage.removeItem('patxondo.karaokondo.v1');
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('validates the entered name before adding it to the session', () => {
    const fixture = TestBed.createComponent(Karaokondo);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const input = page.querySelector<HTMLInputElement>('#participant-name')!;
    const form = input.form!;
    const enterName = (name: string) => {
      input.value = name;
      form.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
      fixture.detectChanges();
      return page.querySelector('[role="alert"]')?.textContent;
    };

    expect(enterName('  ')).toContain('Saisissez un nom');
    expect(enterName('x'.repeat(81))).toContain('80 caractères');
    expect(enterName('  Ané   Etxe  ')).toBeUndefined();
    expect(enterName('ANE ETXE')).toContain('déjà dans la liste');
    expect(page.querySelectorAll('.participants li')).toHaveLength(1);
    expect(page.querySelector('.participants li')?.textContent).toContain('Ané Etxe');
  });

  it.each([
    { participants: [{ name: ' ', present: true }], cycle: [] },
    {
      participants: [
        { name: 'Ané', present: true },
        { name: 'ANE', present: false },
      ],
      cycle: [],
    },
    { participants: [{ name: 'Ane', present: true }], cycle: ['Jon'] },
    { participants: [{ name: 'Ane', present: true }], cycle: ['Ane', 'Ane'] },
  ])('reports incoherent saved participants or rotation (%j)', (session) => {
    const saved = JSON.stringify({ history: [], ...session });
    localStorage.setItem('patxondo.karaokondo.v1', saved);
    const fixture = TestBed.createComponent(Karaokondo);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      'soirée enregistrée est illisible',
    );
    expect(page.querySelector('.participants')).toBeNull();
    expect(localStorage.getItem('patxondo.karaokondo.v1')).toBe(saved);
  });

  it('restores history from a participant who has since been removed', () => {
    localStorage.setItem(
      'patxondo.karaokondo.v1',
      JSON.stringify({
        participants: [{ name: 'Ane', present: false }],
        cycle: ['Ane'],
        history: [{ singer: 'Jon', song: { id: 'song', title: 'Title', artist: 'Artist' } }],
      }),
    );
    const fixture = TestBed.createComponent(Karaokondo);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('.history')?.textContent).toContain('Jon');
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps cancelled draws out of the history and restores completed local playback', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const createUrl = vi.fn(() => 'blob:http://localhost/karaokondo');
    const revokeUrl = vi.fn();
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = createUrl;
        static override revokeObjectURL = revokeUrl;
      },
    );

    const fixture = TestBed.createComponent(Karaokondo);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const press = (label: string) => {
      Array.from(page.querySelectorAll('button'))
        .find((button) => button.textContent?.trim() === label)!
        .click();
      fixture.detectChanges();
    };

    const name = page.querySelector<HTMLInputElement>('#participant-name')!;
    name.value = 'Ane';
    press('Ajouter');
    const folder = page.querySelector<HTMLInputElement>('input[type=file]')!;
    const videoFile = new File([], 'Artist - Title.mp4');
    Object.defineProperty(folder, 'files', { value: [videoFile] });
    folder.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    press('Tirer au sort');
    expect(page.querySelector('.result')?.textContent).toContain('Ane');
    press('Chantez !');
    expect(page.querySelector('.countdown')?.textContent?.trim()).toBe('3');
    expect(page.querySelector('video')).toBeNull();
    press('Annuler sans compter');
    expect(revokeUrl).toHaveBeenCalledOnce();
    expect(page.querySelector('.history')).toBeNull();

    press('Chantez !');
    vi.advanceTimersByTime(3000);
    fixture.detectChanges();
    expect(page.querySelector('.countdown')?.textContent?.trim()).toBe('C’est parti !');
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    const video = page.querySelector('video')!;
    expect(createUrl).toHaveBeenLastCalledWith(videoFile);
    expect(video.getAttribute('src')).toBe('blob:http://localhost/karaokondo');
    video.dispatchEvent(new Event('playing'));
    video.dispatchEvent(new Event('ended'));
    fixture.detectChanges();
    expect(page.querySelector('video')).toBeNull();
    expect(revokeUrl).toHaveBeenCalledTimes(2);
    fixture.destroy();

    const reloaded = TestBed.createComponent(Karaokondo);
    reloaded.detectChanges();
    const reloadedPage = reloaded.nativeElement as HTMLElement;
    expect(reloadedPage.querySelector('.history')?.textContent).toContain('Title');
    expect(reloadedPage.querySelector('.participants')?.textContent).toContain('Ane');
    expect(reloadedPage.querySelector('.catalogue')).toBeNull();
  });
});
