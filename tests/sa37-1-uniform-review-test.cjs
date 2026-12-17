const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
function compile(file){const r=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);return r.outputText;}
function evaluate(file,loader=require){const m={exports:{}};new Function('require','module','exports',compile(file))(loader,m,m.exports);return m.exports;}
const lib=evaluate('src/lib/sa-uniform-students.ts');
const m=(id,grade='ม.1')=>({id,student_id_card:String(30000+id),full_name:`นักเรียน ${id}`,grade_level:grade,classroom:'1',no:id});
const r=(id,mid,activity='ลูกเสือ',grade='ม.1',l3='หมู่ 1')=>({id,student_id_card:String(30000+mid),activity_name:activity,grade_level:grade,classroom:'1',level_1:'กลุ่ม 1',level_2:'กอง 1',level_3:l3});
const data={...lib.reconcileStudents([m(1),m(2),m(3),m(4,'ม.2'),m(5,'ม.2')],[r('a',1),r('b',3),r('c',3,'เนตรนารี','ม.1','หมู่ 2'),r('d',4,'ลูกเสือ','ม.2'),r('e',4,'ลูกเสือ','ม.2')]),audit:[]};
const slots=[];let cursor=0,requests=0;
const react={useState(init){const i=cursor++;if(!(i in slots))slots[i]=i===0?data:i===1?false:init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){return {current:init};},useEffect(){},useMemo(f){return f();},useCallback(f){return f;}};
const jsx=(type,props,key)=>({type,props:props||{},key});
function loader(name){if(name==='react')return react;if(name==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:'fragment'};if(name==='@/lib/sa-uniform-students')return lib;if(name==='@/lib/supabase')return {supabase:{auth:{getSession:async()=>{requests++;throw Error('unexpected request');}}}};if(name==='sweetalert2')return {default:{fire:async()=>{throw Error('unexpected mutation');}}};if(name==='@/components/sa/ClubChoicePicker')return {SearchableSelect:()=>null};if(name==='./StudentCombobox')return {default:()=>null};throw Error(name);}
const View=evaluate('src/app/admin/uniform/UniformStudentRegistry.tsx',loader).default;
const render=()=>{cursor=0;return View();};
function nodes(tree){if(tree==null||typeof tree==='boolean')return [];if(Array.isArray(tree))return tree.flatMap(nodes);if(typeof tree!=='object')return [];return [tree,...nodes(tree.props?.children)];}
function text(tree){if(tree==null||typeof tree==='boolean')return '';if(Array.isArray(tree))return tree.map(text).join('');if(typeof tree!=='object')return String(tree);if(typeof tree.type==='function')return text(tree.type(tree.props));return text(tree.props?.children);}
function find(tree,type,label){const n=nodes(tree).find(n=>n.type===type&&text(n).includes(label));assert.ok(n,`missing ${type} ${label}`);return n;}
let tree=render();
find(tree,'select','ทุกระดับชั้น').props.onChange({target:{value:'1'}});tree=render();
find(tree,'button','มีหลายแถว / รอตรวจ').props.onClick();tree=render();
assert.equal(find(tree,'select','ทุกระดับชั้น').props.value,'');assert.equal(find(tree,'select','ทุกสถานะ').props.value,'MULTIPLE');
assert.match(text(find(tree,'h3','รายชื่อนักเรียน')),/2 คน/);
let body=find(tree,'tbody','นักเรียน');assert.equal(nodes(body).filter(n=>n.type==='tr').length,2);
assert.match(text(body),/เนตรนารี/);assert.match(text(body),/หมู่ 2/);assert.match(text(body),/2 แถวในทะเบียนกิจกรรม/);assert.match(text(body),/ม\.2\/1/);assert.doesNotMatch(text(body),/ม\.ม\./);
assert.equal(find(tree,'button','มีหลายแถว / รอตรวจ').props['aria-pressed'],true);
find(body,'button','เลือก').props.onClick();tree=render();assert.match(text(tree),/ยังคงรายการที่เลือกไว้ 1 คน/);
find(tree,'button','ไม่มีสังกัด').props.onClick();tree=render();assert.match(text(find(tree,'h3','รายชื่อนักเรียน')),/2 คน/);assert.match(text(tree),/ยังคงรายการที่เลือกไว้ 1 คน/);
find(tree,'button','ข้อมูลไม่ตรงทะเบียน').props.onClick();tree=render();assert.match(text(tree),/ไม่พบนักเรียนตามตัวกรองนี้/);
find(tree,'button','แสดงทั้งหมด').props.onClick();tree=render();assert.match(text(find(tree,'h3','รายชื่อนักเรียน')),/5 คน/);
find(tree,'button','ประวัติย้ายสังกัด').props.onClick();tree=render();assert.match(text(tree),/ยังไม่มีประวัติการย้ายสังกัด/);
find(tree,'button','พร้อมย้าย').props.onClick();tree=render();assert.match(text(find(tree,'h3','รายชื่อนักเรียน')),/1 คน/);
assert.equal(requests,0);compile('src/app/admin/uniform/UniformRegistryClient.tsx');
console.log('PASS_SA37_1_UNIFORM_REVIEW_MOCK');
