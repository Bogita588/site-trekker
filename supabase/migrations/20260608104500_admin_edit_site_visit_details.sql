DROP POLICY IF EXISTS "Requester update own pending, approvers update all" ON public.site_visit_requests;
DROP POLICY IF EXISTS "Requesters update own editable requests, admins update all" ON public.site_visit_requests;
CREATE POLICY "Requesters update own editable requests, admins update all"
ON public.site_visit_requests
FOR UPDATE TO authenticated
USING (
  (requester_id = auth.uid() AND status IN ('draft', 'rejected'))
  OR public.is_approver_or_admin(auth.uid())
)
WITH CHECK (
  (requester_id = auth.uid() AND status IN ('draft', 'pending', 'rejected'))
  OR public.is_approver_or_admin(auth.uid())
);

DROP POLICY IF EXISTS "Requester delete own pending" ON public.site_visit_requests;
DROP POLICY IF EXISTS "Requester delete own editable requests" ON public.site_visit_requests;
DROP POLICY IF EXISTS "Requesters delete own editable requests, admins delete all" ON public.site_visit_requests;
CREATE POLICY "Requesters delete own editable requests, admins delete all"
ON public.site_visit_requests
FOR DELETE TO authenticated
USING (
  (requester_id = auth.uid() AND status IN ('draft', 'rejected'))
  OR public.is_approver_or_admin(auth.uid())
);

DROP POLICY IF EXISTS "Insert projects for own request" ON public.site_visit_projects;
DROP POLICY IF EXISTS "Insert projects for own editable request" ON public.site_visit_projects;
DROP POLICY IF EXISTS "Insert projects for own editable request or admin" ON public.site_visit_projects;
CREATE POLICY "Insert projects for own editable request or admin"
ON public.site_visit_projects
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.id = request_id
      AND (
        (r.requester_id = auth.uid() AND r.status IN ('draft', 'rejected'))
        OR public.is_approver_or_admin(auth.uid())
      )
  )
);

DROP POLICY IF EXISTS "Delete projects own pending" ON public.site_visit_projects;
DROP POLICY IF EXISTS "Delete projects own editable" ON public.site_visit_projects;
DROP POLICY IF EXISTS "Delete projects own editable or admin" ON public.site_visit_projects;
CREATE POLICY "Delete projects own editable or admin"
ON public.site_visit_projects
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.id = request_id
      AND (
        (r.requester_id = auth.uid() AND r.status IN ('draft', 'rejected'))
        OR public.is_approver_or_admin(auth.uid())
      )
  )
);

DROP POLICY IF EXISTS "Update projects own editable" ON public.site_visit_projects;
DROP POLICY IF EXISTS "Update projects own editable or admin" ON public.site_visit_projects;
CREATE POLICY "Update projects own editable or admin"
ON public.site_visit_projects
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.id = request_id
      AND (
        (r.requester_id = auth.uid() AND r.status IN ('draft', 'rejected'))
        OR public.is_approver_or_admin(auth.uid())
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.id = request_id
      AND (
        (r.requester_id = auth.uid() AND r.status IN ('draft', 'rejected'))
        OR public.is_approver_or_admin(auth.uid())
      )
  )
);

DROP POLICY IF EXISTS "Insert team for own request" ON public.site_visit_team_members;
DROP POLICY IF EXISTS "Insert team for own editable request" ON public.site_visit_team_members;
DROP POLICY IF EXISTS "Insert team for own editable request or admin" ON public.site_visit_team_members;
CREATE POLICY "Insert team for own editable request or admin"
ON public.site_visit_team_members
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.id = request_id
      AND (
        (r.requester_id = auth.uid() AND r.status IN ('draft', 'rejected'))
        OR public.is_approver_or_admin(auth.uid())
      )
  )
);

DROP POLICY IF EXISTS "Delete team own pending" ON public.site_visit_team_members;
DROP POLICY IF EXISTS "Delete team own editable" ON public.site_visit_team_members;
DROP POLICY IF EXISTS "Delete team own editable or admin" ON public.site_visit_team_members;
CREATE POLICY "Delete team own editable or admin"
ON public.site_visit_team_members
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.id = request_id
      AND (
        (r.requester_id = auth.uid() AND r.status IN ('draft', 'rejected'))
        OR public.is_approver_or_admin(auth.uid())
      )
  )
);

DROP POLICY IF EXISTS "Update team own editable" ON public.site_visit_team_members;
DROP POLICY IF EXISTS "Update team own editable or admin" ON public.site_visit_team_members;
CREATE POLICY "Update team own editable or admin"
ON public.site_visit_team_members
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.id = request_id
      AND (
        (r.requester_id = auth.uid() AND r.status IN ('draft', 'rejected'))
        OR public.is_approver_or_admin(auth.uid())
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.site_visit_requests r
    WHERE r.id = request_id
      AND (
        (r.requester_id = auth.uid() AND r.status IN ('draft', 'rejected'))
        OR public.is_approver_or_admin(auth.uid())
      )
  )
);

NOTIFY pgrst, 'reload schema';
