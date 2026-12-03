// v33.57.14.3: ExcelJS is loaded only when downloading; SheetJS remains the reader.
import {buildOfficialMatrixWorkbook,matrixCatalog,matrixGuide,matrixFirst,matrixLast,matrixSummaryFormula,prefixGender,buildBulkWorkbook,buildDependentWorkbook,buildUnifiedWorkbook,unifiedSheets,unifiedSlots,ageGroups,entrySlots,roleLabels,eventAge,eventGender,eventLabel,genderFormula,eventListFormula,roleListFormula,prefixes,sheets,type BulkEvent,type BulkSchool} from './athletics-bulk-registration';

export async function createAthleticsBulkTemplate(school:BulkSchool,events:BulkEvent[],layout:'legacy'|'dependent'|'unified'|'matrix'='dependent'){
 const ExcelJS=await import('exceljs');
 const wb=new ExcelJS.Workbook();
 wb.creator='PHAYAO GAMES 2026';
 wb.calcProperties.fullCalcOnLoad=true;
 const unified=layout==='unified';
 const matrix=layout==='matrix'?matrixCatalog(events):null;
 const dependent=layout==='dependent'||unified;
 const guideName=matrix?matrixGuide:unified?unifiedSheets.guide:sheets.guide;
 const data=matrix?buildOfficialMatrixWorkbook(school,events):unified?buildUnifiedWorkbook(school,events):dependent?buildDependentWorkbook(school,events):buildBulkWorkbook(school,events);
 const individualEvents=unified?events:events.filter(e=>e.kind!=='relay');
 const eventCodes=['ALL',...events.map(e=>e.code)];
 const namedRanges:{name:string;range:string}[]=[];
 const colLetter=(c:number)=>String.fromCharCode(64+c);
 const addName=(name:string,c:number,start:number,end:number,lastCol=c)=>namedRanges.push({name,range:`'${guideName}'!$${colLetter(c)}$${start}:$${colLetter(lastCol)}$${end}`});
 const byCode=new Map(events.map(e=>[e.code,e]));
 // A short inline list is not sufficient for all 54+ event codes. Use a protected named range.
 const guideRows=data[guideName];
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
  individualEvents.forEach((e,i)=>{put(i+2,15,eventLabel(e));put(i+2,16,(e.kind==='relay'?e.max!==6:e.max===1)?1:2);});
  addName('AthEventRoles',15,2,Math.max(2,individualEvents.length+1),16);
  put(1,17,'สถานะ');put(2,17,roleLabels[0]);put(3,17,roleLabels[1]);
  addName('AthRole1',17,2,2);addName('AthRole2',17,2,3);
 }
 for(const [name,rows] of Object.entries(data)){
  const ws=wb.addWorksheet(name);
  for(const r of rows)ws.addRow(Array.from(r,v=>typeof v==='number'?v:String(v??'')));
   const group=matrix?.find(g=>g.name===name);
  if(group){
   const cols=3+group.columns.length;
   ws.views=[{state:'frozen',xSplit:3,ySplit:5,showGridLines:false}];
   ws.properties.defaultRowHeight=18;
   ws.pageSetup={paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:1,printTitlesRow:'1:5',printArea:`A1:${colLetter(cols)}48`,margins:{left:.25,right:.25,top:.3,bottom:.3,header:.1,footer:.1}};
   ws.getColumn(1).width=13;ws.getColumn(2).width=32;ws.getColumn(3).width=15;
   for(let c=4;c<=cols;c++)ws.getColumn(c).width=13;
   const list=(values:string[])=>({type:'list' as const,allowBlank:true,formulae:[`"${values.join(',')}"`],showErrorMessage:true,errorStyle:'stop' as const,errorTitle:'ข้อมูลไม่ถูกต้อง',error:'กรุณาเลือกค่าจากรายการ'});
   for(let r=1;r<=48;r++){
    const row=ws.getRow(r);row.height=r===1?28:r===2||r===3?23:r===4?42:r===5?21:r>=46?23:18;
    for(let c=1;c<=cols;c++){
     const cell=row.getCell(c),editable=r>=matrixFirst&&r<=matrixLast,header=r===1||r===4;
     const event=c>=4?group.columns[c-4].event:undefined,relay=event?.kind==='relay',cap=relay?2:event?.max===1?0:1;
     const bg=r===1?'FF07123D':r===4?(relay?'FF047857':event?.kind==='field'?'FF9A3412':'FF0755CE'):r===5?'FFE2E8F0':editable?'FFFFF8DC':r>=46?'FFEAF2F8':'FFF1F5F9';
     cell.protection={locked:!editable};
     cell.font={name:'Tahoma',size:r===1?15:r===5?9:10,bold:!editable,color:{argb:header?'FFFFFFFF':'FF102C50'}};
     cell.alignment={vertical:'middle',horizontal:c===2&&editable?'left':'center',wrapText:!editable};
     cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:bg}};
     cell.border={bottom:{style:'thin',color:{argb:'FFDCE5EE'}},right:{style:'thin',color:{argb:'FFDCE5EE'}}};
     if(editable&&c===1)cell.dataValidation=list(prefixes.filter(p=>prefixGender(p)===group.gender));
     if(editable&&c===3)cell.numFmt='@';
     if(editable&&event)cell.dataValidation=list(cap===0?['1']:['1','2']);
     if(r>=46&&event)cell.value={formula:matrixSummaryFormula(`${colLetter(c)}${r}`,relay,cap),result:r===48?'ไม่ส่ง':0};
    }
   }
   ws.mergeCells(1,1,1,cols);ws.mergeCells(2,2,2,cols);ws.mergeCells(3,1,3,cols);
   for(let r=46;r<=48;r++)ws.mergeCells(r,1,r,3);
   const range=`D${matrixFirst}:${colLetter(cols)}${matrixLast}`;
   ws.addConditionalFormatting({ref:range,rules:[{type:'expression',priority:1,formulae:[`D${matrixFirst}=1`],style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:'FFDCFCE7'}},font:{color:{argb:'FF166534'}}}},{type:'expression',priority:2,formulae:[`D${matrixFirst}=2`],style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:'FFFEF3C7'}},font:{color:{argb:'FF92400E'}}}}]});
   ws.addConditionalFormatting({ref:`D48:${colLetter(cols)}48`,rules:[{type:'expression',priority:3,formulae:['D48="ตรวจสอบ"'],style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:'FFFEE2E2'}},font:{color:{argb:'FFB91C1C'},bold:true}}},{type:'expression',priority:4,formulae:['D48="ครบ"'],style:{fill:{type:'pattern',pattern:'solid',bgColor:{argb:'FFDCFCE7'}},font:{color:{argb:'FF166534'},bold:true}}}]});
   await ws.protect('CKW2026',{selectLockedCells:true,selectUnlockedCells:true,formatCells:false,formatColumns:false,formatRows:false,insertRows:false,insertColumns:false,deleteRows:false,deleteColumns:false,sort:false,autoFilter:false,spinCount:1000});
   continue;
  }
  const staff=name===sheets.staff,individual=name===sheets.individual||name===unifiedSheets.athletes,relay=name===sheets.relay;
  const headerRow=staff?3:1;
  const cols=Math.max(...rows.map(r=>r.length));
  const endRow=staff?120:individual?502:relay?rows.length:rows.length;
  ws.views=[{state:'frozen',xSplit:individual?3:relay?2:0,ySplit:staff?3:individual?2:1,showGridLines:false}];
  ws.properties.defaultRowHeight=22;
  for(let c=1;c<=cols;c++)ws.getColumn(c).width=individual?(c===1?15:c===2?34:c===3?18:dependent?(c===4?20:c===5?14:c%2===0?43:17):24):relay?(c===1?19:c===2?15:c===3?15:c===4?33:c===5?18:c===6?56:25):staff?(c===1?35:c%2===0?29:21):c===1?22:c===2?58:c===7?25:20;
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
     if(c>=6&&c<6+(unified?unifiedSlots:entrySlots)*2){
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
  if(name===guideName){
   for(let r=2;r<=endRow;r++){const row=ws.getRow(r);if(r<=events.length+1){row.getCell(2).alignment={vertical:'middle',wrapText:true};row.height=30;}else if(row.getCell(1).value){ws.mergeCells(r,1,r,5);row.getCell(1).alignment={vertical:'middle',wrapText:true};row.height=36;}}
   wb.definedNames.add(`'${guideName}'!$G$2:$G$${eventCodes.length+1}`,'AthleticsEventCodes');
   if(dependent){for(const item of namedRanges)wb.definedNames.add(item.range,item.name);for(let c=8;c<=17;c++)ws.getColumn(c).hidden=true;}
  }
  // Protection is for accidental edits, not a security boundary. Import checks still run.
  await ws.protect('CKW2026',{selectLockedCells:true,selectUnlockedCells:true,formatCells:false,formatColumns:false,formatRows:false,insertRows:false,insertColumns:false,deleteRows:false,deleteColumns:false,sort:false,autoFilter:false,spinCount:1000});
 }
 return wb;
}
