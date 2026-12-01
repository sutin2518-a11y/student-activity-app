/** Client-side confirmation; supplied only after the multi-event RPC succeeds. */
export type AthleticsRegistrationReceipt = {
  schoolName: string;
  schoolId?: string; // same school only; server still verifies roles
  athleteName: string;
  eventNames: string[];
  savedAt: string; // ISO timestamp; not a competition start time
};
