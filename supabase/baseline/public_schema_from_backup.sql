--
-- PostgreSQL database dump
--

\restrict QBF48PacekhvA2Vko7d6jotVPiYYEx6wncTGXsElzuPM5iDdmtuJFFZaJV1B317

-- Dumped from database version 17.6
-- Dumped by pg_dump version 18.6 (Debian 18.6-3)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: app_role; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.app_role AS ENUM (
    'admin',
    'machine',
    'technician',
    'executive'
);


ALTER TYPE public.app_role OWNER TO postgres;

--
-- Name: maintainx_assignment_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.maintainx_assignment_status AS ENUM (
    'assigned',
    'in_progress',
    'done',
    'cancelled'
);


ALTER TYPE public.maintainx_assignment_status OWNER TO postgres;

--
-- Name: current_machine_id(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.current_machine_id() RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT machine_id FROM public.user_roles
  WHERE user_id = auth.uid() AND role = 'machine'
  LIMIT 1
$$;


ALTER FUNCTION public.current_machine_id() OWNER TO postgres;

--
-- Name: current_technician_id(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.current_technician_id() RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT technician_id FROM public.user_roles
  WHERE user_id = auth.uid() AND role = 'technician'
  LIMIT 1
$$;


ALTER FUNCTION public.current_technician_id() OWNER TO postgres;

--
-- Name: has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;


ALTER FUNCTION public.has_role(_user_id uuid, _role public.app_role) OWNER TO postgres;

--
-- Name: technicians_lock_admin_fields(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.technicians_lock_admin_fields() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  -- Service role (admin server functions) bypasses the lock
  IF auth.uid() IS NULL OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF NEW.name IS DISTINCT FROM OLD.name
     OR NEW.employee_id IS DISTINCT FROM OLD.employee_id
     OR NEW.specialty IS DISTINCT FROM OLD.specialty
     OR NEW.hire_date IS DISTINCT FROM OLD.hire_date
     OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
     OR NEW.initials IS DISTINCT FROM OLD.initials
     OR NEW.color IS DISTINCT FROM OLD.color
     OR NEW.active IS DISTINCT FROM OLD.active
     OR NEW.shift_start IS DISTINCT FROM OLD.shift_start
     OR NEW.shift_end IS DISTINCT FROM OLD.shift_end
     OR NEW.works_sun IS DISTINCT FROM OLD.works_sun
     OR NEW.works_mon IS DISTINCT FROM OLD.works_mon
     OR NEW.works_tue IS DISTINCT FROM OLD.works_tue
     OR NEW.works_wed IS DISTINCT FROM OLD.works_wed
     OR NEW.works_thu IS DISTINCT FROM OLD.works_thu
     OR NEW.works_fri IS DISTINCT FROM OLD.works_fri
     OR NEW.works_sat IS DISTINCT FROM OLD.works_sat
  THEN
    RAISE EXCEPTION 'Only admins can modify protected technician fields';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.technicians_lock_admin_fields() OWNER TO postgres;

--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.update_updated_at_column() OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin_notification_prefs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.admin_notification_prefs (
    user_id uuid NOT NULL,
    notify_machine_down boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.admin_notification_prefs OWNER TO postgres;

--
-- Name: app_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.app_settings (
    key text NOT NULL,
    value text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.app_settings OWNER TO postgres;

--
-- Name: executive_notes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.executive_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    author_id uuid NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    scope text DEFAULT 'plant'::text NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.executive_notes OWNER TO postgres;

--
-- Name: inspection_tour_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.inspection_tour_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tour_id uuid NOT NULL,
    machine_id integer NOT NULL,
    responses_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    checklist_snapshot_json jsonb DEFAULT '[]'::jsonb NOT NULL,
    notes text,
    has_anomaly boolean DEFAULT false NOT NULL,
    wo_id bigint,
    wo_creation_failed boolean DEFAULT false NOT NULL,
    wo_error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.inspection_tour_items OWNER TO postgres;

--
-- Name: inspection_tours; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.inspection_tours (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_at timestamp with time zone,
    started_by uuid,
    procedure_id bigint NOT NULL,
    procedure_title text NOT NULL,
    status text DEFAULT 'in_progress'::text NOT NULL,
    summary_json jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inspection_tours_status_check CHECK ((status = ANY (ARRAY['in_progress'::text, 'done'::text, 'cancelled'::text])))
);


ALTER TABLE public.inspection_tours OWNER TO postgres;

--
-- Name: license_types; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.license_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.license_types OWNER TO postgres;

--
-- Name: machine_technician_preferences; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.machine_technician_preferences (
    machine_id integer NOT NULL,
    technician_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.machine_technician_preferences OWNER TO postgres;

--
-- Name: machines; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.machines (
    id integer NOT NULL,
    name text NOT NULL,
    status text DEFAULT 'running'::text NOT NULL,
    breakdown_started_at timestamp with time zone,
    acknowledged_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    category text DEFAULT 'shears'::text NOT NULL,
    technician_names text[] DEFAULT '{}'::text[] NOT NULL,
    pin text,
    auth_user_id uuid,
    reported_area text,
    reported_symptom text,
    assigned_technician_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    assigned_at timestamp with time zone,
    escalated_at timestamp with time zone,
    station_id uuid,
    machine_type text,
    areas text[],
    CONSTRAINT machines_pin_format CHECK (((pin IS NULL) OR (pin ~ '^[0-9]{6}$'::text))),
    CONSTRAINT machines_status_check CHECK ((status = ANY (ARRAY['running'::text, 'down'::text, 'under_repair'::text, 'pm'::text])))
);


ALTER TABLE public.machines OWNER TO postgres;

--
-- Name: machines_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

ALTER TABLE public.machines ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.machines_id_seq
    START WITH 1000
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: maintainx_assignments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.maintainx_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    wo_id integer NOT NULL,
    wo_title_snapshot text DEFAULT ''::text NOT NULL,
    technician_id uuid NOT NULL,
    assigned_by uuid,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    status public.maintainx_assignment_status DEFAULT 'assigned'::public.maintainx_assignment_status NOT NULL,
    acknowledged_at timestamp with time zone,
    done_at timestamp with time zone,
    closure_notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.maintainx_assignments OWNER TO postgres;

--
-- Name: pm_schedules; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.pm_schedules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    machine_id integer NOT NULL,
    planned_start timestamp with time zone NOT NULL,
    status text DEFAULT 'planned'::text NOT NULL,
    started_at timestamp with time zone,
    closed_at timestamp with time zone,
    technician_names text[] DEFAULT '{}'::text[] NOT NULL,
    notes text,
    closure_notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.pm_schedules OWNER TO postgres;

--
-- Name: pm_work_orders; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.pm_work_orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    pm_id uuid NOT NULL,
    wo_id bigint NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.pm_work_orders OWNER TO postgres;

--
-- Name: push_subscriptions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.push_subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    technician_id uuid,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid,
    CONSTRAINT push_subscriptions_owner_check CHECK (((technician_id IS NOT NULL) OR (user_id IS NOT NULL)))
);


ALTER TABLE public.push_subscriptions OWNER TO postgres;

--
-- Name: repair_history; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.repair_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    machine_id integer NOT NULL,
    breakdown_at timestamp with time zone NOT NULL,
    acknowledged_at timestamp with time zone NOT NULL,
    closed_at timestamp with time zone DEFAULT now() NOT NULL,
    repair_description text NOT NULL,
    total_downtime_minutes integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    technician_names text[] DEFAULT '{}'::text[] NOT NULL,
    machine_area text,
    problem_type text,
    closure_notes text,
    maintainx_work_order_id bigint,
    reported_area text,
    reported_symptom text,
    cancelled boolean DEFAULT false NOT NULL,
    cancelled_by text
);


ALTER TABLE public.repair_history OWNER TO postgres;

--
-- Name: stations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.stations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    pin text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.stations OWNER TO postgres;

--
-- Name: technician_breaks; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.technician_breaks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    technician_id uuid NOT NULL,
    label text DEFAULT 'Break'::text NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.technician_breaks OWNER TO postgres;

--
-- Name: technician_exception_breaks; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.technician_exception_breaks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    exception_id uuid NOT NULL,
    label text DEFAULT 'Break'::text NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.technician_exception_breaks OWNER TO postgres;

--
-- Name: technician_exceptions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.technician_exceptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    technician_id uuid NOT NULL,
    date date NOT NULL,
    kind text NOT NULL,
    shift_start time without time zone,
    shift_end time without time zone,
    reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT technician_exceptions_kind_check CHECK ((kind = ANY (ARRAY['add_work_day'::text, 'absence'::text, 'override_hours'::text, 'override_breaks'::text])))
);


ALTER TABLE public.technician_exceptions OWNER TO postgres;

--
-- Name: technician_licenses; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.technician_licenses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    technician_id uuid NOT NULL,
    license_type_id uuid NOT NULL,
    license_number text,
    issued_on date,
    expires_on date,
    document_url text,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.technician_licenses OWNER TO postgres;

--
-- Name: technician_notifications; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.technician_notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    technician_id uuid NOT NULL,
    machine_id integer NOT NULL,
    kind text NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT technician_notifications_kind_check CHECK ((kind = ANY (ARRAY['initial'::text, 'escalation'::text])))
);


ALTER TABLE public.technician_notifications OWNER TO postgres;

--
-- Name: technicians; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.technicians (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    initials text NOT NULL,
    color text DEFAULT '#3b82f6'::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    shift_start time without time zone DEFAULT '06:00:00'::time without time zone NOT NULL,
    shift_end time without time zone DEFAULT '14:00:00'::time without time zone NOT NULL,
    works_sun boolean DEFAULT false NOT NULL,
    works_mon boolean DEFAULT true NOT NULL,
    works_tue boolean DEFAULT true NOT NULL,
    works_wed boolean DEFAULT true NOT NULL,
    works_thu boolean DEFAULT true NOT NULL,
    works_fri boolean DEFAULT true NOT NULL,
    works_sat boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    phone text,
    email text,
    hire_date date,
    specialty text,
    employee_id text,
    photo_url text,
    auth_user_id uuid,
    CONSTRAINT technicians_specialty_check CHECK (((specialty IS NULL) OR (specialty = ANY (ARRAY['electrician'::text, 'mechanic'::text]))))
);


ALTER TABLE public.technicians OWNER TO postgres;

--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    machine_id integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    technician_id uuid,
    CONSTRAINT user_roles_check CHECK ((((role = 'machine'::public.app_role) AND (machine_id IS NOT NULL) AND (technician_id IS NULL)) OR ((role = 'technician'::public.app_role) AND (technician_id IS NOT NULL) AND (machine_id IS NULL)) OR ((role = ANY (ARRAY['admin'::public.app_role, 'executive'::public.app_role])) AND (machine_id IS NULL) AND (technician_id IS NULL))))
);


ALTER TABLE public.user_roles OWNER TO postgres;

--
-- Name: admin_notification_prefs admin_notification_prefs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_notification_prefs
    ADD CONSTRAINT admin_notification_prefs_pkey PRIMARY KEY (user_id);


--
-- Name: app_settings app_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_settings
    ADD CONSTRAINT app_settings_pkey PRIMARY KEY (key);


--
-- Name: executive_notes executive_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.executive_notes
    ADD CONSTRAINT executive_notes_pkey PRIMARY KEY (id);


--
-- Name: inspection_tour_items inspection_tour_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inspection_tour_items
    ADD CONSTRAINT inspection_tour_items_pkey PRIMARY KEY (id);


--
-- Name: inspection_tour_items inspection_tour_items_tour_id_machine_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inspection_tour_items
    ADD CONSTRAINT inspection_tour_items_tour_id_machine_id_key UNIQUE (tour_id, machine_id);


--
-- Name: inspection_tours inspection_tours_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inspection_tours
    ADD CONSTRAINT inspection_tours_pkey PRIMARY KEY (id);


--
-- Name: license_types license_types_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.license_types
    ADD CONSTRAINT license_types_name_key UNIQUE (name);


--
-- Name: license_types license_types_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.license_types
    ADD CONSTRAINT license_types_pkey PRIMARY KEY (id);


--
-- Name: machine_technician_preferences machine_technician_preferences_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.machine_technician_preferences
    ADD CONSTRAINT machine_technician_preferences_pkey PRIMARY KEY (machine_id, technician_id);


--
-- Name: machines machines_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.machines
    ADD CONSTRAINT machines_pkey PRIMARY KEY (id);


--
-- Name: maintainx_assignments maintainx_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.maintainx_assignments
    ADD CONSTRAINT maintainx_assignments_pkey PRIMARY KEY (id);


--
-- Name: pm_schedules pm_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pm_schedules
    ADD CONSTRAINT pm_schedules_pkey PRIMARY KEY (id);


--
-- Name: pm_work_orders pm_work_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pm_work_orders
    ADD CONSTRAINT pm_work_orders_pkey PRIMARY KEY (id);


--
-- Name: push_subscriptions push_subscriptions_endpoint_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint);


