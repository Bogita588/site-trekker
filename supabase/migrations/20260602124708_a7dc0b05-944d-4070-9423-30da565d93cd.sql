
-- Roles enum and user_roles table (separate from profiles for security)
CREATE TYPE public.app_role AS ENUM ('requester', 'approver', 'admin');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);

CREATE TABLE public.site_visit_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_name TEXT NOT NULL,
  vehicle_name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  request_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  total_km NUMERIC NOT NULL DEFAULT 0,
  fuel_litres NUMERIC NOT NULL DEFAULT 0,
  fuel_rate NUMERIC NOT NULL DEFAULT 233,
  fuel_cost NUMERIC NOT NULL DEFAULT 0,
  accommodation_days NUMERIC NOT NULL DEFAULT 0,
  accommodation_rate NUMERIC NOT NULL DEFAULT 5000,
  accommodation_cost NUMERIC NOT NULL DEFAULT 0,
  breakfast_rate NUMERIC NOT NULL DEFAULT 500,
  breakfast_cost NUMERIC NOT NULL DEFAULT 0,
  lunch_rate NUMERIC NOT NULL DEFAULT 1000,
  lunch_cost NUMERIC NOT NULL DEFAULT 0,
  total_cost NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  approval_comment TEXT,
  approved_by UUID REFERENCES auth.users(id),
  approved_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.site_visit_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.site_visit_requests(id) ON DELETE CASCADE,
  project_name TEXT NOT NULL,
  description TEXT,
  county TEXT,
  visit_date DATE,
  distance_km NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.site_visit_team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.site_visit_requests(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL,
  department TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fuel_rate NUMERIC NOT NULL DEFAULT 233,
  fuel_consumption_km_per_litre NUMERIC NOT NULL DEFAULT 10,
  accommodation_rate NUMERIC NOT NULL DEFAULT 5000,
  breakfast_rate NUMERIC NOT NULL DEFAULT 500,
  lunch_rate NUMERIC NOT NULL DEFAULT 1000,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.settings (fuel_rate, fuel_consumption_km_per_litre, accommodation_rate, breakfast_rate, lunch_rate)
VALUES (233, 10, 5000, 500, 1000);

-- GRANTS
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_visit_requests TO authenticated;
GRANT ALL ON public.site_visit_requests TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_visit_projects TO authenticated;
GRANT ALL ON public.site_visit_projects TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_visit_team_members TO authenticated;
GRANT ALL ON public.site_visit_team_members TO service_role;

GRANT SELECT, UPDATE ON public.settings TO authenticated;
GRANT ALL ON public.settings TO service_role;

-- has_role function
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_approver_or_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('approver','admin')
  )
$$;

-- RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visit_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visit_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visit_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- profiles policies
CREATE POLICY "Profiles viewable by authenticated" ON public.profiles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users insert own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id);

-- user_roles policies
CREATE POLICY "Users view own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin'));

-- site_visit_requests
CREATE POLICY "Requesters view own, approvers view all" ON public.site_visit_requests
  FOR SELECT TO authenticated USING (
    requester_id = auth.uid() OR public.is_approver_or_admin(auth.uid())
  );
CREATE POLICY "Authenticated insert own request" ON public.site_visit_requests
  FOR INSERT TO authenticated WITH CHECK (requester_id = auth.uid());
CREATE POLICY "Requester update own pending, approvers update all" ON public.site_visit_requests
  FOR UPDATE TO authenticated USING (
    (requester_id = auth.uid() AND status = 'pending') OR public.is_approver_or_admin(auth.uid())
  );
CREATE POLICY "Requester delete own pending" ON public.site_visit_requests
  FOR DELETE TO authenticated USING (
    requester_id = auth.uid() AND status = 'pending'
  );

-- site_visit_projects
CREATE POLICY "Projects viewable" ON public.site_visit_projects
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.site_visit_requests r WHERE r.id = request_id
      AND (r.requester_id = auth.uid() OR public.is_approver_or_admin(auth.uid())))
  );
CREATE POLICY "Insert projects for own request" ON public.site_visit_projects
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.site_visit_requests r WHERE r.id = request_id AND r.requester_id = auth.uid())
  );
CREATE POLICY "Delete projects own pending" ON public.site_visit_projects
  FOR DELETE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.site_visit_requests r WHERE r.id = request_id AND r.requester_id = auth.uid() AND r.status = 'pending')
  );

-- site_visit_team_members
CREATE POLICY "Team viewable" ON public.site_visit_team_members
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.site_visit_requests r WHERE r.id = request_id
      AND (r.requester_id = auth.uid() OR public.is_approver_or_admin(auth.uid())))
  );
CREATE POLICY "Insert team for own request" ON public.site_visit_team_members
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.site_visit_requests r WHERE r.id = request_id AND r.requester_id = auth.uid())
  );
CREATE POLICY "Delete team own pending" ON public.site_visit_team_members
  FOR DELETE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.site_visit_requests r WHERE r.id = request_id AND r.requester_id = auth.uid() AND r.status = 'pending')
  );

-- settings
CREATE POLICY "Settings viewable by authenticated" ON public.settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins update settings" ON public.settings
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Auto-create profile + default role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), NEW.email);

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'requester');

  -- First user becomes admin
  IF (SELECT COUNT(*) FROM auth.users) = 1 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'approver')
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
