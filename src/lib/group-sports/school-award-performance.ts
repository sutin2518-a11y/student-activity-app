/** Public school award KPI. Never infer official medals from match scores. */
export type AwardMedal = 'gold' | 'silver' | 'bronze';

export type SchoolRegisteredEvent = {
  eventId: string;
  eventCode: string | null;
  sportName: string;
  levelRule: string | null;
  genderRule: string | null;
};

export type SchoolAwardItem = {
  id: string;
  eventId: string;
  medalType: AwardMedal;
  sportKey: string | null;
  sportLabel: string;
  eventLabel: string;
};

export type SchoolAwardSummary = {
  gold: number;
  silver: number;
  bronze: number;
  total: number;
  awardedEvents: number;
  registeredEvents: number | null;
  rate: number | null;
  inconsistent: boolean;
  details: SchoolAwardItem[];
  registrations: SchoolRegisteredEvent[] | null;
};

const RANK: Record<AwardMedal, number> = { gold: 0, silver: 1, bronze: 2 };

export function schoolEventDisplayName(item: SchoolRegisteredEvent): string {
  const name = item.sportName.trim() || item.eventCode || 'ไม่ระบุรายการ';
  const level = item.levelRule?.trim() || '';
  const gender = item.genderRule?.trim() || '';
  return [name, level && !name.includes(level) ? level : '', gender && !name.includes(gender) ? gender : '']
    .filter(Boolean).join(' · ');
}

/**
 * Denominator = DISTINCT events for which this school has a received/approved registration.
 * Numerator = DISTINCT registered events with at least one *published official medal*.
 * Two medals in one event count as one awarded event for the donut, but two medal rows.
 * A missing event list or medals not belonging to this school's registered event set are
 * shown as unverified, rather than reporting a misleading percentage.
 */
export function schoolAwardSummary(
  items: readonly SchoolAwardItem[],
  registered: readonly SchoolRegisteredEvent[] | null,
): SchoolAwardSummary {
  const details = [...items].sort((a,b)=>RANK[a.medalType]-RANK[b.medalType] || a.sportLabel.localeCompare(b.sportLabel,'th') || a.eventLabel.localeCompare(b.eventLabel,'th'));
  const gold = details.filter(a=>a.medalType==='gold').length;
  const silver = details.filter(a=>a.medalType==='silver').length;
  const bronze = details.filter(a=>a.medalType==='bronze').length;
  const registrations = registered === null ? null : [...new Map(registered.map(item=>[item.eventId,item] as const)).values()]
    .sort((a,b)=>schoolEventDisplayName(a).localeCompare(schoolEventDisplayName(b),'th'));
  const registeredIds = new Set(registrations?.map(item=>item.eventId) ?? []);
  const awardedIds = new Set(details.map(item=>item.eventId));
  const inconsistent = registrations !== null && [...awardedIds].some(id=>!registeredIds.has(id));
  const count = registrations?.length ?? null;
  const rate = count === null || count === 0 || inconsistent ? null : Math.round(100 * awardedIds.size / count);
  return {gold,silver,bronze,total:details.length,awardedEvents:awardedIds.size,registeredEvents:count,rate,inconsistent,details,registrations};
}
