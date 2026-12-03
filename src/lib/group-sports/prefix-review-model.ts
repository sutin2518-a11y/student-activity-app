export const BATCH_LIMIT = 50;
export const SPORT_NAMES: Record<string, string> = {
 FB:'ฟุตบอล', FS:'ฟุตซอล', BB:'บาสเกตบอล', VB:'วอลเลย์บอล', ST:'เซปักตะกร้อ',
 PT:'เปตอง', TT:'เทเบิลเทนนิส', ES:'อีสปอร์ต (ROV)', BX:'มวยสากลสมัครเล่น', AT:'กรีฑา',
};
export type Candidate = {
 athlete_id:string; entry_id:string; event_id:string; event_name:string; school_name:string;
 old_name:string; new_name:string|null; reason:string; can_apply:boolean;
 sport_code:string; issue_type:'missing'|'abbreviation'|'unclear'; can_override:boolean;
};
export type Filters = { search:string; sport:string; school:string; issue:string; status:string };
export const DEFAULT_FILTERS:Filters = {search:'',sport:'',school:'',issue:'',status:''};
export const ISSUE_NAMES = {missing:'ไม่มีคำนำหน้า',abbreviation:'คำนำหน้าแบบย่อ',unclear:'คำนำหน้า / รุ่น / เพศไม่ชัดเจน'};
export function filterCandidates(rows:Candidate[], f:Filters):Candidate[] {
 const search=f.search.trim().toLocaleLowerCase();
 return rows.filter(x=>(!f.sport||x.sport_code===f.sport)&&(!f.school||x.school_name===f.school)&&
 (!f.issue||x.issue_type===f.issue)&&(!f.status||(f.status==='safe'?x.can_apply:!x.can_apply))&&
 (!search||`${x.school_name} ${x.event_name} ${SPORT_NAMES[x.sport_code]||x.sport_code} ${x.old_name} ${x.new_name||''} ${x.reason}`.toLocaleLowerCase().includes(search)));
}
export function batchSelect(visible:Candidate[], selected:string[]):string[] {
 const allowed=new Set(visible.filter(x=>x.can_apply&&x.new_name).map(x=>x.athlete_id));
 const ids=new Set(selected.filter(id=>allowed.has(id)));
 for (const row of visible) {
  if(ids.size>=BATCH_LIMIT) break;
  if(allowed.has(row.athlete_id)) ids.add(row.athlete_id);
 }
 return [...ids].slice(0,BATCH_LIMIT);
}
export function toggleSelection(selected:string[], row:Candidate, checked:boolean):string[] {
 if(!checked) return selected.filter(id=>id!==row.athlete_id);
 if(!row.can_apply||!row.new_name||selected.includes(row.athlete_id)||selected.length>=BATCH_LIMIT) return selected;
 return [...selected,row.athlete_id];
}
export function prefixOptions(row:Candidate):string[] {
 if(!row.can_apply||!row.can_override||!row.new_name) return [];
 const tail=row.old_name.trim();
 if(['เด็กชาย '+tail,'นาย '+tail].includes(row.new_name)) return ['เด็กชาย','นาย'];
 if(['เด็กหญิง '+tail,'นางสาว '+tail].includes(row.new_name)) return ['เด็กหญิง','นางสาว'];
 return [];
}
export function finalName(row:Candidate, prefix?:string):string|null {
 if(!prefix) return row.new_name;
 if(!prefixOptions(row).includes(prefix)) return row.new_name;
 return `${prefix} ${row.old_name.trim()}`;
}
export function blockedReason(row:Candidate):string {
 if(!row.can_apply&&row.new_name&&row.new_name.length>160) return 'ชื่อที่เสนอมีความยาวเกิน 160 ตัวอักษร';
 return row.reason||'ต้องตรวจสอบเพิ่มเติม';
}
