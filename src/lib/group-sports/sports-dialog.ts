
import {saAlert,saConfirm} from "@/lib/sa-dialog";
// GS 9.14.1. Both confirmations and registration results use the event logo.
const competitionLogo = {
  imageUrl: '/images/group-sports/phulangka-dialog-symbol.webp',
  imageWidth: 120,
  imageAlt: 'สัญลักษณ์ภูลังกาเกมส์ ครั้งที่ 30',
} as const;

let active = false;

const css = `
.gs-dialog-container { z-index: 30000 !important; }
.gs-dialog-popup { width: min(480px, calc(100vw - 32px)) !important; padding: 24px 24px 22px !important; border-radius: 22px !important; border: 1px solid #dce7f5 !important; box-shadow: 0 24px 72px #06174135 !important; font-family: inherit !important; color: #14264a !important; }
.gs-dialog-symbol { display: block !important; width: 120px !important; max-width: 45% !important; height: auto !important; object-fit: contain !important; margin: 4px auto 14px !important; }
.gs-dialog-title { font-size: 21px !important; font-weight: 800 !important; color: #0c2250 !important; padding: 0 !important; line-height: 1.45 !important; }
.gs-dialog-text { font-size: 15px !important; color: #415675 !important; line-height: 1.7 !important; white-space: pre-wrap !important; overflow-wrap: anywhere; padding: 0 !important; margin: 12px 0 0 !important; max-height: 42vh; overflow-y: auto; text-align: start !important; }
.gs-dialog-actions { display: flex !important; flex-direction: row !important; flex-wrap: wrap !important; gap: 10px !important; width: 100% !important; margin: 24px 0 0 !important; }
.gs-dialog-actions button { flex: 1 1 120px; min-height: 45px; border-radius: 12px !important; font-size: 15px !important; font-weight: 700 !important; padding: 10px 16px !important; border: 1px solid transparent !important; cursor: pointer; }
.gs-dialog-cancel { background: #fff !important; color: #344767 !important; border-color: #cbd7e8 !important; }
.gs-dialog-confirm { background: #0755ce !important; color: #fff !important; }
.gs-dialog-danger { background: #b91c1c !important; }
.gs-dialog-actions button:focus-visible { outline: 3px solid #93c5fd !important; outline-offset: 3px !important; }
.gs-dialog-actions button:hover { filter: brightness(.95); }
@media (prefers-reduced-motion: reduce) { .gs-dialog-popup { animation: none !important; } }
`;
function ensureStyles() {
  if (document.getElementById('gs-dialog-style-v1')) return;
  const style = document.createElement('style');
  style.id = 'gs-dialog-style-v1';
  style.textContent = css;
  document.head.appendChild(style);
}

export async function sportsConfirm(message: string): Promise<boolean> {
  // Reject duplicate invocations rather than replacing another pending decision.
  if (typeof window === 'undefined' || active) return false;
  active = true;
  const initialUrl = window.location.href;
  const text = String(message);
  const danger = /ลบ|รีเซต|รีเซ็ต|ล้าง|ถอน|อย่างถาวร/.test(text);
  const title = danger ? 'โปรดตรวจสอบก่อนดำเนินการ' : /รายชื่อ|รูปถ่าย|รูปที่เลือก/.test(text) ? 'ยืนยันความถูกต้องของข้อมูล' : 'ยืนยันการดำเนินการ';
  try {
    const { default: Swal } = await import('sweetalert2');
    if (window.location.href !== initialUrl) return false;
    ensureStyles();
    const result = await Swal.fire({
      title, text,
      ...competitionLogo,
      showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก',
      reverseButtons: true, focusCancel: true, focusConfirm: false,
      allowOutsideClick: false, allowEscapeKey: true, returnFocus: true,
      buttonsStyling: false, heightAuto: false, backdrop: 'rgba(5, 19, 49, 0.52)',
      customClass: {
        container: 'gs-dialog-container', popup: 'gs-dialog-popup', title: 'gs-dialog-title',
        htmlContainer: 'gs-dialog-text', actions: 'gs-dialog-actions', image: 'gs-dialog-symbol',
        confirmButton: `gs-dialog-confirm${danger ? ' gs-dialog-danger' : ''}`, cancelButton: 'gs-dialog-cancel',
      },
    });
    return result.isConfirmed === true && window.location.href === initialUrl;
  } catch (error) {
    // Preserve the confirmation gate if the optional UI chunk cannot load.
    console.error('Group sports confirmation UI failed:', error);
    if (window.location.href !== initialUrl) return false;
    return await saConfirm(text);
  } finally { active = false; }
}

