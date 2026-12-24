import type { KaraokeParticipant } from './karaoke-event';

export type ParticipantNameError = 'emptyName' | 'nameTooLong' | 'duplicateName';
export const PARTICIPANT_NAME_MAX_LENGTH = 80;

function normalizeName(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Validates a name against the other participants; `exceptId` is the participant being renamed. */
export function validateParticipantName(
  input: string,
  participants: readonly KaraokeParticipant[],
  exceptId?: number,
): { name: string } | ParticipantNameError {
  const name = input.trim().replace(/\s+/g, ' ');
  const key = normalizeName(name);
  if (!key) return 'emptyName';
  if (name.length > PARTICIPANT_NAME_MAX_LENGTH) return 'nameTooLong';
  if (participants.some((person) => person.id !== exceptId && normalizeName(person.name) === key)) {
    return 'duplicateName';
  }
  return { name };
}
