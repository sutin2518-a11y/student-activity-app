-- SQL Editor as DB owner after 097. Synthetic names only, read-only.
WITH cases(label,old_name,proposed_name,reason,requested,expected) AS (VALUES
 ('same inferred','สมชาย ใจดี','เด็กชาย สมชาย ใจดี','เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง','เด็กชาย สมชาย ใจดี','เด็กชาย สมชาย ใจดี'),
 ('male age correction','สมชาย ใจดี','เด็กชาย สมชาย ใจดี','เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง','นาย สมชาย ใจดี','นาย สมชาย ใจดี'),
 ('female age correction','สมหญิง ใจดี','นางสาว สมหญิง ใจดี','เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง','เด็กหญิง สมหญิง ใจดี','เด็กหญิง สมหญิง ใจดี'),
 ('reject sex change','สมชาย ใจดี','เด็กชาย สมชาย ใจดี','เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง','นางสาว สมชาย ใจดี',NULL::text),
 ('reject surname edit','สมชาย ใจดี','เด็กชาย สมชาย ใจดี','เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง','นาย สมชาย ใจเย็น',NULL::text),
 ('expand abbreviation','ด.ช.สมชาย ใจดี','เด็กชาย สมชาย ใจดี','ขยายตัวย่อเดิม','เด็กชาย สมชาย ใจดี','เด็กชาย สมชาย ใจดี'),
 ('reject abbreviation override','ด.ช.สมชาย ใจดี','เด็กชาย สมชาย ใจดี','ขยายตัวย่อเดิม','นาย สมชาย ใจดี',NULL::text),
 ('reject null candidate','สมชาย ใจดี',NULL,'ไม่ทราบรุ่นหรือเพศแน่ชัด ให้ตรวจเอกสาร','นาย สมชาย ใจดี',NULL::text),
 ('reject arbitrary title','สมชาย ใจดี','เด็กชาย สมชาย ใจดี','เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง','คุณ สมชาย ใจดี',NULL::text),
 ('reject missing requested','สมชาย ใจดี','เด็กชาย สมชาย ใจดี','เสนอจากรุ่นและเพศ ต้องเทียบเอกสารจริง',NULL,NULL::text)
), checked AS (
 SELECT label,expected,public.sports_prefix_override_v2(old_name,proposed_name,reason,requested) actual FROM cases
) SELECT label,expected,actual,(expected IS NOT DISTINCT FROM actual) AS pass FROM checked;
