export const BOX_WEIGHTS = [36,39,42,45,48,51,54,57,60,64,67,71,75] as const;
export const BOX_CODES = BOX_WEIGHTS.flatMap(w=>[`GS3-BX-${w}M`,`GS3-BX-${w}F`]);
export function boxingDivision(code?:string|null){
  const match=code?.match(/^GS3-BX-(\d+)([MF])$/);
  if(!match)return null;
  const low=Number(match[1]);
  const index=BOX_WEIGHTS.findIndex(w=>w===low);
  if(index<0)return null;
  const high=BOX_WEIGHTS[index+1];
  return {gender:match[2]==="M"?"ชาย":"หญิง",weight:`เกิน ${low}${high?` – ไม่เกิน ${high}`:""} กก.`};
}
export function weightLabel(code:string){
  const division=boxingDivision(code);
  return division?`${division.weight} ${division.gender}`:code;
}
export function weightFits(code:string,weight:number){const m=code.match(/^GS3-BX-(\d+)[MF]$/);if(!m||!Number.isFinite(weight))return false;const lo=Number(m[1]);const i=BOX_WEIGHTS.findIndex(w=>w===lo);return i>=0&&weight>lo&&(i===BOX_WEIGHTS.length-1||weight<=BOX_WEIGHTS[i+1]);}
export const BOX_VENUE='โรงเรียนราชประชานุเคราะห์ 24';