--
-- Name: push_subscriptions push_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: repair_history repair_history_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.repair_history
    ADD CONSTRAINT repair_history_pkey PRIMARY KEY (id);


--
-- Name: stations stations_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.stations
    ADD CONSTRAINT stations_code_key UNIQUE (code);


--
-- Name: stations stations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.stations
    ADD CONSTRAINT stations_pkey PRIMARY KEY (id);


--
-- Name: technician_breaks technician_breaks_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_breaks
    ADD CONSTRAINT technician_breaks_pkey PRIMARY KEY (id);


--
-- Name: technician_exception_breaks technician_exception_breaks_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_exception_breaks
    ADD CONSTRAINT technician_exception_breaks_pkey PRIMARY KEY (id);


--
-- Name: technician_exceptions technician_exceptions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_exceptions
    ADD CONSTRAINT technician_exceptions_pkey PRIMARY KEY (id);


--
-- Name: technician_exceptions technician_exceptions_technician_id_date_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_exceptions
    ADD CONSTRAINT technician_exceptions_technician_id_date_key UNIQUE (technician_id, date);


--
-- Name: technician_licenses technician_licenses_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_licenses
    ADD CONSTRAINT technician_licenses_pkey PRIMARY KEY (id);


--
-- Name: technician_licenses technician_licenses_technician_id_license_type_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_licenses
    ADD CONSTRAINT technician_licenses_technician_id_license_type_id_key UNIQUE (technician_id, license_type_id);


