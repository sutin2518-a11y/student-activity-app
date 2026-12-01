/** Client-side confirmation; supplied only after the multi-event RPC succeeds. */
export type AthleticsRegistrationReceipt = {
  schoolName: string;
  athleteName: string;
  eventNames: string[];
  savedAt: string; // ISO timestamp; not a competition start time
};
