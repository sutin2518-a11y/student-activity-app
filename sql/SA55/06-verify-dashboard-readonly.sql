-- SA55.3 | Read-only validation, run after 05-dashboard-units.sql.
-- Change '2569' only if the academic year has changed. No data writes.
with result as materialized (select public.sa_rotc_dashboard_v2('2569','ทุกกองร้อย',5) as data)
select (data->>'students')::integer as students_all,
       (data->>'passedStudents')::integer as passed_students,
       (data->>'volunteerRecords')::integer as volunteer_records from result;

select company,platoon,squad,students
from jsonb_to_recordset(public.sa_rotc_unit_options('2569','ทุกกองร้อย'))
  as t(company text,platoon text,squad text,students integer)
order by company,platoon,squad;

select
  has_function_privilege('service_role','public.sa_rotc_unit_options(text,text)','EXECUTE') as service_can_read_units,
  has_function_privilege('service_role','public.sa_rotc_dashboard_v2(text,text,integer)','EXECUTE') as service_can_read_dashboard,
  has_function_privilege('authenticated','public.sa_rotc_dashboard_v2(text,text,integer)','EXECUTE') as client_can_call_dashboard_directly;
-- Expected: service_can_read_units=true, service_can_read_dashboard=true, client_can_call_dashboard_directly=false.