// GS 9.14. Only an explicit registration action can create a result dialog.
// Keep the existing confirmation gate. Never reopen a form, retry an RPC or
// discard drafts when a result is acknowledged.
type RegistrationNotice = {
  icon: 'success' | 'warning' | 'error' | 'info';
  title: string;
  text: string;
};
const resultEvent = 'ckw:registration-result';
let resultQueue = Promise.resolve();

function displayRegistrationNotice(notice: RegistrationNotice): Promise<void> {
  const original = window.location.href;
  const run = async () => {
    if (window.location.href !== original) return;
    try {
      const { default: Swal } = await import('sweetalert2');
      if (window.location.href !== original) return;
      // An unrelated confirmation must never be answered or replaced by a result.
      while (active || Swal.isVisible()) {
        await new Promise<void>(resolve => window.setTimeout(resolve, 80));
        if (window.location.href !== original) return;
      }
      active = true;
      try {
        ensureStyles();
        await Swal.fire({
          ...competitionLogo,
          titleText: notice.title, text: notice.text,
          confirmButtonText: 'ตกลง', showConfirmButton: true,
          buttonsStyling: false, allowOutsideClick: false, allowEscapeKey: true,
          heightAuto: false, returnFocus: true, backdrop: 'rgba(5, 19, 49, 0.52)',
          customClass: {
            container: 'gs-dialog-container', popup: `gs-dialog-popup gs-registration-${notice.icon}`,
            image: 'gs-dialog-symbol', title: 'gs-dialog-title', htmlContainer: 'gs-dialog-text',
            actions: 'gs-dialog-actions', confirmButton: 'gs-dialog-confirm',
          },
        });
      } finally { active = false; }
    } catch {
      // A UI chunk failure cannot change a successful submission into a failure.
      if (window.location.href === original) await saAlert(notice.title + '\n\n' + notice.text);
    }
  };
  resultQueue = resultQueue.then(run, run).catch(() => { /* Inline result is preserved. */ });
  return resultQueue;
}

// The central forms are several screens tall inside a same-origin iframe.
// Show the result in the host viewport and acknowledge it before restoring focus.
export function bindRegistrationFrame(frame: HTMLIFrameElement) {
  const receive = (event: Event) => {
    const detail = (event as CustomEvent<{notice:RegistrationNotice; finish:()=>void}>).detail;
    if (!detail?.notice || typeof detail.finish !== 'function') return;
    event.preventDefault();
    void displayRegistrationNotice(detail.notice).finally(detail.finish);
  };
  frame.addEventListener(resultEvent, receive);
  return () => frame.removeEventListener(resultEvent, receive);
}

function sendRegistrationNotice(icon: RegistrationNotice['icon'], title: string, text: string) {
  if (typeof window === 'undefined') return Promise.resolve();
  const notice = { icon, title, text };
  const frame = window.frameElement;
  if (frame) {
    return new Promise<void>(finish => {
      const handled = !frame.dispatchEvent(new CustomEvent(resultEvent, {
        cancelable: true, detail: { notice, finish },
      }));
      if (!handled) void displayRegistrationNotice(notice).finally(finish);
    });
  }
  return displayRegistrationNotice(notice);
}

function registrationReason(cause: unknown) {
  return String(cause && typeof cause === 'object' && 'message' in cause
    ? cause.message : cause ?? '').trim();
}

