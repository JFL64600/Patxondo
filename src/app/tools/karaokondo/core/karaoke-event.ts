export interface KaraokeClip {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly filename: string;
}

export interface KaraokeParticipant {
  readonly id: number;
  readonly name: string;
}

interface KaraokePassageDetails {
  readonly id: string;
  readonly clipId?: string;
  readonly melee?: boolean;
  readonly clipTitle: string;
  readonly artist: string;
}

export interface KaraokePlannedPassage extends KaraokePassageDetails {
  readonly singerIds: readonly number[];
  readonly legacySingers?: readonly string[];
}

export interface KaraokePassage extends KaraokePassageDetails {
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
  readonly nextParticipantId: number;
  readonly programme: readonly KaraokePlannedPassage[];
  readonly history: readonly KaraokePassage[];
}

const VIDEO_EXTENSION = /\.(mp4|webm|m4v|mkv)$/i;

export function scanClips(files: ArrayLike<File>): KaraokeClip[] {
  return Array.from(files, (file) => file.name)
    .filter((filename) => VIDEO_EXTENSION.test(filename))
    .map((filename) => {
      const basename = filename.replace(VIDEO_EXTENSION, '');
      const separator = /\s+-\s+/.exec(basename);
      const artist = separator ? basename.slice(0, separator.index).trim() : '';
      const title = separator
        ? basename.slice(separator.index + separator[0].length).trim()
        : basename.trim();
      return { id: crypto.randomUUID(), artist, title: title || filename, filename };
    })
    .sort((a, b) => a.title.localeCompare(b.title) || a.artist.localeCompare(b.artist));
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
): KaraokeClip[] {
  const existing = new Map<string, KaraokeClip[]>();
  for (const clip of current) {
    existing.set(clip.filename, [...(existing.get(clip.filename) ?? []), clip]);
  }
  return scanned.map((clip) => {
    const previous = existing.get(clip.filename)?.shift();
    if (!previous) return clip;
    return { ...clip, id: previous.id };
  });
}

export function planPassage(
  event: KaraokeEvent,
  clipId: string,
  participantIds: readonly number[],
  id: string,
): KaraokePlannedPassage {
  const clip = event.clips.find((item) => item.id === clipId);
  const selectedIds = new Set(participantIds);
  const singers = event.participants.filter((person) => selectedIds.has(person.id));
  if (!clip || !singers.length || singers.length !== selectedIds.size) {
    throw new Error('Invalid clip or missing participants');
  }
  return {
    id,
    clipId,
    clipTitle: clip.title,
    artist: clip.artist,
    singerIds: singers.map(({ id }) => id),
  };
}

export function plannedSingerNames(
  { singerIds, legacySingers = [] }: KaraokePlannedPassage,
  participants: readonly KaraokeParticipant[],
): string[] {
  const namesById = new Map(participants.map(({ id, name }) => [id, name]));
  return [...singerIds.map((id) => namesById.get(id) ?? `#${id}`), ...legacySingers];
}

export class KaraokeDrawError extends Error {
  constructor(readonly key: 'drawNeedsParticipants' | 'drawNoClip') {
    super(key);
  }
}

export function newestPassagesFirst(a: KaraokePassage, b: KaraokePassage): number {
  return b.playedAt - a.playedAt || a.id.localeCompare(b.id);
}

export function eligibleDrawClips(event: KaraokeEvent): KaraokeClip[] {
  const recent = [...event.history].sort(newestPassagesFirst).slice(0, 15);
  return event.clips.filter(
    (clip) =>
      !recent.some((passage) =>
        passage.clipId
          ? passage.clipId === clip.id
          : passage.clipTitle === clip.title && passage.artist === clip.artist,
      ),
  );
}

export function drawPassage(
  event: KaraokeEvent,
  id: string,
  random = Math.random,
): KaraokePlannedPassage {
  const participants = [...event.participants];
  if (participants.length < 2) throw new KaraokeDrawError('drawNeedsParticipants');

  const clips = eligibleDrawClips(event);
  if (!clips.length) throw new KaraokeDrawError('drawNoClip');
  const pickIndex = (length: number) => Math.floor(random() * length);
  const clip = clips[pickIndex(clips.length)];
  const maxSize = Math.min(5, participants.length);
  const size = 2 + pickIndex(maxSize);
  if (size > maxSize) {
    return {
      ...planPassage(
        event,
        clip.id,
        participants.map(({ id }) => id),
        id,
      ),
      melee: true,
    };
  }
  const selected = Array.from(
    { length: size },
    () => participants.splice(pickIndex(participants.length), 1)[0].id,
  );
  return planPassage(event, clip.id, selected, id);
}
