-- Default church groups (idempotent): three exclusive categories a member
-- may join only one of, plus the open group everyone can join.
INSERT INTO small_groups (id, name, description, is_exclusive)
SELECT gen_random_uuid(), v.name, v.description, v.is_exclusive
FROM (VALUES
  ('Youth Group', 'Young people of the church - fellowship, worship and service.', true),
  ('Women''s Group', 'Women of the church - prayer, support and fellowship.', true),
  ('Men''s Group', 'Men of the church - fellowship, prayer and service.', true),
  ('All Church Members', 'Open to every member of the church.', false)
) AS v(name, description, is_exclusive)
WHERE NOT EXISTS (
  SELECT 1 FROM small_groups s WHERE s.name = v.name
);
