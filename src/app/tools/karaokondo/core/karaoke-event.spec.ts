import { countAvailable, createPassage, scanClips, type KaraokeEvent } from './karaoke-event';

describe('Karaokondo events', () => {
  const clip = { id: 'song', title: 'Titre', artist: 'Artiste', filename: 'Artiste - Titre.mp4' };
  const event: KaraokeEvent = {
    id: 'event',
    name: 'Soirée',
    clipCount: 1,
    clips: [clip],
    participants: [
      { id: 'a', name: 'Ane' },
      { id: 'j', name: 'Jon' },
    ],
    history: [],
  };

  it('saves only clip metadata and does not count the same local filename twice', () => {
    const file = new File(['video'], clip.filename);
    Object.defineProperty(file, 'webkitRelativePath', { value: `Local folder/${file.name}` });
    const [scanned] = scanClips([file, new File([], 'notes.txt')]);
    expect(scanned).toEqual({ ...clip, id: expect.any(String) });
    expect(countAvailable([clip, scanned], [file.name])).toBe(1);
  });

  it('keeps the names of all singers in the passage and rejects a stale participant selection', () => {
    const entry = createPassage(event, clip.id, ['a', 'j'], 'passage', 1000);
    const updated = { ...event, history: [entry], participants: [event.participants[0]] };
    expect(updated.history[0]).toEqual({
      id: 'passage',
      clipTitle: 'Titre',
      artist: 'Artiste',
      singers: ['Ane', 'Jon'],
      playedAt: 1000,
    });
    expect(() => createPassage(updated, clip.id, ['a', 'j'], 'other', 2000)).toThrow();
  });
});
