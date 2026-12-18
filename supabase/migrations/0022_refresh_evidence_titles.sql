-- Skill explanations keep a snapshot of their evidence (explanation.evidence[*]). Some snapshots
-- still show evidence titles from before 0021 renamed the evidence rows. Copy each snapshot entry's
-- title from its evidence row, so students and officers see the current title.
-- Also refresh the Password Policy Checker's first sample input (code-012) to match
-- data/questions/coding.json (same verdict: VALID).
--
-- Row auditing is paused for the bulk rewrite and replaced by one summary audit row per college,
-- so the audit log records the change without copying every old explanation into new rows.
-- Everything runs in one transaction: if any statement fails, the triggers stay on and nothing changes.
begin;

select public.admin_set_audit_triggers(false);

with refreshed as (
  select s.id,
         jsonb_set(s.explanation, '{evidence}',
           (select jsonb_agg(case when e.title is not null and e.title is distinct from el->>'title'
                                  then jsonb_set(el, '{title}', to_jsonb(e.title)) else el end
                             order by ord)
              from jsonb_array_elements(s.explanation->'evidence') with ordinality as a(el, ord)
              left join public.evidence e on e.id::text = el->>'id')) as explanation
    from public.student_skills s
   where jsonb_typeof(s.explanation->'evidence') = 'array'
     and jsonb_array_length(s.explanation->'evidence') > 0
), changed as (
  update public.student_skills s
     set explanation = r.explanation
    from refreshed r
   where s.id = r.id
     and s.explanation is distinct from r.explanation
  returning s.college_id
)
select public.log_audit(
  college_id, null, 'system', 'UPDATE', 'student_skills', null,
  jsonb_build_object(
    'migration', '0022_refresh_evidence_titles',
    'change', 'evidence titles in skill explanations refreshed from the evidence table',
    'rows', count(*)))
from changed
group by college_id;

select public.admin_set_audit_triggers(true);

update public.questions
   set content = jsonb_set(content, '{sampleTests,0,stdin}', to_jsonb(E'3\nPlacify@2026\nshort1A!\npassword\n'::text))
 where college_id is null
   and type = 'coding'
   and content->>'id' = 'code-012'
   and content #>> '{sampleTests,0,stdin}' is distinct from E'3\nPlacify@2026\nshort1A!\npassword\n';

commit;
