
import {saAlert} from "@/lib/sa-dialog";
// Client-only feedback for opening ceremony actions. Never used for background polling.
export async function openingAlert(kind: 'success' | 'error', text: string) {
  try {
    const { default: Swal } = await import('sweetalert2');
    await Swal.fire({
      icon: kind, title: kind === 'success' ? 'สำเร็จ' : 'ดำเนินการไม่สำเร็จ', text,
      confirmButtonText: 'ตกลง', confirmButtonColor: '#0755ce',
      heightAuto: false, allowOutsideClick: false,
      ...(kind === 'success' ? {timer: 2000, timerProgressBar: true} : {}),
    });
  } catch {
    if (typeof window !== 'undefined') await saAlert(text);
  }
}

// The browser controls saving; this only confirms receipt and handoff, not disk completion.
export function saveOpeningBlob(blob: Blob | null | undefined, name: string) {
  if (!blob || !blob.size || /^(text\/html|application\/json)/i.test(blob.type)) {
    throw new Error('ไม่ได้รับไฟล์ที่ถูกต้อง กรุณาลองใหม่');
  }
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href; link.download = name;
  try { document.body.appendChild(link); link.click(); }
  finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(href), 30_000); }
}
