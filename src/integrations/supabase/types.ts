export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_notification_prefs: {
        Row: {
          created_at: string
          notify_machine_down: boolean
          organization_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          notify_machine_down?: boolean
          organization_id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          notify_machine_down?: boolean
          organization_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_notification_prefs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_notification_prefs_user_id_org_fkey"
            columns: ["organization_id", "user_id"]
            isOneToOne: false
            referencedRelation: "organization_members"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          organization_id: string
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          key: string
          organization_id?: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          key?: string
          organization_id?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_requests: {
        Row: {
          company: string
          country: string | null
          created_at: string
          email: string
          id: string
          language: string
          lost_reason: string | null
          machines: number | null
          message: string | null
          name: string
          next_follow_up: string | null
          notes: string | null
          organization_id: string | null
          role: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company: string
          country?: string | null
          created_at?: string
          email: string
          id?: string
          language?: string
          lost_reason?: string | null
          machines?: number | null
          message?: string | null
          name: string
          next_follow_up?: string | null
          notes?: string | null
          organization_id?: string | null
          role?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company?: string
          country?: string | null
          created_at?: string
          email?: string
          id?: string
          language?: string
          lost_reason?: string | null
          machines?: number | null
          message?: string | null
          name?: string
          next_follow_up?: string | null
          notes?: string | null
          organization_id?: string | null
          role?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      executive_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          organization_id: string
          period_end: string
          period_start: string
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          organization_id?: string
          period_end: string
          period_start: string
          scope?: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          organization_id?: string
          period_end?: string
          period_start?: string
          scope?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "executive_notes_author_id_org_fkey"
            columns: ["organization_id", "author_id"]
            isOneToOne: false
            referencedRelation: "organization_members"
            referencedColumns: ["organization_id", "user_id"]
          },
          {
            foreignKeyName: "executive_notes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hq_accounts: {
        Row: {
          account_status: string
          billing_cycle: string
          notes: string | null
          organization_id: string
          pilot_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          billing_cycle?: string
          notes?: string | null
          organization_id: string
          pilot_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          account_status?: string
          billing_cycle?: string
          notes?: string | null
          organization_id?: string
          pilot_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hq_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hq_audit_log: {
        Row: {
          action: string
          actor_email: string
          at: string
          details: Json | null
          id: number
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email: string
          at?: string
          details?: Json | null
          id?: never
          target?: string | null
        }
        Update: {
          action?: string
          actor_email?: string
          at?: string
          details?: Json | null
          id?: never
          target?: string | null
        }
        Relationships: []
      }
      hq_push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      license_types: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          organization_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          organization_id?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "license_types_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      machine_technician_preferences: {
        Row: {
          created_at: string
          machine_id: number
          organization_id: string
          technician_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          machine_id: number
          organization_id?: string
          technician_id: string
        }
        Update: {
          created_at?: string
          machine_id?: number
          organization_id?: string
          technician_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "machine_technician_preferences_machine_id_org_fkey"
            columns: ["organization_id", "machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "machine_technician_preferences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "machine_technician_preferences_technician_id_org_fkey"
            columns: ["organization_id", "technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      machines: {
        Row: {
          acknowledged_at: string | null
          areas: string[] | null
          assigned_at: string | null
          assigned_technician_ids: string[]
          auth_user_id: string | null
          breakdown_started_at: string | null
          category: string
          escalated_at: string | null
          id: number
          machine_type: string | null
          name: string
          organization_id: string
          pin: string | null
          reported_area: string | null
          reported_symptom: string | null
          station_id: string | null
          status: string
          technician_names: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          areas?: string[] | null
          assigned_at?: string | null
          assigned_technician_ids?: string[]
          auth_user_id?: string | null
          breakdown_started_at?: string | null
          category?: string
          escalated_at?: string | null
          id?: number
          machine_type?: string | null
          name: string
          organization_id?: string
          pin?: string | null
          reported_area?: string | null
          reported_symptom?: string | null
          station_id?: string | null
          status?: string
          technician_names?: string[]
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          areas?: string[] | null
          assigned_at?: string | null
          assigned_technician_ids?: string[]
          auth_user_id?: string | null
          breakdown_started_at?: string | null
          category?: string
          escalated_at?: string | null
          id?: number
          machine_type?: string | null
          name?: string
          organization_id?: string
          pin?: string | null
          reported_area?: string | null
          reported_symptom?: string | null
          station_id?: string | null
          status?: string
          technician_names?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "machines_auth_user_id_org_fkey"
            columns: ["organization_id", "auth_user_id"]
            isOneToOne: false
            referencedRelation: "organization_members"
            referencedColumns: ["organization_id", "user_id"]
          },
          {
            foreignKeyName: "machines_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "machines_station_id_org_fkey"
            columns: ["organization_id", "station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          organization_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          language: string
          name: string
          slug: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          language?: string
          name: string
          slug: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string
          name?: string
          slug?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      pm_schedules: {
        Row: {
          closed_at: string | null
          closure_notes: string | null
          created_at: string
          created_by: string | null
          id: string
          machine_id: number
          notes: string | null
          organization_id: string
          planned_start: string
          repeat_every_days: number | null
          started_at: string | null
          status: string
          technician_names: string[]
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closure_notes?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          machine_id: number
          notes?: string | null
          organization_id?: string
          planned_start: string
          repeat_every_days?: number | null
          started_at?: string | null
          status?: string
          technician_names?: string[]
          title?: string | null
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closure_notes?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          machine_id?: number
          notes?: string | null
          organization_id?: string
          planned_start?: string
          repeat_every_days?: number | null
          started_at?: string | null
          status?: string
          technician_names?: string[]
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pm_schedules_machine_id_org_fkey"
            columns: ["organization_id", "machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "pm_schedules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          organization_id: string
          p256dh: string
          technician_id: string | null
          updated_at: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          organization_id?: string
          p256dh: string
          technician_id?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          organization_id?: string
          p256dh?: string
          technician_id?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_technician_id_org_fkey"
            columns: ["organization_id", "technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_org_fkey"
            columns: ["organization_id", "user_id"]
            isOneToOne: false
            referencedRelation: "organization_members"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      repair_history: {
        Row: {
          acknowledged_at: string
          breakdown_at: string
          cancelled: boolean
          cancelled_by: string | null
          closed_at: string
          closure_notes: string | null
          created_at: string
          id: string
          machine_area: string | null
          machine_id: number
          organization_id: string
          problem_type: string | null
          repair_description: string
          reported_area: string | null
          reported_symptom: string | null
          technician_names: string[]
          total_downtime_minutes: number
        }
        ComputedFields: never
        Insert: {
          acknowledged_at: string
          breakdown_at: string
          cancelled?: boolean
          cancelled_by?: string | null
          closed_at?: string
          closure_notes?: string | null
          created_at?: string
          id?: string
          machine_area?: string | null
          machine_id: number
          organization_id?: string
          problem_type?: string | null
          repair_description: string
          reported_area?: string | null
          reported_symptom?: string | null
          technician_names?: string[]
          total_downtime_minutes: number
        }
        Update: {
          acknowledged_at?: string
          breakdown_at?: string
          cancelled?: boolean
          cancelled_by?: string | null
          closed_at?: string
          closure_notes?: string | null
          created_at?: string
          id?: string
          machine_area?: string | null
          machine_id?: number
          organization_id?: string
          problem_type?: string | null
          repair_description?: string
          reported_area?: string | null
          reported_symptom?: string | null
          technician_names?: string[]
          total_downtime_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "repair_history_machine_id_org_fkey"
            columns: ["organization_id", "machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "repair_history_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      stations: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          organization_id: string
          pin: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          organization_id?: string
          pin: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          pin?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      technician_breaks: {
        Row: {
          created_at: string
          end_time: string
          id: string
          label: string
          organization_id: string
          start_time: string
          technician_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          label?: string
          organization_id?: string
          start_time: string
          technician_id: string
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          label?: string
          organization_id?: string
          start_time?: string
          technician_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "technician_breaks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "technician_breaks_technician_id_org_fkey"
            columns: ["organization_id", "technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      technician_exception_breaks: {
        Row: {
          created_at: string
          end_time: string
          exception_id: string
          id: string
          label: string
          organization_id: string
          start_time: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          exception_id: string
          id?: string
          label?: string
          organization_id?: string
          start_time: string
        }
        Update: {
          created_at?: string
          end_time?: string
          exception_id?: string
          id?: string
          label?: string
          organization_id?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "technician_exception_breaks_exception_id_org_fkey"
            columns: ["organization_id", "exception_id"]
            isOneToOne: false
            referencedRelation: "technician_exceptions"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "technician_exception_breaks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      technician_exceptions: {
        Row: {
          created_at: string
          date: string
          id: string
          kind: string
          organization_id: string
          reason: string | null
          shift_end: string | null
          shift_start: string | null
          technician_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          kind: string
          organization_id?: string
          reason?: string | null
          shift_end?: string | null
          shift_start?: string | null
          technician_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          kind?: string
          organization_id?: string
          reason?: string | null
          shift_end?: string | null
          shift_start?: string | null
          technician_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "technician_exceptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "technician_exceptions_technician_id_org_fkey"
            columns: ["organization_id", "technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      technician_licenses: {
        Row: {
          created_at: string
          document_url: string | null
          expires_on: string | null
          id: string
          issued_on: string | null
          license_number: string | null
          license_type_id: string
          notes: string | null
          organization_id: string
          technician_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_url?: string | null
          expires_on?: string | null
          id?: string
          issued_on?: string | null
          license_number?: string | null
          license_type_id: string
          notes?: string | null
          organization_id?: string
          technician_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_url?: string | null
          expires_on?: string | null
          id?: string
          issued_on?: string | null
          license_number?: string | null
          license_type_id?: string
          notes?: string | null
          organization_id?: string
          technician_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "technician_licenses_license_type_id_org_fkey"
            columns: ["organization_id", "license_type_id"]
            isOneToOne: false
            referencedRelation: "license_types"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "technician_licenses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "technician_licenses_technician_id_org_fkey"
            columns: ["organization_id", "technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      technician_notifications: {
        Row: {
          id: string
          kind: string
          machine_id: number
          organization_id: string
          sent_at: string
          technician_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          machine_id: number
          organization_id?: string
          sent_at?: string
          technician_id: string
        }
        Update: {
          id?: string
          kind?: string
          machine_id?: number
          organization_id?: string
          sent_at?: string
          technician_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "technician_notifications_machine_id_org_fkey"
            columns: ["organization_id", "machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "technician_notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "technician_notifications_technician_id_org_fkey"
            columns: ["organization_id", "technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      technicians: {
        Row: {
          active: boolean
          auth_user_id: string | null
          color: string
          created_at: string
          email: string | null
          employee_id: string | null
          hire_date: string | null
          id: string
          initials: string
          name: string
          organization_id: string
          phone: string | null
          photo_url: string | null
          shift_end: string
          shift_start: string
          specialty: string | null
          updated_at: string
          works_fri: boolean
          works_mon: boolean
          works_sat: boolean
          works_sun: boolean
          works_thu: boolean
          works_tue: boolean
          works_wed: boolean
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auth_user_id?: string | null
          color?: string
          created_at?: string
          email?: string | null
          employee_id?: string | null
          hire_date?: string | null
          id?: string
          initials: string
          name: string
          organization_id?: string
          phone?: string | null
          photo_url?: string | null
          shift_end?: string
          shift_start?: string
          specialty?: string | null
          updated_at?: string
          works_fri?: boolean
          works_mon?: boolean
          works_sat?: boolean
          works_sun?: boolean
          works_thu?: boolean
          works_tue?: boolean
          works_wed?: boolean
        }
        Update: {
          active?: boolean
          auth_user_id?: string | null
          color?: string
          created_at?: string
          email?: string | null
          employee_id?: string | null
          hire_date?: string | null
          id?: string
          initials?: string
          name?: string
          organization_id?: string
          phone?: string | null
          photo_url?: string | null
          shift_end?: string
          shift_start?: string
          specialty?: string | null
          updated_at?: string
          works_fri?: boolean
          works_mon?: boolean
          works_sat?: boolean
          works_sun?: boolean
          works_thu?: boolean
          works_tue?: boolean
          works_wed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "technicians_auth_user_id_org_fkey"
            columns: ["organization_id", "auth_user_id"]
            isOneToOne: false
            referencedRelation: "organization_members"
            referencedColumns: ["organization_id", "user_id"]
          },
          {
            foreignKeyName: "technicians_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          machine_id: number | null
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          technician_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          machine_id?: number | null
          organization_id?: string
          role: Database["public"]["Enums"]["app_role"]
          technician_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          machine_id?: number | null
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          technician_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_machine_id_org_fkey"
            columns: ["organization_id", "machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "user_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_technician_id_org_fkey"
            columns: ["organization_id", "technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "user_roles_user_id_org_fkey"
            columns: ["organization_id", "user_id"]
            isOneToOne: false
            referencedRelation: "organization_members"
            referencedColumns: ["organization_id", "user_id"]
          },
        ]
      }
      work_orders: {
        Row: {
          assigned_technician_id: string | null
          checklist: NonNullable<Json>
          completed_at: string | null
          completion_notes: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          id: string
          machine_id: number | null
          number: number
          organization_id: string
          pm_schedule_id: string | null
          priority: string
          repair_history_id: string | null
          started_at: string | null
          status: string
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_technician_id?: string | null
          checklist?: NonNullable<Json>
          completed_at?: string | null
          completion_notes?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          machine_id?: number | null
          number?: number
          organization_id?: string
          pm_schedule_id?: string | null
          priority?: string
          repair_history_id?: string | null
          started_at?: string | null
          status?: string
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          assigned_technician_id?: string | null
          checklist?: NonNullable<Json>
          completed_at?: string | null
          completion_notes?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          machine_id?: number | null
          number?: number
          organization_id?: string
          pm_schedule_id?: string | null
          priority?: string
          repair_history_id?: string | null
          started_at?: string | null
          status?: string
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_organization_id_assigned_technician_id_fkey"
            columns: ["organization_id", "assigned_technician_id"]
            isOneToOne: false
            referencedRelation: "technicians"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "work_orders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_organization_id_machine_id_fkey"
            columns: ["organization_id", "machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "work_orders_organization_id_pm_schedule_id_fkey"
            columns: ["organization_id", "pm_schedule_id"]
            isOneToOne: false
            referencedRelation: "pm_schedules"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "work_orders_organization_id_repair_history_id_fkey"
            columns: ["organization_id", "repair_history_id"]
            isOneToOne: false
            referencedRelation: "repair_history"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      current_machine_id: { Args: Record<PropertyKey, never>; Returns: number }
      current_org_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_technician_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_valid_timezone: { Args: { tz: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "machine" | "technician" | "executive"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "machine", "technician", "executive"],
    },
  },
} as const

