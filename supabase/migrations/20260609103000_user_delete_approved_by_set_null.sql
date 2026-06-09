DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT con.conname
  INTO constraint_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  JOIN unnest(con.conkey) WITH ORDINALITY AS cols(attnum, ord) ON true
  JOIN pg_attribute attr ON attr.attrelid = con.conrelid AND attr.attnum = cols.attnum
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'site_visit_requests'
    AND con.contype = 'f'
    AND attr.attname = 'approved_by'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE public.site_visit_requests DROP CONSTRAINT %I',
      constraint_name
    );
  END IF;
END $$;

ALTER TABLE public.site_visit_requests
  ADD CONSTRAINT site_visit_requests_approved_by_fkey
  FOREIGN KEY (approved_by)
  REFERENCES auth.users(id)
  ON DELETE SET NULL;
