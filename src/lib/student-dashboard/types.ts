export type Verdict = "PASS" | "FAIL" | "PENDING" | "NOT_EVALUATED";
export type StudentDashboardPayload = {
  year: string;
  semester: 1 | 2 | null;
  updatedAt: string;
  student: { code: string; name: string; grade: number; room: string; number: number | null };
  club: {
    name: string | null;
    applicationStatus: string | null;
    attendance: { present: number; absent: number; leave: number; late: number } | null;
    evaluation: Verdict;
  };
  volunteer: {
    approvedMinutes: number;
    approvedCount: number;
    pendingCount: number;
    rejectedCount: number;
    notParticipatedCount: number;
    evaluation: Verdict;
  };
  uniform: {
    applicable: boolean;
    name: string | null;
    attendance: { present: number; absent: number; leave: number; sick: number } | null;
    evaluation: Verdict;
  } | null;
  overall: { evaluation: "PASS" | "FAIL" | "UNDETERMINED" };
  alerts: { text: string; href: string }[];
  recent: { title: string; date: string; status: string }[];
};
