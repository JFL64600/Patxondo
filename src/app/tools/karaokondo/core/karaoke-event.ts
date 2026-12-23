import { localVideos } from './karaokondo-session';

export interface KaraokeClip {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly filename: string;
}

export interface KaraokeParticipant {
  readonly id: string;
  readonly name: string;
}

export interface KaraokePassage {
  readonly id: string;
  readonly clipTitle: string;
  readonly artist: string;
  readonly singers: readonly string[];
  readonly playedAt: number;
}

export interface KaraokeEventSummary {
  readonly id: string;
  readonly name: string;
  readonly clipCount: number;
}

export interface KaraokeEvent extends KaraokeEventSummary {
  readonly clips: readonly KaraokeClip[];
  readonly participants: readonly KaraokeParticipant[];
  readonly history: readonly KaraokePassage[];
}

export function scanClips(files: ArrayLike<File>): KaraokeClip[] {
  return localVideos(files).map(({ file, title, artist }) => ({
    id: crypto.randomUUID(),
    title,
    artist,
    filename: file.name,
  }));
}

export function countAvailable(clips: readonly KaraokeClip[], localFilenames: readonly string[]) {
  const counts = new Map<string, number>();
  for (const filename of localFilenames) {
    counts.set(filename, (counts.get(filename) ?? 0) + 1);
  }
  return clips.filter(({ filename }) => {
    const remaining = counts.get(filename) ?? 0;
    if (!remaining) return false;
    counts.set(filename, remaining - 1);
    return true;
  }).length;
}

export function createPassage(
  event: KaraokeEvent,
  clipId: string,
  participantIds: readonly string[],
  id: string,
  playedAt: number,
): KaraokePassage {
  const clip = event.clips.find((item) => item.id === clipId);
  const selectedIds = new Set(participantIds);
  const singers = event.participants.filter((person) => selectedIds.has(person.id));
  if (!clip || !singers.length || singers.length !== selectedIds.size) {
    throw new Error('Invalid clip or missing participants');
  }
  return {
    id,
    clipTitle: clip.title,
    artist: clip.artist,
    singers: singers.map(({ name }) => name),
    playedAt,
  };
}