--
-- Name: technician_notifications technician_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_notifications
    ADD CONSTRAINT technician_notifications_pkey PRIMARY KEY (id);


--
-- Name: technicians technicians_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technicians
    ADD CONSTRAINT technicians_name_key UNIQUE (name);


--
-- Name: technicians technicians_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technicians
    ADD CONSTRAINT technicians_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_user_id_role_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);


--
-- Name: executive_notes_period_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX executive_notes_period_idx ON public.executive_notes USING btree (period_start, period_end);


--
-- Name: idx_inspection_tour_items_tour; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_inspection_tour_items_tour ON public.inspection_tour_items USING btree (tour_id);


--
-- Name: idx_inspection_tours_started_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_inspection_tours_started_at ON public.inspection_tours USING btree (started_at DESC);


--
-- Name: idx_mtp_machine; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_mtp_machine ON public.machine_technician_preferences USING btree (machine_id);


--
-- Name: idx_mtp_technician; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_mtp_technician ON public.machine_technician_preferences USING btree (technician_id);


--
-- Name: idx_mx_assign_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_mx_assign_status ON public.maintainx_assignments USING btree (status);


--
-- Name: idx_mx_assign_tech; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_mx_assign_tech ON public.maintainx_assignments USING btree (technician_id);


--
-- Name: idx_mx_assign_wo; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_mx_assign_wo ON public.maintainx_assignments USING btree (wo_id);


--
-- Name: idx_push_subs_tech; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_push_subs_tech ON public.push_subscriptions USING btree (technician_id);


--
-- Name: idx_push_subs_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_push_subs_user ON public.push_subscriptions USING btree (user_id) WHERE (user_id IS NOT NULL);