export const registrationAlert = {
  success: (text: string, title = 'สมัครสำเร็จ') =>
    sendRegistrationNotice('success', title, text),
  demo: (text: string) => sendRegistrationNotice('info', 'โหมดสาธิต', text),
  validation: (text: string) => sendRegistrationNotice('warning', 'กรุณาตรวจสอบข้อมูล', text),
  partial: (text: string) => sendRegistrationNotice('warning', 'บันทึกใบสมัครแล้ว แต่ยังมีรายการให้ตรวจสอบ',
    text + '\n\nไม่ต้องสมัครซ้ำ กรุณาตรวจสอบใบสมัครเดิม'),
  uncertain: (text = 'ระบบไม่ได้รับผลยืนยันจากเซิร์ฟเวอร์') =>
    sendRegistrationNotice('warning', 'ยังยืนยันผลการสมัครไม่ได้',
      text + '\n\nกรุณาตรวจสอบใบสมัครเดิมก่อนส่งอีกครั้ง เพื่อป้องกันข้อมูลซ้ำ'),
  failure: (cause: unknown, fallback = 'กรุณาตรวจสอบข้อมูลและสิทธิ์การสมัคร') => {
    const reason = registrationReason(cause);
    if (/ข้อมูลใบสมัครเปลี่ยน|จำนวนรายชื่อเปลี่ยน|มีใบสมัครแล้ว|มีใบสมัครเดิม/.test(reason)) {
      const title = /เปลี่ยน/.test(reason) ? 'ข้อมูลใบสมัครเปลี่ยนไป' : 'พบใบสมัครเดิม';
      return sendRegistrationNotice('warning', title,
        'ระบบยังไม่ได้บันทึกการเปลี่ยนแปลงครั้งนี้\nกรุณาตรวจสอบโรงเรียนและรุ่นที่เลือก แล้วโหลดรายชื่อใหม่หรือค้นหาและเปิดใบสมัครเดิมก่อนแก้ไข');
    }
    if (/failed to fetch|fetch failed|network|timeout|timed out|ขาดการเชื่อมต่อ|การเชื่อมต่อขาด|aborterror|load failed|ECONNRESET|504 gateway/i.test(reason)) {
      return registrationAlert.uncertain('การเชื่อมต่อขัดข้องระหว่างส่งใบสมัคร');
    }
    if (/duplicate key|23505/i.test(reason)) {
      return sendRegistrationNotice('warning', 'พบข้อมูลซ้ำ', 'กรุณาตรวจสอบรายชื่อและใบสมัครเดิมก่อนบันทึกอีกครั้ง');
    }
    if (/permission denied|not authorized|jwt|42501/i.test(reason)) {
      return sendRegistrationNotice('error', 'สมัครไม่สำเร็จ', 'กรุณาตรวจสอบสิทธิ์ของบัญชีและเข้าสู่ระบบอีกครั้ง');
    }
    return sendRegistrationNotice('error', 'สมัครไม่สำเร็จ', /[ก-๙]/.test(reason) ? reason : fallback);
  },
};

const invalidForms = new WeakSet<HTMLFormElement>();
// Native form validity runs before onSubmit. One attempt can emit an invalid
// event for every missing field. Report only the first and focus it on close.
export function registrationInvalid(event: React.SyntheticEvent<HTMLFormElement>) {
  event.preventDefault();
  const form = event.currentTarget;
  const field = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  if (invalidForms.has(form)) return;
  invalidForms.add(form);
  const label = field.getAttribute('aria-label') || field.labels?.[0]?.firstChild?.textContent?.trim()
    || field.getAttribute('placeholder') || '';
  const reason = field.validity.valueMissing ? 'กรุณากรอกหรือเลือกข้อมูลให้ครบ' :
    (field.validationMessage || 'กรุณาตรวจสอบรูปแบบข้อมูล');
  void registrationAlert.validation(label ? label + '\n' + reason : reason).finally(() => {
    invalidForms.delete(form);
    if (field.isConnected && !field.disabled) {
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: 'center', behavior: 'auto' });
    }
  });
}
