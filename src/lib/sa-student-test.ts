// Synthetic identities only; never send these to production mutation endpoints.
export type TestProfile={id:string;name:string;grade:string;room:string;kind:string;enrolled:boolean};
export type TestRequest={title:string;status:'PENDING'|'APPROVED'|'REJECTED'};
export const testProfiles:TestProfile[]=[
 {id:'TEST001',name:'นักเรียนทดสอบ 01',grade:'ม.1',room:'1',kind:'ห้องเรียนปกติ',enrolled:false},
 {id:'TEST002',name:'นักเรียนทดสอบ 02',grade:'ม.3',room:'12',kind:'ห้องเรียนพิเศษ (สมมติ)',enrolled:false},
 {id:'TEST003',name:'นักเรียนทดสอบ 03',grade:'ม.4',room:'1',kind:'ห้องเรียนปกติ',enrolled:false},
 {id:'TEST004',name:'นักเรียนทดสอบ 04',grade:'ม.6',room:'5',kind:'ห้องเรียนพิเศษ (สมมติ)',enrolled:true},
];
export function simulateRequest(profile:TestProfile,choice:{source_title:string},reason:string,vacancy:number|null,previous:TestRequest|null):{ok:true;request:TestRequest}|{ok:false;message:string}{
 if(profile.enrolled||previous?.status==='APPROVED')return {ok:false,message:'นักเรียนจำลองมีชุมนุมแล้ว'};
 if(previous?.status==='PENDING')return {ok:false,message:'มีคำขอจำลองรอตรวจสอบอยู่แล้ว'};
 if(vacancy===null||!Number.isFinite(vacancy)||vacancy<=0)return {ok:false,message:'ไม่มีที่ว่างหรือทะเบียนยังไม่พร้อม'};
 if(!reason.trim()||reason.length>500)return {ok:false,message:'กรุณาระบุเหตุผลไม่เกิน 500 ตัวอักษร'};
 return {ok:true,request:{title:choice.source_title,status:'PENDING'}};
}