--
-- Name: idx_tech_notif_machine_sent; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tech_notif_machine_sent ON public.technician_notifications USING btree (machine_id, sent_at DESC);


--
-- Name: idx_tech_notif_tech_sent; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tech_notif_tech_sent ON public.technician_notifications USING btree (technician_id, sent_at DESC);


--
-- Name: idx_technician_breaks_tech; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_technician_breaks_tech ON public.technician_breaks USING btree (technician_id);


--
-- Name: idx_technician_exception_breaks_exception; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_technician_exception_breaks_exception ON public.technician_exception_breaks USING btree (exception_id);


--
-- Name: idx_technician_exceptions_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_technician_exceptions_date ON public.technician_exceptions USING btree (date);


--
-- Name: idx_technician_exceptions_tech_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_technician_exceptions_tech_date ON public.technician_exceptions USING btree (technician_id, date);


--
-- Name: machines_category_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX machines_category_idx ON public.machines USING btree (category);


--
-- Name: pm_schedules_machine_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX pm_schedules_machine_idx ON public.pm_schedules USING btree (machine_id, status);


--
-- Name: repair_history_cancelled_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX repair_history_cancelled_idx ON public.repair_history USING btree (cancelled) WHERE (cancelled = true);


--
-- Name: repair_history_machine_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX repair_history_machine_id_idx ON public.repair_history USING btree (machine_id, closed_at DESC);


--
-- Name: technicians_auth_user_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX technicians_auth_user_id_key ON public.technicians USING btree (auth_user_id) WHERE (auth_user_id IS NOT NULL);


--
-- Name: technicians_employee_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX technicians_employee_id_key ON public.technicians USING btree (employee_id) WHERE (employee_id IS NOT NULL);


--
-- Name: user_roles_machine_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX user_roles_machine_id_idx ON public.user_roles USING btree (machine_id);


--
-- Name: user_roles_technician_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX user_roles_technician_id_idx ON public.user_roles USING btree (technician_id);


--
-- Name: executive_notes executive_notes_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER executive_notes_updated_at BEFORE UPDATE ON public.executive_notes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: license_types license_types_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER license_types_updated_at BEFORE UPDATE ON public.license_types FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: maintainx_assignments mx_assignments_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER mx_assignments_updated_at BEFORE UPDATE ON public.maintainx_assignments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: pm_schedules pm_schedules_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER pm_schedules_updated_at BEFORE UPDATE ON public.pm_schedules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stations stations_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER stations_updated_at BEFORE UPDATE ON public.stations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: technician_licenses technician_licenses_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER technician_licenses_updated_at BEFORE UPDATE ON public.technician_licenses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: technicians technicians_lock_admin_fields_trg; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER technicians_lock_admin_fields_trg BEFORE UPDATE ON public.technicians FOR EACH ROW EXECUTE FUNCTION public.technicians_lock_admin_fields();


--
-- Name: technicians technicians_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER technicians_updated_at BEFORE UPDATE ON public.technicians FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: inspection_tour_items trg_inspection_tour_items_updated; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_inspection_tour_items_updated BEFORE UPDATE ON public.inspection_tour_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: inspection_tours trg_inspection_tours_updated; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_inspection_tours_updated BEFORE UPDATE ON public.inspection_tours FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: admin_notification_prefs update_admin_notification_prefs_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_admin_notification_prefs_updated_at BEFORE UPDATE ON public.admin_notification_prefs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: push_subscriptions update_push_subscriptions_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_push_subscriptions_updated_at BEFORE UPDATE ON public.push_subscriptions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: technician_exceptions update_technician_exceptions_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER update_technician_exceptions_updated_at BEFORE UPDATE ON public.technician_exceptions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: admin_notification_prefs admin_notification_prefs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_notification_prefs
    ADD CONSTRAINT admin_notification_prefs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: executive_notes executive_notes_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.executive_notes
    ADD CONSTRAINT executive_notes_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: inspection_tour_items inspection_tour_items_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inspection_tour_items
    ADD CONSTRAINT inspection_tour_items_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id) ON DELETE CASCADE;


--
-- Name: inspection_tour_items inspection_tour_items_tour_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inspection_tour_items
    ADD CONSTRAINT inspection_tour_items_tour_id_fkey FOREIGN KEY (tour_id) REFERENCES public.inspection_tours(id) ON DELETE CASCADE;


--
-- Name: inspection_tours inspection_tours_started_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.inspection_tours
    ADD CONSTRAINT inspection_tours_started_by_fkey FOREIGN KEY (started_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: machine_technician_preferences machine_technician_preferences_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.machine_technician_preferences
    ADD CONSTRAINT machine_technician_preferences_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id) ON DELETE CASCADE;


--
-- Name: machine_technician_preferences machine_technician_preferences_technician_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.machine_technician_preferences
    ADD CONSTRAINT machine_technician_preferences_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.technicians(id) ON DELETE CASCADE;


--
-- Name: machines machines_auth_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.machines
    ADD CONSTRAINT machines_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: machines machines_station_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.machines
    ADD CONSTRAINT machines_station_id_fkey FOREIGN KEY (station_id) REFERENCES public.stations(id) ON DELETE SET NULL;


--
-- Name: maintainx_assignments maintainx_assignments_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.maintainx_assignments
    ADD CONSTRAINT maintainx_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: maintainx_assignments maintainx_assignments_technician_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.maintainx_assignments
    ADD CONSTRAINT maintainx_assignments_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.technicians(id) ON DELETE CASCADE;


