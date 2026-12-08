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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      approved_trainers: {
        Row: {
          active: boolean
          created_at: string
          email: string
          full_name: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          full_name?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          full_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      body_weights: {
        Row: {
          created_at: string
          id: string
          recorded_on: string
          user_id: string
          weight_kg: number
        }
        Insert: {
          created_at?: string
          id?: string
          recorded_on?: string
          user_id?: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          id?: string
          recorded_on?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: []
      }
      exercise_library: {
        Row: {
          created_at: string
          id: string
          muscle_group: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          muscle_group?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          muscle_group?: string
          name?: string
        }
        Relationships: []
      }
      notice_reads: {
        Row: {
          notice_id: string
          read_at: string
          user_id: string
        }
        Insert: {
          notice_id: string
          read_at?: string
          user_id?: string
        }
        Update: {
          notice_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notice_reads_notice_id_fkey"
            columns: ["notice_id"]
            isOneToOne: false
            referencedRelation: "student_notices"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_sso_nonces: {
        Row: {
          created_at: string
          expires_at: string
          nonce: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          nonce: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          nonce?: string
        }
        Relationships: []
      }
      pending_training_sheets: {
        Row: {
          created_at: string
          id: string
          name: string
          plan: Json
          student_email: string
          trainer_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          plan: Json
          student_email: string
          trainer_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          plan?: Json
          student_email?: string
          trainer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pending_training_sheets_student_email_fkey"
            columns: ["student_email"]
            isOneToOne: false
            referencedRelation: "student_access"
            referencedColumns: ["email"]
          },
        ]
      }
      sheet_folders: {
        Row: {
          created_at: string
          id: string
          name: string
          trainer_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name?: string
          trainer_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          trainer_id?: string | null
        }
        Relationships: []
      }
      student_access: {
        Row: {
          active: boolean
          created_at: string
          email: string
          nickname: string
          trainer_id: string | null
          user_id: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          nickname?: string
          trainer_id?: string | null
          user_id?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          nickname?: string
          trainer_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      student_assessments: {
        Row: {
          availability: string
          limitations: string
          objectives: string
          updated_at: string
          user_id: string
        }
        Insert: {
          availability?: string
          limitations?: string
          objectives?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          availability?: string
          limitations?: string
          objectives?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_goals: {
        Row: {
          updated_at: string
          user_id: string
          weekly_weight_change: number
        }
        Insert: {
          updated_at?: string
          user_id: string
          weekly_weight_change?: number
        }
        Update: {
          updated_at?: string
          user_id?: string
          weekly_weight_change?: number
        }
        Relationships: []
      }
      student_notices: {
        Row: {
          created_at: string
          id: string
          message: string
          repeat: string
          starts_at: string
          student_email: string | null
          trainer_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          repeat?: string
          starts_at?: string
          student_email?: string | null
          trainer_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          repeat?: string
          starts_at?: string
          student_email?: string | null
          trainer_id?: string | null
        }
        Relationships: []
      }
      training_sheets: {
        Row: {
          active: boolean
          cardio_goal_minutes: number | null
          created_at: string
          ends_on: string | null
          folder_id: string | null
          guidelines: Json | null
          id: string
          name: string
          plan: Json
          starts_on: string | null
          student_id: string
          trainer_id: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          cardio_goal_minutes?: number | null
          created_at?: string
          ends_on?: string | null
          folder_id?: string | null
          guidelines?: Json | null
          id?: string
          name?: string
          plan?: Json
          starts_on?: string | null
          student_id: string
          trainer_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          cardio_goal_minutes?: number | null
          created_at?: string
          ends_on?: string | null
          folder_id?: string | null
          guidelines?: Json | null
          id?: string
          name?: string
          plan?: Json
          starts_on?: string | null
          student_id?: string
          trainer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_sheets_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "sheet_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_data: {
        Row: {
          drafts: Json
          history: Json
          history_revision: number
          plan: Json | null
          updated_at: string
          user_id: string
        }
        Insert: {
          drafts?: Json
          history?: Json
          history_revision?: number
          plan?: Json | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          drafts?: Json
          history?: Json
          history_revision?: number
          plan?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          role: string
          user_id: string
        }
        Insert: {
          role: string
          user_id: string
        }
        Update: {
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      workout_guidelines: {
        Row: {
          id: boolean
          items: Json
          updated_at: string
        }
        Insert: {
          id?: boolean
          items?: Json
          updated_at?: string
        }
        Update: {
          id?: boolean
          items?: Json
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_training_sheet: {
        Args: { sheet_id: string }
        Returns: undefined
      }
      assign_training_sheet: {
        Args: {
          sheet_guidelines?: Json
          sheet_name: string
          sheet_plan: Json
          student_email: string
        }
        Returns: boolean
      }
      consume_nutrition_sso_nonce: {
        Args: { sso_exp: number; sso_nonce: string }
        Returns: boolean
      }
      history_session_editable: {
        Args: { checked_at?: string; entry: Json }
        Returns: boolean
      }
      is_trainer: { Args: never; Returns: boolean }
      manage_student_access: {
        Args: {
          enabled?: boolean
          student_email: string
          student_nickname?: string
        }
        Returns: undefined
      }
      manage_student_session: {
        Args: { replacement?: Json; session_id: string; student: string }
        Returns: Json
      }
      register_student: { Args: { student_email: string }; Returns: undefined }
      remove_student: { Args: { student_email: string }; Returns: string }
      student_can_train: { Args: never; Returns: boolean }
      student_login_allowed: { Args: never; Returns: boolean }
      trainer_student_directory: {
        Args: never
        Returns: {
          active: boolean
          email: string
          registered: boolean
          user_id: string
        }[]
      }
      trainer_student_directory_v2: {
        Args: never
        Returns: {
          active: boolean
          email: string
          nickname: string
          registered: boolean
          user_id: string
        }[]
      }
      trainer_students: {
        Args: never
        Returns: {
          email: string
          user_id: string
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
