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
      acumatica_versions: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          user_id: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          user_id?: string | null
          version: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          user_id?: string | null
          version?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          default_dev_name: string
          default_gc_format: string
          id: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          default_dev_name?: string
          default_gc_format?: string
          id?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          default_dev_name?: string
          default_gc_format?: string
          id?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      client_instances: {
        Row: {
          client_id: string
          created_at: string
          id: string
          label: string
          url: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          label: string
          url: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          label?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_instances_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          created_at: string
          default_acu_version: string | null
          id: string
          is_active: boolean
          jo_client_name: string | null
          name: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_acu_version?: string | null
          id?: string
          is_active?: boolean
          jo_client_name?: string | null
          name: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          default_acu_version?: string | null
          id?: string
          is_active?: boolean
          jo_client_name?: string | null
          name?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      customization_updates: {
        Row: {
          changelog: NonNullable<Json>
          created_at: string
          customization_name: string
          id: string
          release_note_id: string
          sort_order: number
          version_before: string | null
          version_deployed: string
        }
        ComputedFields: never
        Insert: {
          changelog?: NonNullable<Json>
          created_at?: string
          customization_name: string
          id?: string
          release_note_id: string
          sort_order?: number
          version_before?: string | null
          version_deployed: string
        }
        Update: {
          changelog?: NonNullable<Json>
          created_at?: string
          customization_name?: string
          id?: string
          release_note_id?: string
          sort_order?: number
          version_before?: string | null
          version_deployed?: string
        }
        Relationships: [
          {
            foreignKeyName: "customization_updates_release_note_id_fkey"
            columns: ["release_note_id"]
            isOneToOne: false
            referencedRelation: "release_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      developers: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      jo_daily_logs: {
        Row: {
          description: string
          id: string
          log_date: string
          rows: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          description?: string
          id?: string
          log_date: string
          rows?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          description?: string
          id?: string
          log_date?: string
          rows?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      note_snippets: {
        Row: {
          created_at: string
          fixes: string
          id: string
          label: string
          root_cause: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fixes?: string
          id?: string
          label: string
          root_cause?: string
          user_id: string
        }
        Update: {
          created_at?: string
          fixes?: string
          id?: string
          label?: string
          root_cause?: string
          user_id?: string
        }
        Relationships: []
      }
      release_note_cases: {
        Row: {
          case_number: string
          created_at: string
          fixes: string
          fixes_label: string
          id: string
          notes: string | null
          release_note_id: string
          report_id: string | null
          report_name: string | null
          root_cause: string
          root_cause_label: string
          service_nature: string | null
          service_type: string | null
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          case_number: string
          created_at?: string
          fixes: string
          fixes_label?: string
          id?: string
          notes?: string | null
          release_note_id: string
          report_id?: string | null
          report_name?: string | null
          root_cause: string
          root_cause_label?: string
          service_nature?: string | null
          service_type?: string | null
          sort_order?: number
          title: string
        }
        Update: {
          case_number?: string
          created_at?: string
          fixes?: string
          fixes_label?: string
          id?: string
          notes?: string | null
          release_note_id?: string
          report_id?: string | null
          report_name?: string | null
          root_cause?: string
          root_cause_label?: string
          service_nature?: string | null
          service_type?: string | null
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "release_note_cases_release_note_id_fkey"
            columns: ["release_note_id"]
            isOneToOne: false
            referencedRelation: "release_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      release_note_clients: {
        Row: {
          client_id: string
          release_note_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          release_note_id: string
          sort_order?: number
        }
        Update: {
          client_id?: string
          release_note_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "release_note_clients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "release_note_clients_release_note_id_fkey"
            columns: ["release_note_id"]
            isOneToOne: false
            referencedRelation: "release_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      release_note_instances: {
        Row: {
          client_instance_id: string
          release_note_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          client_instance_id: string
          release_note_id: string
          sort_order?: number
        }
        Update: {
          client_instance_id?: string
          release_note_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "release_note_instances_client_instance_id_fkey"
            columns: ["client_instance_id"]
            isOneToOne: false
            referencedRelation: "client_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "release_note_instances_release_note_id_fkey"
            columns: ["release_note_id"]
            isOneToOne: false
            referencedRelation: "release_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      release_notes: {
        Row: {
          acu_version: string
          client_id: string
          created_at: string
          dev_name: string
          id: string
          release_date: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acu_version: string
          client_id: string
          created_at?: string
          dev_name?: string
          id?: string
          release_date?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          acu_version?: string
          client_id?: string
          created_at?: string
          dev_name?: string
          id?: string
          release_date?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "release_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      authenticate_app_user: {
        Args: { p_password: string; p_username: string }
        Returns: {
          display_name: string
          id: string
          username: string
        }[]
      }
      change_app_user_password: {
        Args: {
          p_current_password: string
          p_new_password: string
          p_user_id: string
        }
        Returns: boolean
      }
      register_app_user: {
        Args: {
          p_display_name?: string
          p_password: string
          p_username: string
        }
        Returns: {
          claimed_existing: boolean
          display_name: string
          id: string
          username: string
        }[]
      }
      save_release_note_atomic: {
        Args: {
          p_acu_version: string
          p_additional_client_ids: string[]
          p_cases: Json
          p_client_id: string
          p_customizations: Json
          p_dev_name: string
          p_instance_ids: string[]
          p_note_id: string | null
          p_release_date: string
          p_status: string
          p_user_id: string
        }
        Returns: string
      }
      update_app_user_profile: {
        Args: { p_display_name: string; p_user_id: string }
        Returns: {
          display_name: string
          id: string
          username: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
