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
  readonly sourceFolder: string;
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

/** Name of the folder selected through a `webkitdirectory` input, or null if ambiguous. */
export function selectedFolderName(files: ArrayLike<File>): string | null {
  const names = new Set(Array.from(files, (file) => file.webkitRelativePath.split('/')[0]));
  const [name] = names;
  return names.size === 1 && name ? name : null;
}

/** Replaces the catalogue with the scanned clips, keeping the IDs of files still present. */
export function mergeClips(
  current: readonly KaraokeClip[],
  scanned: readonly KaraokeClip[],
): { clips: KaraokeClip[]; added: number; removed: number } {
  const existing = new Map<string, KaraokeClip[]>();
  for (const clip of current) {
    existing.set(clip.filename, [...(existing.get(clip.filename) ?? []), clip]);
  }
  let kept = 0;
  const clips = scanned.map((clip) => {
    const previous = existing.get(clip.filename)?.shift();
    if (!previous) return clip;
    kept++;
    return { ...clip, id: previous.id };
  });
  return { clips, added: clips.length - kept, removed: current.length - kept };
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
