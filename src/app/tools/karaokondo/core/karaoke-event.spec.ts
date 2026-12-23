import {
  createPassage,
  mergeClips,
  scanClips,
  selectedFolderName,
  type KaraokeEvent,
} from './karaoke-event';

describe('Karaokondo events', () => {
  const clip = { id: 'song', title: 'Titre', artist: 'Artiste', filename: 'Artiste - Titre.mp4' };
  const event: KaraokeEvent = {
    id: 'event',
    name: 'Soirée',
    sourceFolder: 'Karaoké',
    clipCount: 1,
    clips: [clip],
    participants: [
      { id: 'a', name: 'Ane' },
      { id: 'j', name: 'Jon' },
    ],
    history: [],
  };

  it('saves only clip metadata and identifies the selected source folder', () => {
    const file = new File(['video'], clip.filename);
    Object.defineProperty(file, 'webkitRelativePath', { value: `Local folder/${file.name}` });
    const [scanned] = scanClips([file, new File([], 'notes.txt')]);
    expect(scanned).toEqual({ ...clip, id: expect.any(String) });
    expect(selectedFolderName([file])).toBe('Local folder');
    expect(selectedFolderName([])).toBeNull();
  });

  it('refreshes the catalogue while keeping the IDs of unchanged files', () => {
    const gone = { ...clip, id: 'gone', filename: 'Autre - Parti.mp4' };
    const fresh = { ...clip, id: 'new', filename: 'Nouveau - Clip.mp4' };
    expect(mergeClips([clip, gone], [{ ...clip, id: 'rescanned' }, fresh])).toEqual({
      clips: [clip, fresh],
      added: 1,
      removed: 1,
    });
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