--
-- Name: pm_schedules pm_schedules_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pm_schedules
    ADD CONSTRAINT pm_schedules_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id) ON DELETE CASCADE;


--
-- Name: pm_work_orders pm_work_orders_pm_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pm_work_orders
    ADD CONSTRAINT pm_work_orders_pm_id_fkey FOREIGN KEY (pm_id) REFERENCES public.pm_schedules(id) ON DELETE CASCADE;


--
-- Name: push_subscriptions push_subscriptions_technician_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.technicians(id) ON DELETE CASCADE;


--
-- Name: push_subscriptions push_subscriptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: repair_history repair_history_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.repair_history
    ADD CONSTRAINT repair_history_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id) ON DELETE CASCADE;


--
-- Name: technician_breaks technician_breaks_technician_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_breaks
    ADD CONSTRAINT technician_breaks_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.technicians(id) ON DELETE CASCADE;


--
-- Name: technician_exception_breaks technician_exception_breaks_exception_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_exception_breaks
    ADD CONSTRAINT technician_exception_breaks_exception_id_fkey FOREIGN KEY (exception_id) REFERENCES public.technician_exceptions(id) ON DELETE CASCADE;


--
-- Name: technician_exceptions technician_exceptions_technician_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_exceptions
    ADD CONSTRAINT technician_exceptions_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.technicians(id) ON DELETE CASCADE;


--
-- Name: technician_licenses technician_licenses_license_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_licenses
    ADD CONSTRAINT technician_licenses_license_type_id_fkey FOREIGN KEY (license_type_id) REFERENCES public.license_types(id) ON DELETE CASCADE;


--
-- Name: technician_licenses technician_licenses_technician_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_licenses
    ADD CONSTRAINT technician_licenses_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.technicians(id) ON DELETE CASCADE;


--
-- Name: technician_notifications technician_notifications_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_notifications
    ADD CONSTRAINT technician_notifications_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id) ON DELETE CASCADE;


--
-- Name: technician_notifications technician_notifications_technician_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technician_notifications
    ADD CONSTRAINT technician_notifications_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.technicians(id) ON DELETE CASCADE;


