// Run from project root. Changes only the two schedule labels, never the full file.
const fs = require('node:fs');
const p = 'src/components/group-sports/BoxingDashboard.tsx';
let text = fs.readFileSync(p,'utf8');
const edits = [
 ["['5 ธ.ค.', '', 'รอบรองชนะเลิศ']", "['5 ธ.ค.', 'เริ่ม 13.00 น. (เวลาเริ่มรายการ)', 'รอบรองชนะเลิศชาย']"],
 ['5 ธ.ค. รอบรอง · 6 ธ.ค.', '5 ธ.ค. 13.00 น. เริ่มรอบรองชาย · 6 ธ.ค.']
];
let changed = false;
for (const [oldText,newText] of edits) {
 const oldCount = text.split(oldText).length-1;
 const newCount = text.split(newText).length-1;
 if (oldCount===0 && newCount===1) continue;
 if (oldCount!==1 || newCount!==0) throw new Error('STOP: source differs; inspect BoxingDashboard.tsx before applying');
 text=text.replace(oldText,newText); changed=true;
}
if(changed) fs.writeFileSync(p,text,'utf8');
console.log('READY: boxing session label' + (changed?' updated':' already set'));
