'use client';
import {useRef,useState} from 'react';
import {supabase} from '@/lib/supabase';

type AwardRow={event_code:string|null;event_name:string;sport_code:string|null;first_school:string;second_school:string;third_school:string;joint_third_school:string};
const sports=[['FB','ฟุตบอล'],['FS','ฟุตซอล'],['BB','บาสเกตบอล'],['VB','วอลเลย์บอล'],['ST','เซปักตะกร้อ'],['PT','เปตอง'],['TT','เทเบิลเทนนิส'],['BX','มวยสากล'],['AT','กรีฑา'],['ES','อีสปอร์ต (RoV)']] as const;
const groupIndex=(r:AwardRow)=>{const i=sports.findIndex(s=>s[0]===r.sport_code);return i<0?sports.length:i;};
const sportName=(r:AwardRow)=>sports[groupIndex(r)]?.[1]??'อื่น ๆ';
export default function McAwardsExport({competitionId}:{competitionId:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');const lock=useRef(false);
 async function download(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const {data,error:rpcError}=await supabase.rpc('sports_mc_awards_export_594j',{p_comp:competitionId});
   if(rpcError)throw new Error(rpcError.code==='PGRST202'?'ยังไม่ได้ติดตั้ง SQL 29 สำหรับส่งออกผลรางวัล':rpcError.message);
   if(!Array.isArray(data?.rows)||!data.exported_at)throw new Error('ข้อมูลผลรางวัลไม่สมบูรณ์');
   const rows=(data.rows as AwardRow[]).sort((a,b)=>groupIndex(a)-groupIndex(b)||(a.event_code??'').localeCompare(b.event_code??'','en',{numeric:true})||a.event_name.localeCompare(b.event_name,'th'));
   if(!rows.length){setNotice('ยังไม่มีผลรางวัลที่ประกาศแล้ว');return;}
   const ExcelJS=await import('exceljs');
   const book=new ExcelJS.Workbook();book.creator='ภูลังกาเกมส์';
   const stamp=new Date(data.exported_at);
   if(!Number.isFinite(stamp.getTime()))throw new Error('เวลาออกรายงานไม่ถูกต้อง');
   const time=stamp.toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'});
   function append(name:string,items:AwardRow[]){
    const sheet=book.addWorksheet(name,{views:[{state:'frozen',ySplit:4}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:4',margins:{left:0.25,right:0.25,top:0.35,bottom:0.35,header:0.15,footer:0.15}}});
    sheet.columns=[{width:8},{width:19},{width:18},{width:46},{width:31},{width:31},{width:31},{width:31}];
    sheet.mergeCells('A1:H1');sheet.getCell('A1').value='ภูลังกาเกมส์ ครั้งที่ 30 ประจำปี 2569 · ผลรางวัลสำหรับพิธีกร';
    sheet.getCell('A1').font={name:'Tahoma',size:18,bold:true,color:{argb:'FFFFFFFF'}};sheet.getCell('A1').fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF991B1B'}};sheet.getCell('A1').alignment={vertical:'middle',horizontal:'center'};sheet.getRow(1).height=34;
    sheet.mergeCells('A2:H2');sheet.getCell('A2').value=`${name} · ${items.length} รายการ · ข้อมูล ณ ${time} น.`;sheet.getRow(2).height=24;
    sheet.mergeCells('A3:H3');sheet.getCell('A3').value='เฉพาะผลที่ประกาศในระบบแล้ว · ช่องว่าง = ไม่มีอันดับนั้นในข้อมูลที่ประกาศ';sheet.getRow(3).height=22;
    for(const n of [2,3])sheet.getRow(n).font={name:'Tahoma',size:11,color:{argb:'FF475569'}};
    const header=sheet.addRow(['ลำดับ','ชนิดกีฬา','รหัสรายการ','รายการแข่งขัน','อันดับ 1','อันดับ 2','อันดับ 3','อันดับ 3 ร่วม']);header.height=28;
    header.eachCell(cell=>{cell.font={name:'Tahoma',size:12,bold:true,color:{argb:'FFFFFFFF'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF991B1B'}};cell.alignment={horizontal:'center',vertical:'middle',wrapText:true};});
    items.forEach((r,i)=>{const row=sheet.addRow([i+1,sportName(r),r.event_code??'',r.event_name,r.first_school,r.second_school,r.third_school,r.joint_third_school]);row.height=42;row.eachCell({includeEmpty:true},(cell,col)=>{cell.font={name:'Tahoma',size:12,bold:col>=5};cell.alignment={vertical:'middle',horizontal:col===1?'center':'left',wrapText:true};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:col===5?'FFFFF7DA':col===6?'FFF1F5F9':col>=7?'FFFFF0E6':i%2?'FFF8FAFC':'FFFFFFFF'}};cell.border={bottom:{style:'thin',color:{argb:'FFE2E8F0'}}};});});
    if(!items.length){sheet.mergeCells('A5:H5');sheet.getCell('A5').value='ยังไม่มีผลรางวัลที่ประกาศในระบบ ณ เวลาที่ดาวน์โหลด';sheet.getRow(5).height=25;}
    else sheet.autoFilter={from:'A4',to:`H${4+items.length}`};
    sheet.pageSetup.printArea=`A1:H${Math.max(5,4+items.length)}`;
   }
   append('รวมผลรางวัล',rows);for(const [code,label] of sports)append(label,rows.filter(r=>r.sport_code===code));
   const other=rows.filter(r=>groupIndex(r)===sports.length);if(other.length)append('อื่น ๆ',other);
   const bytes=await book.xlsx.writeBuffer();const blob=new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`ผลรางวัลกีฬากลุ่ม-พิธีกร-2569-${stamp.toISOString().replace(/[:.]/g,'-')}.xlsx`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   setNotice(`ส่งออก ${rows.length} รายการ`);
  }catch(e){setError(e instanceof Error?e.message:'ดาวน์โหลดไม่สำเร็จ');}finally{lock.current=false;setBusy(false);}
 }
 return <div className="mb-4 flex flex-wrap items-center gap-2"><button type="button" disabled={busy} onClick={()=>void download()} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{busy?'กำลังเตรียม Excel…':'↓ ดาวน์โหลดผลรางวัลสำหรับพิธีกร (Excel)'}</button>{notice&&<span role="status" className="text-sm text-emerald-800">{notice}</span>}{error&&<span role="alert" className="text-sm text-red-700">{error}</span>}</div>;
}