--
-- Name: technicians technicians_auth_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.technicians
    ADD CONSTRAINT technicians_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: user_roles user_roles_machine_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_machine_id_fkey FOREIGN KEY (machine_id) REFERENCES public.machines(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_technician_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES public.technicians(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: inspection_tour_items Admin full access on inspection_tour_items; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admin full access on inspection_tour_items" ON public.inspection_tour_items TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: inspection_tours Admin full access on inspection_tours; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admin full access on inspection_tours" ON public.inspection_tours TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: admin_notification_prefs Admin manages own notif prefs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admin manages own notif prefs" ON public.admin_notification_prefs TO authenticated USING (((user_id = auth.uid()) AND public.has_role(auth.uid(), 'admin'::public.app_role))) WITH CHECK (((user_id = auth.uid()) AND public.has_role(auth.uid(), 'admin'::public.app_role)));


--
-- Name: machines Admins delete machines; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins delete machines" ON public.machines FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: machines Admins insert machines; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins insert machines" ON public.machines FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: technician_notifications Admins insert notifications; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins insert notifications" ON public.technician_notifications FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: repair_history Admins insert repair history; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins insert repair history" ON public.repair_history FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: technician_licenses Admins manage all licenses; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage all licenses" ON public.technician_licenses TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: app_settings Admins manage app_settings; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage app_settings" ON public.app_settings TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: technician_breaks Admins manage breaks; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage breaks" ON public.technician_breaks TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: technician_exception_breaks Admins manage exception breaks; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage exception breaks" ON public.technician_exception_breaks TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: technician_exceptions Admins manage exceptions; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage exceptions" ON public.technician_exceptions TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: license_types Admins manage license types; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage license types" ON public.license_types TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: machine_technician_preferences Admins manage machine preferences; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage machine preferences" ON public.machine_technician_preferences TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: maintainx_assignments Admins manage maintainx assignments; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage maintainx assignments" ON public.maintainx_assignments TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: pm_schedules Admins manage pm; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage pm" ON public.pm_schedules TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: pm_work_orders Admins manage pm wo; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage pm wo" ON public.pm_work_orders TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: technicians Admins manage technicians; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins manage technicians" ON public.technicians TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: technician_notifications Admins read all notifications; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins read all notifications" ON public.technician_notifications FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: machines Admins update all machines; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins update all machines" ON public.machines FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: repair_history Admins update repair history; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins update repair history" ON public.repair_history FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: machines Admins view all machines; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins view all machines" ON public.machines FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: repair_history Admins view repair history; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins view repair history" ON public.repair_history FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: stations Admins view stations; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins view stations" ON public.stations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: machines Anon can view machines for kiosk; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Anon can view machines for kiosk" ON public.machines FOR SELECT TO anon USING (true);


--
-- Name: technician_breaks Authenticated read breaks; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read breaks" ON public.technician_breaks FOR SELECT TO authenticated USING (true);


--
-- Name: technician_exception_breaks Authenticated read exception breaks; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read exception breaks" ON public.technician_exception_breaks FOR SELECT TO authenticated USING (true);


--
-- Name: technician_exceptions Authenticated read exceptions; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read exceptions" ON public.technician_exceptions FOR SELECT TO authenticated USING (true);


--
-- Name: license_types Authenticated read license types; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read license types" ON public.license_types FOR SELECT TO authenticated USING (true);


--
-- Name: machines Authenticated read machines; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read machines" ON public.machines FOR SELECT TO authenticated USING (true);


--
-- Name: pm_schedules Authenticated read pm; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read pm" ON public.pm_schedules FOR SELECT TO authenticated USING (true);


--
-- Name: pm_work_orders Authenticated read pm wo; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read pm wo" ON public.pm_work_orders FOR SELECT TO authenticated USING (true);


--
-- Name: repair_history Authenticated read repair history; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read repair history" ON public.repair_history FOR SELECT TO authenticated USING (true);


--
-- Name: technicians Authenticated read technicians; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated read technicians" ON public.technicians FOR SELECT TO authenticated USING (true);


--
-- Name: repair_history Machine inserts own repair history; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Machine inserts own repair history" ON public.repair_history FOR INSERT TO authenticated WITH CHECK ((machine_id = public.current_machine_id()));


--
-- Name: repair_history Machine updates own repair history; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Machine updates own repair history" ON public.repair_history FOR UPDATE TO authenticated USING ((machine_id = public.current_machine_id())) WITH CHECK ((machine_id = public.current_machine_id()));


--
-- Name: machines Machine updates own row; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Machine updates own row" ON public.machines FOR UPDATE TO authenticated USING ((id = public.current_machine_id())) WITH CHECK ((id = public.current_machine_id()));


--
-- Name: repair_history Machine views own repair history; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Machine views own repair history" ON public.repair_history FOR SELECT TO authenticated USING ((machine_id = public.current_machine_id()));


--
-- Name: machines Machine views own row; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Machine views own row" ON public.machines FOR SELECT TO authenticated USING ((id = public.current_machine_id()));


--
-- Name: maintainx_assignments Tech reads own maintainx assignments; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Tech reads own maintainx assignments" ON public.maintainx_assignments FOR SELECT TO authenticated USING ((technician_id = public.current_technician_id()));


--
-- Name: maintainx_assignments Tech updates own maintainx assignments; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Tech updates own maintainx assignments" ON public.maintainx_assignments FOR UPDATE TO authenticated USING ((technician_id = public.current_technician_id())) WITH CHECK ((technician_id = public.current_technician_id()));


--
-- Name: technician_licenses Technician inserts own licenses; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Technician inserts own licenses" ON public.technician_licenses FOR INSERT TO authenticated WITH CHECK ((technician_id = public.current_technician_id()));


--
-- Name: technician_licenses Technician reads own licenses; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Technician reads own licenses" ON public.technician_licenses FOR SELECT TO authenticated USING ((technician_id = public.current_technician_id()));


--
-- Name: technicians Technician reads own row; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Technician reads own row" ON public.technicians FOR SELECT TO authenticated USING ((id = public.current_technician_id()));


--
-- Name: technician_licenses Technician updates own licenses; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Technician updates own licenses" ON public.technician_licenses FOR UPDATE TO authenticated USING ((technician_id = public.current_technician_id())) WITH CHECK ((technician_id = public.current_technician_id()));


--
-- Name: technicians Technician updates own row; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Technician updates own row" ON public.technicians FOR UPDATE TO authenticated USING ((id = public.current_technician_id())) WITH CHECK ((id = public.current_technician_id()));


--
-- Name: machines Technicians read assigned machines; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Technicians read assigned machines" ON public.machines FOR SELECT TO authenticated USING ((public.current_technician_id() = ANY (assigned_technician_ids)));


--
-- Name: technician_notifications Technicians read own notifications; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Technicians read own notifications" ON public.technician_notifications FOR SELECT TO authenticated USING ((technician_id = public.current_technician_id()));


--
-- Name: machines Technicians update assigned machines; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Technicians update assigned machines" ON public.machines FOR UPDATE TO authenticated USING ((public.current_technician_id() = ANY (assigned_technician_ids))) WITH CHECK ((public.current_technician_id() = ANY (assigned_technician_ids)));


--
-- Name: user_roles Users can read own roles; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Users can read own roles" ON public.user_roles FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));


--
-- Name: push_subscriptions Users manage own push subs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Users manage own push subs" ON public.push_subscriptions TO authenticated USING ((((technician_id IS NOT NULL) AND (technician_id = public.current_technician_id())) OR ((user_id IS NOT NULL) AND (user_id = auth.uid())) OR public.has_role(auth.uid(), 'admin'::public.app_role))) WITH CHECK ((((technician_id IS NOT NULL) AND (technician_id = public.current_technician_id())) OR ((user_id IS NOT NULL) AND (user_id = auth.uid())) OR public.has_role(auth.uid(), 'admin'::public.app_role)));


--
-- Name: admin_notification_prefs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.admin_notification_prefs ENABLE ROW LEVEL SECURITY;

--
-- Name: executive_notes admins read all notes; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "admins read all notes" ON public.executive_notes FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));


--
-- Name: app_settings; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: executive_notes authors manage own notes; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "authors manage own notes" ON public.executive_notes TO authenticated USING ((author_id = auth.uid())) WITH CHECK ((author_id = auth.uid()));


--
-- Name: executive_notes; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.executive_notes ENABLE ROW LEVEL SECURITY;

--
-- Name: inspection_tour_items; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.inspection_tour_items ENABLE ROW LEVEL SECURITY;

--
-- Name: inspection_tours; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.inspection_tours ENABLE ROW LEVEL SECURITY;

