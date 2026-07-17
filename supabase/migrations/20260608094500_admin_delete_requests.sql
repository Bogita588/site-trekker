DROP POLICY IF EXISTS "Requester delete own editable requests" ON public.site_visit_requests;
DROP POLICY IF EXISTS "Requesters delete own editable requests, admins delete all" ON public.site_visit_requests;
CREATE POLICY "Requesters delete own editable requests, admins delete all"
ON public.site_visit_requests
FOR DELETE TO authenticated
USING (
  (requester_id = auth.uid() AND status IN ('draft', 'rejected'))
  OR public.is_approver_or_admin(auth.uid())
);

NOTIFY pgrst, 'reload schema';
