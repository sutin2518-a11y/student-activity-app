// v33.57.14.3: ExcelJS is loaded only when downloading; SheetJS remains the reader.
import {buildBulkWorkbook,buildDependentWorkbook,ageGroups,entrySlots,roleLabels,eventAge,eventGender,eventLabel,genderFormula,eventListFormula,roleListFormula,prefixes,sheets,type BulkEvent,type BulkSchool} from './athletics-bulk-registration';

export async function createAthleticsBulkTemplate(school:BulkSchool,events:BulkEvent[],layout:'legacy'|'dependent'='dependent'){
 const ExcelJS=await import('exceljs');
 const wb=new ExcelJS.Workbook();
 wb.creator='PHAYAO GAMES 2026';
 wb.calcProperties.fullCalcOnLoad=true;
 const dependent=layout==='dependent';
 const data=dependent?buildDependentWorkbook(school,events):buildBulkWorkbook(school,events);
 const individualEvents=events.filter(e=>e.kind!=='relay');
 const eventCodes=['ALL',...events.map(e=>e.code)];
 const namedRanges:{name:string;range:string}[]=[];
 const colLetter=(c:number)=>String.fromCharCode(64+c);
 const addName=(name:string,c:number,start:number,end:number,lastCol=c)=>namedRanges.push({name,range:`'${sheets.guide}'!$${colLetter(c)}$${start}:$${colLetter(lastCol)}$${end}`});
 const byCode=new Map(events.map(e=>[e.code,e]));
 // A short inline list is not sufficient for all 54+ event codes. Use a protected named range.
 const guideRows=data[sheets.guide];
 guideRows[0][6]='รหัสสำหรับเลือกครู';
 eventCodes.forEach((code,i)=>{while(guideRows.length<i+2)guideRows.push([]);guideRows[i+1][6]=code;});
 if(dependent){
  const put=(r:number,c:number,value:string|number)=>{while(guideRows.length<r)guideRows.push([]);guideRows[r-1][c-1]=value;};
  // Named lists are stored in hidden, protected guide columns H:Q. A blank range handles unselected groups.
  let column=8;
  for(const age of ageGroups)for(const gender of ['ชาย','หญิง']){
   const key=`AthList_${age.key}_${gender==='ชาย'?'M':'F'}`;
   const group=individualEvents.filter(e=>eventAge(e)===age.label&&eventGender(e)===gender).map(eventLabel);
   put(1,column,key);group.forEach((label,i)=>put(i+2,column,label));
   addName(key,column,2,Math.max(2,group.length+1));column++;
  }
  put(1,14,'AthBlank');put(2,14,'');addName('AthBlank',14,2,2);
  addName('AthList_NONE_M',14,2,2);addName('AthList_NONE_F',14,2,2);
  put(1,15,'รายการ');put(1,16,'โควตา');
  individualEvents.forEach((e,i)=>{put(i+2,15,eventLabel(e));put(i+2,16,e.max===1?1:2);});
  addName('AthEventRoles',15,2,Math.max(2,individualEvents.length+1),16);
  put(1,17,'สถานะ');put(2,17,roleLabels[0]);put(3,17,roleLabels[1]);
  addName('AthRole1',17,2,2);addName('AthRole2',17,2,3);
 }
 for(const [name,rows] of Object.entries(data)){
  const ws=wb.addWorksheet(name);
  for(const r of rows)ws.addRow(Array.from(r,v=>typeof v==='number'?v:String(v??'')));
  const staff=name===sheets.staff,individual=name===sheets.individual,relay=name===sheets.relay;
  const headerRow=staff?3:1;
  const cols=Math.max(...rows.map(r=>r.length));
  const endRow=staff?120:individual?502:relay?rows.length:rows.length;
  ws.views=[{state:'frozen',xSplit:individual?3:relay?2:0,ySplit:staff?3:individual?2:1,showGridLines:false}];
  ws.properties.defaultRowHeight=22;
  for(let c=1;c<=cols;c++)ws.getColumn(c).width=individual?(c===1?15:c===2?34:c===3?18:dependent?(c===4?20:c===5?14:c%2===0?43:17):24):relay?(c===1?19:c===2?15:c===3?15:c===4?33:c===5?18:56):staff?(c===1?35:c%2===0?29:21):c===1?22:c===2?58:c===7?25:20;
  const list=(values:string[])=>({type:'list' as const,allowBlank:true,formulae:[`"${values.join(',')}"`],showErrorMessage:true,errorStyle:'stop' as const,errorTitle:'ข้อมูลไม่ถูกต้อง',error:'กรุณาเลือกค่าจากรายการ'});
  for(let r=1;r<=endRow;r++){
   const row=ws.getRow(r);
   if(r===headerRow)row.height=34;
   if(individual&&r===2)row.height=64;
   if(individual&&dependent&&r>=3)row.height=32;
   for(let c=1;c<=cols;c++){
    const cell=row.getCell(c);
    const header=r===headerRow||(individual&&r===2);
    const editable=staff?r>=4&&(r!==4||c!==1):individual?r>=3&&(!dependent||c!==5):relay?r>=2&&c>=3&&c<=5:false;
    cell.protection={locked:!editable};
    cell.font={name:'Tahoma',size:11,bold:header,color:{argb:header?'FFFFFFFF':editable?'FF102C50':'FF334155'}};
    cell.alignment={vertical:'middle',horizontal:header?'center':individual&&c>=4?'center':'left',wrapText:header||(!editable&&relay&&c===6)||(individual&&dependent&&r>=3&&c>=6&&c%2===0)};
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:header?(individual&&r===2?'FF166534':'FF0755CE'):editable?'FFFFF8DC':'FFF1F5F9'}};
    cell.border={bottom:{style:'thin',color:{argb:'FFDCE5EE'}},right:{style:'thin',color:{argb:'FFDCE5EE'}}};
    if((staff&&r>=4&&[3,5,7].includes(c))||(individual&&r>=3&&c===3)||(relay&&r>=2&&c===5))cell.numFmt='@';
    if((individual&&r>=3&&c===1)||(relay&&r>=2&&c===3))cell.dataValidation=list(prefixes);
    if(individual&&dependent&&r>=3){
     if(c===4)cell.dataValidation=list(ageGroups.map(a=>a.label));
     if(c===5)cell.value={formula:genderFormula(r),result:''};
     if(c>=6&&c<6+entrySlots*2){
      const formula=c%2===0?eventListFormula(r):roleListFormula(`${colLetter(c-1)}${r}`);
      cell.dataValidation={type:'list',allowBlank:true,formulae:[formula],showErrorMessage:true,errorStyle:'stop',errorTitle:'ข้อมูลไม่ถูกต้อง',error:'เลือกรุ่นอายุ คำนำหน้า และรายการแข่งขันที่ตรงกันก่อน'};
     }
    }
    if(individual&&!dependent&&r>=3&&c>=4){
     const event=byCode.get(String(rows[0][c-1]));
     cell.dataValidation=list(event?.max===1?['1']:['1','2']);
    }
    if(staff&&r>=5&&c===1)cell.dataValidation={type:'list',allowBlank:true,formulae:['AthleticsEventCodes'],showErrorMessage:true,errorStyle:'stop',errorTitle:'รหัสรายการไม่ถูกต้อง',error:'เลือกรหัสรายการจากรายการที่กำหนด'};
   }
  }
  // Long Thai titles in relay and guide need room without changing import columns.
  if(relay)for(let r=2;r<=endRow;r++)ws.getRow(r).height=30;
  if(name===sheets.guide){
   for(let r=2;r<=endRow;r++){const row=ws.getRow(r);if(r<=events.length+1){row.getCell(2).alignment={vertical:'middle',wrapText:true};row.height=30;}else if(row.getCell(1).value){ws.mergeCells(r,1,r,5);row.getCell(1).alignment={vertical:'middle',wrapText:true};row.height=36;}}
   wb.definedNames.add(`'${sheets.guide}'!$G$2:$G$${eventCodes.length+1}`,'AthleticsEventCodes');
   if(dependent){for(const item of namedRanges)wb.definedNames.add(item.range,item.name);for(let c=8;c<=17;c++)ws.getColumn(c).hidden=true;}
  }
  // Protection is for accidental edits, not a security boundary. Import checks still run.
  await ws.protect('CKW2026',{selectLockedCells:true,selectUnlockedCells:true,formatCells:false,formatColumns:false,formatRows:false,insertRows:false,insertColumns:false,deleteRows:false,deleteColumns:false,sort:false,autoFilter:false,spinCount:1000});
 }
 return wb;
}
