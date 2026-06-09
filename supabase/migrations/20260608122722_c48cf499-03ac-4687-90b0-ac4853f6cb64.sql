CREATE POLICY "Admins delete any request" ON public.site_visit_requests FOR DELETE USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins delete any projects" ON public.site_visit_projects FOR DELETE USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins delete any team" ON public.site_visit_team_members FOR DELETE USING (public.is_admin(auth.uid()));