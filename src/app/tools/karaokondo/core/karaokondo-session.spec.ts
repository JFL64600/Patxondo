import { drawRound, finishRound, localVideos, type Draw, type Session } from './karaokondo-session';

const first = () => 0;
const session: Session = {
  history: [],
  cycle: [],
  participants: [
    { name: 'Ane', present: true },
    { name: 'Jon', present: true },
    { name: 'Maite', present: false },
  ],
};

function requireDraw(result: ReturnType<typeof drawRound>): Draw {
  if (typeof result === 'string') throw new Error(result);
  return result;
}

describe('Karaokondo draw', () => {
  it('builds a catalogue from videos, distinguishing equal filenames in subfolders', () => {
    const firstFile = new File([], 'Artist - Duet - Live.MP4');
    const secondFile = new File([], 'Artist - Duet - Live.MP4');
    Object.defineProperty(firstFile, 'webkitRelativePath', { value: `Folder/A/${firstFile.name}` });
    Object.defineProperty(secondFile, 'webkitRelativePath', {
      value: `Folder/B/${secondFile.name}`,
    });

    const catalogue = localVideos([firstFile, secondFile, new File([], 'readme.txt')]);

    expect(catalogue).toEqual([
      { id: `Folder/A/${firstFile.name}`, artist: 'Artist', title: 'Duet - Live', file: firstFile },
      {
        id: `Folder/B/${secondFile.name}`,
        artist: 'Artist',
        title: 'Duet - Live',
        file: secondFile,
      },
    ]);
  });

  it('rotates present singers on completion, not when a song is rejected', () => {
    const videos = localVideos(
      ['Artist - A.mp4', 'Artíst - B.mp4', 'Other - C.webm'].map((name) => new File([], name)),
    );
    const original = requireDraw(drawRound(videos, session, undefined, first));
    const rerolled = requireDraw(drawRound(videos, session, original.video.id, first));
    expect(rerolled.video.title).toBe('B');
    expect(rerolled.singer).toBe('Ane');

    const afterFirst = finishRound(session, rerolled);
    const second = requireDraw(drawRound(videos, afterFirst, undefined, first));
    expect(second.video.title).toBe('C');
    expect(second.singer).toBe('Jon');

    const afterSecond = finishRound(afterFirst, second);
    const last = requireDraw(drawRound(videos, afterSecond, undefined, first));
    expect(last.video.title).toBe('A');
    expect(last.singer).toBe('Ane');
    expect(last.nextCycle).toEqual(['Ane']);
    expect(drawRound(videos, finishRound(afterSecond, last), undefined, first)).toBe('allSung');
  });

  it('relaxes the artist rule when all remaining songs have the same artist', () => {
    const videos = localVideos(
      ['Artist - A.mp4', 'Artist - B.mp4'].map((name) => new File([], name)),
    );
    const original = requireDraw(drawRound(videos, session, undefined, first));
    const next = requireDraw(drawRound(videos, finishRound(session, original), undefined, first));
    expect(next.video.title).toBe('B');
  });
});