--
-- Name: license_types; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.license_types ENABLE ROW LEVEL SECURITY;

--
-- Name: machine_technician_preferences; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.machine_technician_preferences ENABLE ROW LEVEL SECURITY;

--
-- Name: machines; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.machines ENABLE ROW LEVEL SECURITY;

--
-- Name: maintainx_assignments; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.maintainx_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: pm_schedules; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.pm_schedules ENABLE ROW LEVEL SECURITY;

--
-- Name: pm_work_orders; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.pm_work_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: push_subscriptions; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: repair_history; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.repair_history ENABLE ROW LEVEL SECURITY;

--
-- Name: stations; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.stations ENABLE ROW LEVEL SECURITY;

--
-- Name: technician_breaks; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.technician_breaks ENABLE ROW LEVEL SECURITY;

--
-- Name: technician_exception_breaks; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.technician_exception_breaks ENABLE ROW LEVEL SECURITY;

--
-- Name: technician_exceptions; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.technician_exceptions ENABLE ROW LEVEL SECURITY;

--
-- Name: technician_licenses; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.technician_licenses ENABLE ROW LEVEL SECURITY;

--
-- Name: technician_notifications; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.technician_notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: technicians; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.technicians ENABLE ROW LEVEL SECURITY;

--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

--
-- Name: supabase_realtime machines; Type: PUBLICATION TABLE; Schema: public; Owner: postgres
--

ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.machines;


--
-- Name: supabase_realtime maintainx_assignments; Type: PUBLICATION TABLE; Schema: public; Owner: postgres
--

ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.maintainx_assignments;


--
-- Name: supabase_realtime push_subscriptions; Type: PUBLICATION TABLE; Schema: public; Owner: postgres
--

ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.push_subscriptions;


--
-- Name: supabase_realtime repair_history; Type: PUBLICATION TABLE; Schema: public; Owner: postgres
--

ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.repair_history;


--
-- Name: supabase_realtime technician_breaks; Type: PUBLICATION TABLE; Schema: public; Owner: postgres
--

ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.technician_breaks;


--
-- Name: supabase_realtime technician_exception_breaks; Type: PUBLICATION TABLE; Schema: public; Owner: postgres
--

ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.technician_exception_breaks;


--
-- Name: supabase_realtime technician_exceptions; Type: PUBLICATION TABLE; Schema: public; Owner: postgres
--

ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.technician_exceptions;


--
-- Name: supabase_realtime technicians; Type: PUBLICATION TABLE; Schema: public; Owner: postgres
--

ALTER PUBLICATION supabase_realtime ADD TABLE ONLY public.technicians;


--
-- Name: FUNCTION current_machine_id(); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.current_machine_id() FROM PUBLIC;
GRANT ALL ON FUNCTION public.current_machine_id() TO authenticated;
GRANT ALL ON FUNCTION public.current_machine_id() TO service_role;


