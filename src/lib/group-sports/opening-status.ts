export function openingStatusLabel(status: string | undefined, revision?: number | null): string {
 if (status === 'returned') return 'รอส่งใหม่';
 if (status === 'submitted' || status === 'accepted') return (revision ?? 0) > 1 ? 'ส่งใหม่แล้ว' : 'ส่งแล้ว';
 return 'ยังไม่ส่ง';
}
export function isOpeningSent(status: string | undefined): boolean {
 return status === 'submitted' || status === 'accepted';
}
