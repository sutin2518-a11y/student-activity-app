export type ClubSpecialDate={event_date:unknown;title:unknown;activity_type:unknown};
export function clubCalendar(start:string,end:string,weekday:number,makeups:string[],special:ClubSpecialDate[]){
 const holidays=new Map<string,string[]>();
 for(const row of special){if(row.activity_type!=="ALL"&&row.activity_type!=="CLUB")continue;const d=String(row.event_date);if(d<start||d>end)continue;const titles=holidays.get(d)??[];titles.push(String(row.title??"วันงดกิจกรรม"));holidays.set(d,titles);}
 const extra=new Set(makeups),dates:string[]=[],excluded:{date:string;titles:string[]}[]=[],conflicts:string[]=[];
 for(let t=Date.parse(start);t<=Date.parse(end);t+=86400000){const day=new Date(t),d=day.toISOString().slice(0,10);if(day.getUTCDay()!==weekday&&!extra.has(d))continue;const titles=holidays.get(d);if(titles){excluded.push({date:d,titles});if(extra.has(d))conflicts.push(d);}else dates.push(d);}
 return {dates,excluded,conflicts};
}
