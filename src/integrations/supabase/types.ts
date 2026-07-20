export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      admin_whatsapp_recipients: {
        Row: {
          is_enabled: boolean;
          updated_at: string;
          user_id: string;
          whatsapp_number: string;
        };
        Insert: {
          is_enabled?: boolean;
          updated_at?: string;
          user_id: string;
          whatsapp_number: string;
        };
        Update: {
          is_enabled?: boolean;
          updated_at?: string;
          user_id?: string;
          whatsapp_number?: string;
        };
        Relationships: [];
      };
      admin_registration_settings: {
        Row: {
          admin_registration_code: string | null;
          id: boolean;
          updated_at: string;
        };
        Insert: {
          admin_registration_code?: string | null;
          id?: boolean;
          updated_at?: string;
        };
        Update: {
          admin_registration_code?: string | null;
          id?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          metadata: Json;
          read_at: string | null;
          related_request_id: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          metadata?: Json;
          read_at?: string | null;
          related_request_id?: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          metadata?: Json;
          read_at?: string | null;
          related_request_id?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_related_request_id_fkey";
            columns: ["related_request_id"];
            isOneToOne: false;
            referencedRelation: "site_visit_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      settings: {
        Row: {
          accommodation_rate: number;
          breakfast_rate: number;
          diesel_rate: number;
          fuel_consumption_km_per_litre: number;
          fuel_rate: number;
          id: string;
          lunch_rate: number;
          petrol_rate: number;
          site_visit_application_closes_on: string | null;
          site_visit_application_opens_on: string | null;
          site_visit_application_target_month: string | null;
          site_visit_applications_open: boolean;
          updated_at: string;
        };
        Insert: {
          accommodation_rate?: number;
          breakfast_rate?: number;
          diesel_rate?: number;
          fuel_consumption_km_per_litre?: number;
          fuel_rate?: number;
          id?: string;
          lunch_rate?: number;
          petrol_rate?: number;
          site_visit_application_closes_on?: string | null;
          site_visit_application_opens_on?: string | null;
          site_visit_application_target_month?: string | null;
          site_visit_applications_open?: boolean;
          updated_at?: string;
        };
        Update: {
          accommodation_rate?: number;
          breakfast_rate?: number;
          diesel_rate?: number;
          fuel_consumption_km_per_litre?: number;
          fuel_rate?: number;
          id?: string;
          lunch_rate?: number;
          petrol_rate?: number;
          site_visit_application_closes_on?: string | null;
          site_visit_application_opens_on?: string | null;
          site_visit_application_target_month?: string | null;
          site_visit_applications_open?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      vehicles: {
        Row: {
          created_at: string;
          display_order: number;
          id: string;
          is_active: boolean;
          name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          display_order?: number;
          id?: string;
          is_active?: boolean;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_order?: number;
          id?: string;
          is_active?: boolean;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_visit_people: {
        Row: {
          created_at: string;
          department: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          role: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          department?: string | null;
          full_name: string;
          id?: string;
          is_active?: boolean;
          role?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          department?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_visit_projects: {
        Row: {
          county: string | null;
          created_at: string;
          description: string | null;
          distance_km: number;
          estimated_time_hours: number;
          id: string;
          project_name: string;
          region: string | null;
          request_id: string;
          stage: string | null;
          visit_date: string | null;
        };
        Insert: {
          county?: string | null;
          created_at?: string;
          description?: string | null;
          distance_km?: number;
          estimated_time_hours?: number;
          id?: string;
          project_name: string;
          region?: string | null;
          request_id: string;
          stage?: string | null;
          visit_date?: string | null;
        };
        Update: {
          county?: string | null;
          created_at?: string;
          description?: string | null;
          distance_km?: number;
          estimated_time_hours?: number;
          id?: string;
          project_name?: string;
          region?: string | null;
          request_id?: string;
          stage?: string | null;
          visit_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "site_visit_projects_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "site_visit_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      site_visit_requests: {
        Row: {
          accommodation_cost: number;
          accommodation_days: number;
          accommodation_rate: number;
          approval_comment: string | null;
          approved_at: string | null;
          approved_by: string | null;
          breakfast_cost: number;
          breakfast_rate: number;
          breakfast_servings: number;
          created_at: string;
          end_date: string;
          fuel_cost: number;
          fuel_litres: number;
          fuel_rate: number;
          fuel_type: string;
          hire_vehicle_cost: number;
          id: string;
          lunch_cost: number;
          lunch_rate: number;
          lunch_servings: number;
          optimized_at: string | null;
          optimized_by: string | null;
          planned_visit_date: string | null;
          planning_group_key: string | null;
          planning_notes: string | null;
          planning_status: string;
          published_at: string | null;
          rejected_at: string | null;
          request_date: string;
          requester_id: string;
          requester_name: string;
          start_date: string;
          status: string;
          total_cost: number;
          total_km: number;
          travel_date: string;
          vehicle_choice: string;
          vehicle_id: string | null;
          vehicle_name: string;
        };
        Insert: {
          accommodation_cost?: number;
          accommodation_days?: number;
          accommodation_rate?: number;
          approval_comment?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          breakfast_cost?: number;
          breakfast_rate?: number;
          breakfast_servings?: number;
          created_at?: string;
          end_date: string;
          fuel_cost?: number;
          fuel_litres?: number;
          fuel_rate?: number;
          fuel_type?: string;
          hire_vehicle_cost?: number;
          id?: string;
          lunch_cost?: number;
          lunch_rate?: number;
          lunch_servings?: number;
          optimized_at?: string | null;
          optimized_by?: string | null;
          planned_visit_date?: string | null;
          planning_group_key?: string | null;
          planning_notes?: string | null;
          planning_status?: string;
          published_at?: string | null;
          rejected_at?: string | null;
          request_date?: string;
          requester_id: string;
          requester_name: string;
          start_date: string;
          status?: string;
          total_cost?: number;
          total_km?: number;
          travel_date: string;
          vehicle_choice?: string;
          vehicle_id?: string | null;
          vehicle_name: string;
        };
        Update: {
          accommodation_cost?: number;
          accommodation_days?: number;
          accommodation_rate?: number;
          approval_comment?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          breakfast_cost?: number;
          breakfast_rate?: number;
          breakfast_servings?: number;
          created_at?: string;
          end_date?: string;
          fuel_cost?: number;
          fuel_litres?: number;
          fuel_rate?: number;
          fuel_type?: string;
          hire_vehicle_cost?: number;
          id?: string;
          lunch_cost?: number;
          lunch_rate?: number;
          lunch_servings?: number;
          optimized_at?: string | null;
          optimized_by?: string | null;
          planned_visit_date?: string | null;
          planning_group_key?: string | null;
          planning_notes?: string | null;
          planning_status?: string;
          published_at?: string | null;
          rejected_at?: string | null;
          request_date?: string;
          requester_id?: string;
          requester_name?: string;
          start_date?: string;
          status?: string;
          total_cost?: number;
          total_km?: number;
          travel_date?: string;
          vehicle_choice?: string;
          vehicle_id?: string | null;
          vehicle_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_visit_requests_vehicle_id_fkey";
            columns: ["vehicle_id"];
            isOneToOne: false;
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      site_visit_team_members: {
        Row: {
          created_at: string;
          department: string | null;
          external_person_id: string | null;
          id: string;
          member_user_id: string | null;
          member_name: string;
          request_id: string;
        };
        Insert: {
          created_at?: string;
          department?: string | null;
          external_person_id?: string | null;
          id?: string;
          member_user_id?: string | null;
          member_name: string;
          request_id: string;
        };
        Update: {
          created_at?: string;
          department?: string | null;
          external_person_id?: string | null;
          id?: string;
          member_user_id?: string | null;
          member_name?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "site_visit_team_members_external_person_id_fkey";
            columns: ["external_person_id"];
            isOneToOne: false;
            referencedRelation: "site_visit_people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "site_visit_team_members_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "site_visit_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_registration_code_configured: { Args: never; Returns: boolean };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_admin: { Args: { _user_id: string }; Returns: boolean };
      is_approver_or_admin: { Args: { _user_id: string }; Returns: boolean };
      site_visit_applications_are_open: { Args: never; Returns: boolean };
      member_availability: {
        Args: {
          _end_date: string;
          _exclude_request_id?: string | null;
          _start_date: string;
        };
        Returns: {
          external_person_id: string | null;
          is_taken: boolean;
          member_department: string | null;
          member_email: string | null;
          member_key: string;
          member_name: string;
          member_role: string;
          member_user_id: string | null;
          taken_end_date: string | null;
          taken_request_id: string | null;
          taken_start_date: string | null;
          taken_status: string | null;
        }[];
      };
      set_admin_registration_code: {
        Args: { _code: string };
        Returns: undefined;
      };
      vehicle_availability: {
        Args: {
          _end_date: string;
          _exclude_request_id?: string | null;
          _start_date: string;
        };
        Returns: {
          is_taken: boolean;
          taken_start_date: string | null;
          taken_end_date: string | null;
          taken_status: string | null;
          vehicle_id: string;
          vehicle_name: string;
        }[];
      };
    };
    Enums: {
      app_role: "requester" | "approver" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["requester", "approver", "admin"],
    },
  },
} as const;
