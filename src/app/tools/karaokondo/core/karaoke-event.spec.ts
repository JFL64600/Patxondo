import {
  drawPassage,
  mergeClips,
  planPassage,
  plannedSingerNames,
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
      { id: 1, name: 'Ane' },
      { id: 2, name: 'Jon' },
    ],
    nextParticipantId: 3,
    programme: [],
    history: [],
  };

  it('saves only clip metadata and identifies the selected source folder', () => {
    const file = new File(['video'], 'Artiste - Titre - Live.MP4');
    Object.defineProperty(file, 'webkitRelativePath', { value: `Local folder/${file.name}` });
    const [scanned] = scanClips([file, new File([], 'notes.txt')]);
    expect(scanned).toEqual({
      id: expect.any(String),
      artist: 'Artiste',
      title: 'Titre - Live',
      filename: file.name,
    });
    expect(selectedFolderName([file])).toBe('Local folder');
    expect(selectedFolderName([])).toBeNull();
  });

  it('refreshes the catalogue while keeping the IDs of unchanged files', () => {
    const gone = { ...clip, id: 'gone', filename: 'Autre - Parti.mp4' };
    const fresh = { ...clip, id: 'new', filename: 'Nouveau - Clip.mp4' };
    expect(mergeClips([clip, gone], [{ ...clip, id: 'rescanned' }, fresh])).toEqual([clip, fresh]);
  });

  it('plans a passage without a date and rejects a stale participant selection', () => {
    const entry = planPassage(event, clip.id, [1, 2], 'passage');
    const updated = { ...event, programme: [entry], participants: [event.participants[0]] };
    expect(updated.programme[0]).toEqual({
      id: 'passage',
      clipId: clip.id,
      clipTitle: 'Titre',
      artist: 'Artiste',
      singerIds: [1, 2],
    });
    expect(() => planPassage(updated, clip.id, [1, 2], 'other')).toThrow();
    expect(plannedSingerNames(entry, [event.participants[0], { id: 2, name: 'Jokin' }])).toEqual([
      'Ane',
      'Jokin',
    ]);
  });

  it('excludes clips from exactly the latest 15 completed passages, including legacy entries', () => {
    const older = { ...clip, id: 'older', title: 'Older' };
    const recent = { ...clip, id: 'recent', title: 'Recent' };
    const history = [
      { id: 'legacy', clipTitle: recent.title, artist: recent.artist, singers: [], playedAt: 16 },
      {
        id: 'older',
        clipId: older.id,
        clipTitle: older.title,
        artist: older.artist,
        singers: [],
        playedAt: 1,
      },
      ...Array.from({ length: 14 }, (_, index) => ({
        id: `recent-${index}`,
        clipId: clip.id,
        clipTitle: clip.title,
        artist: clip.artist,
        singers: ['Ane'],
        playedAt: index + 2,
      })),
    ];
    expect(
      drawPassage({ ...event, clips: [clip, recent, older], history }, 'draw', () => 0).clipId,
    ).toBe(older.id);
    expect(() => drawPassage({ ...event, clips: [clip, recent], history }, 'draw')).toThrow(
      'drawNoClip',
    );
  });

  it('draws each group size or everyone, without picking the same participant twice', () => {
    const participants = Array.from({ length: 7 }, (_, index) => ({
      id: index + 1,
      name: `Singer ${index}`,
    }));
    for (const [index, expected] of [2, 3, 4, 5, 7].entries()) {
      const passage = drawPassage({ ...event, participants }, 'draw', () => (index + 0.5) / 5);
      expect(new Set(passage.singerIds).size).toBe(expected);
      expect(passage.melee === true).toBe(expected === 7);
    }
    expect(drawPassage(event, 'draw', () => 0.75)).toMatchObject({ melee: true });
    expect(() => drawPassage({ ...event, participants: [participants[0]] }, 'draw')).toThrow(
      'drawNeedsParticipants',
    );
  });
});
