-- No changes. Does not list private storage paths or document contents.
select sc.name as school_name,s.status,s.revision,s.submitted_at,
  a.revision as last_return_revision,a.created_at as last_return_at,
  o.created_at as current_file_uploaded_at,
  case when a.created_at is not null and s.revision>a.revision
      and s.submitted_at>a.created_at and o.created_at>a.created_at
    then 'ตรวจพบหลักฐานไฟล์ฉบับหลังส่งคืน (ตรวจรับรองก่อนแก้สถานะ)'
    else 'ยังยืนยันการส่งใหม่ไม่ได้ ให้โรงเรียนตรวจหรือส่งไฟล์ใหม่' end as diagnosis
from public.sports_school_submissions s
join public.sports_competitions c on c.id=s.competition_id
join public.sports_schools sc on sc.id=s.school_id
left join lateral (select x.revision,x.created_at from public.sports_opening_review_audit x
  where x.competition_id=s.competition_id and x.school_id=s.school_id and x.new_status='returned'
  order by x.created_at desc,x.id desc limit 1) a on true
left join storage.objects o on o.bucket_id='sports-school-submissions' and o.name=s.word_path
where c.slug='phayao-secondary-group-sports-2569' and s.status='returned'
order by sc.name;
