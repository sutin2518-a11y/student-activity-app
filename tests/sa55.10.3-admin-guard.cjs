const fs=require('fs');
const assert=require('node:assert/strict');
function read(file){return fs.readFileSync(file,'utf8');}
const root=process.cwd()+'/src/';
const server=read(root+'lib/rotc/server.ts');
const admin=read(root+'lib/sa-main-admin.ts');
const dashboard=read(root+'app/api/student/dashboard/route.ts');
const studentUi=read(root+'components/student-dashboard/StudentDashboard.tsx');
const previewUi=read(root+'components/student-dashboard/AdminStudentPreview.tsx');
assert.ok(server.indexOf('if(isAdmin){')>0 && server.indexOf('if(isAdmin){') < server.indexOf('const teacherQ=await'), 'Admin must bootstrap BEFORE instructor query');
assert.ok(server.includes('evaluationYears:[1,2,3],evaluationAll:true'), 'Admin can view all training years');
assert.ok(admin.includes('role !== "admin"') && admin.includes('permitted.has(normalized)'), 'Main admin requires role AND allowlist');
assert.ok(dashboard.includes('if(!isMainAdmin)throw new DashboardError(403,"ADMIN_ONLY"'), 'Search restricted to main admin');
assert.ok(dashboard.includes('if(asPreview && !isMainAdmin)'), 'Preview restricted to main admin');
assert.ok(studentUi.includes('readOnly={readOnly}'), 'Summary cards read-only in preview');
assert.ok(previewUi.includes('getSession()') && !previewUi.includes('method:"POST"'), 'Preview has no student write calls');
console.log('PASS SA55.10.3 static authorization boundary and preview safeguards');
