-- Read only. Use a reviewed, quiescent source or restored copy with UTC session time.
-- The source must match the Sequelize schema. This is not a full backup.
SELECT jsonb_build_object(
  'rows', jsonb_build_object(
    'CLASS', COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY "classId" COLLATE "C") FROM public.classes c), '[]'::jsonb),
    'TEACHER', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY "teacherId" COLLATE "C") FROM public.teachers t), '[]'::jsonb),
    'SUBJECT', COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY "subjectId" COLLATE "C") FROM public.subjects s), '[]'::jsonb),
    'LEARNER', COALESCE((SELECT jsonb_agg(to_jsonb(l) ORDER BY "studentId" COLLATE "C") FROM public.learners l), '[]'::jsonb)
  ),
  'sequence', (SELECT jsonb_build_object('last_value',last_value::text,'is_called',is_called) FROM public.learners_id_seq)
) AS snapshot;