--
-- Name: FUNCTION current_technician_id(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.current_technician_id() TO anon;
GRANT ALL ON FUNCTION public.current_technician_id() TO authenticated;
GRANT ALL ON FUNCTION public.current_technician_id() TO service_role;


--
-- Name: FUNCTION has_role(_user_id uuid, _role public.app_role); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.has_role(_user_id uuid, _role public.app_role) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_role(_user_id uuid, _role public.app_role) TO authenticated;
GRANT ALL ON FUNCTION public.has_role(_user_id uuid, _role public.app_role) TO service_role;


--
-- Name: FUNCTION technicians_lock_admin_fields(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.technicians_lock_admin_fields() TO anon;
GRANT ALL ON FUNCTION public.technicians_lock_admin_fields() TO authenticated;
GRANT ALL ON FUNCTION public.technicians_lock_admin_fields() TO service_role;


--
-- Name: FUNCTION update_updated_at_column(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.update_updated_at_column() TO anon;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO authenticated;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO service_role;


--
-- Name: TABLE admin_notification_prefs; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.admin_notification_prefs TO anon;
GRANT ALL ON TABLE public.admin_notification_prefs TO authenticated;
GRANT ALL ON TABLE public.admin_notification_prefs TO service_role;
GRANT SELECT,INSERT ON TABLE public.admin_notification_prefs TO sandbox_exec;


--
-- Name: TABLE app_settings; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.app_settings TO service_role;
GRANT SELECT,INSERT ON TABLE public.app_settings TO sandbox_exec;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.app_settings TO authenticated;


--
-- Name: TABLE executive_notes; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.executive_notes TO anon;
GRANT ALL ON TABLE public.executive_notes TO authenticated;
GRANT ALL ON TABLE public.executive_notes TO service_role;
GRANT SELECT,INSERT ON TABLE public.executive_notes TO sandbox_exec;


--
-- Name: TABLE inspection_tour_items; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.inspection_tour_items TO anon;
GRANT ALL ON TABLE public.inspection_tour_items TO authenticated;
GRANT ALL ON TABLE public.inspection_tour_items TO service_role;
GRANT SELECT,INSERT ON TABLE public.inspection_tour_items TO sandbox_exec;


--
-- Name: TABLE inspection_tours; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.inspection_tours TO anon;
GRANT ALL ON TABLE public.inspection_tours TO authenticated;
GRANT ALL ON TABLE public.inspection_tours TO service_role;
GRANT SELECT,INSERT ON TABLE public.inspection_tours TO sandbox_exec;


--
-- Name: TABLE license_types; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.license_types TO anon;
GRANT ALL ON TABLE public.license_types TO authenticated;
GRANT ALL ON TABLE public.license_types TO service_role;
GRANT SELECT,INSERT ON TABLE public.license_types TO sandbox_exec;


--
-- Name: TABLE machine_technician_preferences; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.machine_technician_preferences TO anon;
GRANT ALL ON TABLE public.machine_technician_preferences TO authenticated;
GRANT ALL ON TABLE public.machine_technician_preferences TO service_role;
GRANT SELECT,INSERT ON TABLE public.machine_technician_preferences TO sandbox_exec;


--
-- Name: TABLE machines; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.machines TO anon;
GRANT ALL ON TABLE public.machines TO authenticated;
GRANT ALL ON TABLE public.machines TO service_role;
GRANT SELECT,INSERT ON TABLE public.machines TO sandbox_exec;


--
-- Name: SEQUENCE machines_id_seq; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON SEQUENCE public.machines_id_seq TO anon;
GRANT ALL ON SEQUENCE public.machines_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.machines_id_seq TO service_role;
GRANT SELECT,USAGE ON SEQUENCE public.machines_id_seq TO sandbox_exec;


--
-- Name: TABLE maintainx_assignments; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.maintainx_assignments TO anon;
GRANT ALL ON TABLE public.maintainx_assignments TO authenticated;
GRANT ALL ON TABLE public.maintainx_assignments TO service_role;
GRANT SELECT,INSERT ON TABLE public.maintainx_assignments TO sandbox_exec;


--
-- Name: TABLE pm_schedules; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.pm_schedules TO anon;
GRANT ALL ON TABLE public.pm_schedules TO authenticated;
GRANT ALL ON TABLE public.pm_schedules TO service_role;
GRANT SELECT,INSERT ON TABLE public.pm_schedules TO sandbox_exec;


--
-- Name: TABLE pm_work_orders; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.pm_work_orders TO anon;
GRANT ALL ON TABLE public.pm_work_orders TO authenticated;
GRANT ALL ON TABLE public.pm_work_orders TO service_role;
GRANT SELECT,INSERT ON TABLE public.pm_work_orders TO sandbox_exec;


--
-- Name: TABLE push_subscriptions; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.push_subscriptions TO anon;
GRANT ALL ON TABLE public.push_subscriptions TO authenticated;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;
GRANT SELECT,INSERT ON TABLE public.push_subscriptions TO sandbox_exec;


--
-- Name: TABLE repair_history; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.repair_history TO anon;
GRANT ALL ON TABLE public.repair_history TO authenticated;
GRANT ALL ON TABLE public.repair_history TO service_role;
GRANT SELECT,INSERT ON TABLE public.repair_history TO sandbox_exec;


--
-- Name: TABLE stations; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.stations TO anon;
GRANT ALL ON TABLE public.stations TO authenticated;
GRANT ALL ON TABLE public.stations TO service_role;
GRANT SELECT,INSERT ON TABLE public.stations TO sandbox_exec;


--
-- Name: TABLE technician_breaks; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.technician_breaks TO anon;
GRANT ALL ON TABLE public.technician_breaks TO authenticated;
GRANT ALL ON TABLE public.technician_breaks TO service_role;
GRANT SELECT,INSERT ON TABLE public.technician_breaks TO sandbox_exec;


--
-- Name: TABLE technician_exception_breaks; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.technician_exception_breaks TO anon;
GRANT ALL ON TABLE public.technician_exception_breaks TO authenticated;
GRANT ALL ON TABLE public.technician_exception_breaks TO service_role;
GRANT SELECT,INSERT ON TABLE public.technician_exception_breaks TO sandbox_exec;


--
-- Name: TABLE technician_exceptions; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.technician_exceptions TO anon;
GRANT ALL ON TABLE public.technician_exceptions TO authenticated;
GRANT ALL ON TABLE public.technician_exceptions TO service_role;
GRANT SELECT,INSERT ON TABLE public.technician_exceptions TO sandbox_exec;


--
-- Name: TABLE technician_licenses; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.technician_licenses TO anon;
GRANT ALL ON TABLE public.technician_licenses TO authenticated;
GRANT ALL ON TABLE public.technician_licenses TO service_role;
GRANT SELECT,INSERT ON TABLE public.technician_licenses TO sandbox_exec;


--
-- Name: TABLE technician_notifications; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.technician_notifications TO anon;
GRANT ALL ON TABLE public.technician_notifications TO authenticated;
GRANT ALL ON TABLE public.technician_notifications TO service_role;
GRANT SELECT,INSERT ON TABLE public.technician_notifications TO sandbox_exec;


--
-- Name: TABLE technicians; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.technicians TO anon;
GRANT ALL ON TABLE public.technicians TO authenticated;
GRANT ALL ON TABLE public.technicians TO service_role;
GRANT SELECT,INSERT ON TABLE public.technicians TO sandbox_exec;


--
-- Name: TABLE user_roles; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.user_roles TO anon;
GRANT ALL ON TABLE public.user_roles TO authenticated;
GRANT ALL ON TABLE public.user_roles TO service_role;
GRANT SELECT,INSERT ON TABLE public.user_roles TO sandbox_exec;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,USAGE ON SEQUENCES TO sandbox_exec;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,INSERT ON TABLES TO sandbox_exec;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- PostgreSQL database dump complete
--

\unrestrict QBF48PacekhvA2Vko7d6jotVPiYYEx6wncTGXsElzuPM5iDdmtuJFFZaJV1B317

