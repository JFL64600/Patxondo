export interface Song {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
}

export interface LocalVideo extends Song {
  readonly file: File;
}

export interface Participant {
  readonly name: string;
  readonly present: boolean;
}

export interface Round {
  readonly song: Song;
  readonly singer: string;
}

export interface Session {
  readonly participants: readonly Participant[];
  readonly history: readonly Round[];
  readonly cycle: readonly string[];
}

export interface Draw {
  readonly video: LocalVideo;
  readonly singer: string;
  readonly nextCycle: readonly string[];
}

export type DrawError = 'noVideos' | 'noParticipants' | 'allSung';
export type ParticipantNameError = 'emptyName' | 'nameTooLong' | 'duplicateName';
export const PARTICIPANT_NAME_MAX_LENGTH = 80;

const VIDEO_EXTENSION = /\.(mp4|webm|m4v|mkv)$/i;

export function normalizeName(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function validateParticipantName(
  input: string,
  existingKeys: ReadonlySet<string>,
): { name: string; key: string } | ParticipantNameError {
  const name = input.trim().replace(/\s+/g, ' ');
  const key = normalizeName(name);
  if (!key) return 'emptyName';
  if (name.length > PARTICIPANT_NAME_MAX_LENGTH) return 'nameTooLong';
  if (existingKeys.has(key)) return 'duplicateName';
  return { name, key };
}

export function localVideos(files: ArrayLike<File>): LocalVideo[] {
  return Array.from(files)
    .filter((file) => VIDEO_EXTENSION.test(file.name))
    .map((file) => {
      const basename = file.name.replace(VIDEO_EXTENSION, '');
      const separator = /\s+-\s+/.exec(basename);
      const artist = separator ? basename.slice(0, separator.index).trim() : '';
      const title = separator
        ? basename.slice(separator.index + separator[0].length).trim()
        : basename.trim();
      return {
        id: file.webkitRelativePath || file.name,
        artist,
        title: title || file.name,
        file,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title) || a.artist.localeCompare(b.artist));
}

export function drawRound(
  videos: readonly LocalVideo[],
  session: Session,
  rejectedId?: string,
  random = Math.random,
): Draw | DrawError {
  if (!videos.length) return 'noVideos';
  const present = session.participants.filter(({ present }) => present).map(({ name }) => name);
  if (!present.length) return 'noParticipants';

  const sung = new Set(session.history.map(({ song }) => song.id));
  const unplayed = videos.filter(({ id }) => !sung.has(id));
  if (!unplayed.length) return 'allSung';

  const otherSongs = unplayed.filter(({ id }) => id !== rejectedId);
  const candidates = otherSongs.length ? otherSongs : unplayed;
  const previousArtist = normalizeName(session.history.at(-1)?.song.artist ?? '');
  const differentArtist = previousArtist
    ? candidates.filter(({ artist }) => normalizeName(artist) !== previousArtist)
    : candidates;
  const choices = differentArtist.length ? differentArtist : candidates;
  const video = choices[Math.floor(random() * choices.length)];

  const unused = present.filter((name) => !session.cycle.includes(name));
  const singerPool = unused.length ? unused : present;
  const singer = singerPool[Math.floor(random() * singerPool.length)];
  const nextCycle = unused.length ? [...session.cycle, singer] : [singer];
  return { video, singer, nextCycle };
}

export function finishRound(session: Session, draw: Draw): Session {
  const { id, title, artist } = draw.video;
  return {
    ...session,
    history: [...session.history, { song: { id, title, artist }, singer: draw.singer }],
    cycle: draw.nextCycle,
  };
}
