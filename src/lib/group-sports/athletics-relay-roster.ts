/** Shared roster helpers for athletics relay; keep one source of truth for selection. */
export type RelayCandidate = {
  athlete_id: string;
  full_name: string;
  student_code: string | null;
  event_name: string;
  person_id?: string | null;
};

export function isAthleticsRelayEvent(event?: {event_type?: string; sport_name?: string} | null): boolean {
  return event?.event_type === 'athletics' && /4\s*[x×]\s*(100|300|400)|วิ่งผลัด/i.test(event.sport_name ?? '');
}

export function splitAthleteFullName(fullName: string): { prefix: string; full_name: string } {
  const match = /^(เด็กชาย|เด็กหญิง|นาย|นางสาว)\s*/.exec(fullName.trim());
  return {prefix: match?.[1] ?? '', full_name: match ? fullName.trim().slice(match[0].length).trim() : fullName.trim()};
}

export function normalizedAthleteIdentity(name: string): string {
  return name.normalize('NFKC').replace(/\s+/g,'').trim();
}

/** Explicitly reject multiple registrations of the same pupil in one relay team. */
export function duplicateRelayMembers(players: Array<{full_name: string; prefix?: string; student_code?: string | null}>): boolean {
  const codes = new Set<string>();
  const names = new Set<string>();
  for (const player of players) {
    const code = player.student_code?.trim();
    const name = normalizedAthleteIdentity((player.prefix ?? '') + player.full_name);
    if (code && codes.has(code)) return true;
    if (name && names.has(name)) return true;
    if (code) codes.add(code);
    if (name) names.add(name);
  }
  return false;
}
