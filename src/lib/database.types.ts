// 자동 생성 파일입니다. 직접 고치지 말고, 스키마를 바꾼 뒤 Supabase MCP generate_typescript_types로 다시 만듭니다.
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
      tn_checklist_items: {
        Row: {
          category: string
          checked: boolean
          created_at: string
          id: string
          label: string
          position: number
          trip_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          checked?: boolean
          created_at?: string
          id?: string
          label: string
          position?: number
          trip_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          category?: string
          checked?: boolean
          created_at?: string
          id?: string
          label?: string
          position?: number
          trip_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tn_checklist_items_trip_id_user_id_fkey"
            columns: ["trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_trips"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tn_days: {
        Row: {
          created_at: string
          date: string
          decorations: NonNullable<Json>
          id: string
          lines: string[]
          mood: number | null
          trip_id: string
          updated_at: string
          user_id: string
          weather: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          decorations?: NonNullable<Json>
          id?: string
          lines?: string[]
          mood?: number | null
          trip_id: string
          updated_at?: string
          user_id?: string
          weather?: string | null
        }
        Update: {
          created_at?: string
          date?: string
          decorations?: NonNullable<Json>
          id?: string
          lines?: string[]
          mood?: number | null
          trip_id?: string
          updated_at?: string
          user_id?: string
          weather?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tn_days_trip_id_user_id_fkey"
            columns: ["trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_trips"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tn_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          currency_code: string
          date: string
          id: string
          payment: string
          rate_to_krw: number
          title: string | null
          trip_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          currency_code: string
          date: string
          id?: string
          payment?: string
          rate_to_krw: number
          title?: string | null
          trip_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          currency_code?: string
          date?: string
          id?: string
          payment?: string
          rate_to_krw?: number
          title?: string | null
          trip_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tn_expenses_trip_id_user_id_fkey"
            columns: ["trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_trips"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tn_photos: {
        Row: {
          camera: string | null
          caption: string | null
          created_at: string
          day_id: string
          exposure_time: number | null
          f_number: number | null
          height: number | null
          id: string
          iso: number | null
          lat: number | null
          lng: number | null
          position: number
          storage_path: string
          taken_at: string | null
          thumb_path: string
          trip_id: string
          updated_at: string
          user_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          camera?: string | null
          caption?: string | null
          created_at?: string
          day_id: string
          exposure_time?: number | null
          f_number?: number | null
          height?: number | null
          id?: string
          iso?: number | null
          lat?: number | null
          lng?: number | null
          position?: number
          storage_path: string
          taken_at?: string | null
          thumb_path: string
          trip_id: string
          updated_at?: string
          user_id?: string
          width?: number | null
        }
        Update: {
          camera?: string | null
          caption?: string | null
          created_at?: string
          day_id?: string
          exposure_time?: number | null
          f_number?: number | null
          height?: number | null
          id?: string
          iso?: number | null
          lat?: number | null
          lng?: number | null
          position?: number
          storage_path?: string
          taken_at?: string | null
          thumb_path?: string
          trip_id?: string
          updated_at?: string
          user_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tn_photos_day_id_trip_id_user_id_fkey"
            columns: ["day_id", "trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_days"
            referencedColumns: ["id", "trip_id", "user_id"]
          },
        ]
      }
      tn_places: {
        Row: {
          created_at: string
          day_id: string
          id: string
          lat: number | null
          lng: number | null
          memo: string | null
          name: string
          trip_id: string
          updated_at: string
          user_id: string
          visit_order: number
          visit_time: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_id: string
          id?: string
          lat?: number | null
          lng?: number | null
          memo?: string | null
          name: string
          trip_id: string
          updated_at?: string
          user_id?: string
          visit_order?: number
          visit_time?: string | null
        }
        Update: {
          created_at?: string
          day_id?: string
          id?: string
          lat?: number | null
          lng?: number | null
          memo?: string | null
          name?: string
          trip_id?: string
          updated_at?: string
          user_id?: string
          visit_order?: number
          visit_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tn_places_day_id_trip_id_user_id_fkey"
            columns: ["day_id", "trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_days"
            referencedColumns: ["id", "trip_id", "user_id"]
          },
        ]
      }
      tn_plans: {
        Row: {
          created_at: string
          date: string
          done: boolean
          id: string
          memo: string | null
          place_id: string | null
          time: string | null
          title: string
          trip_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          done?: boolean
          id?: string
          memo?: string | null
          place_id?: string | null
          time?: string | null
          title: string
          trip_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          date?: string
          done?: boolean
          id?: string
          memo?: string | null
          place_id?: string | null
          time?: string | null
          title?: string
          trip_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tn_plans_place_id_trip_id_user_id_fkey"
            columns: ["place_id", "trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_places"
            referencedColumns: ["id", "trip_id", "user_id"]
          },
          {
            foreignKeyName: "tn_plans_trip_id_user_id_fkey"
            columns: ["trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_trips"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tn_settings: {
        Row: {
          atlas_fill: string
          atlas_mark: string
          created_at: string
          display_name: string | null
          last_export_at: string | null
          last_trip_id: string | null
          photo_quality: string
          theme: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atlas_fill?: string
          atlas_mark?: string
          created_at?: string
          display_name?: string | null
          last_export_at?: string | null
          last_trip_id?: string | null
          photo_quality?: string
          theme?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          atlas_fill?: string
          atlas_mark?: string
          created_at?: string
          display_name?: string | null
          last_export_at?: string | null
          last_trip_id?: string | null
          photo_quality?: string
          theme?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tn_settings_last_trip_id_user_id_fkey"
            columns: ["last_trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_trips"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tn_trips: {
        Row: {
          budget_krw: number | null
          code: string | null
          cover_color: number
          cover_photo_path: string | null
          cover_stamp: string | null
          created_at: string
          currency_code: string
          destination: string | null
          end_date: string
          exchange_rate: number
          id: string
          line_limit: number
          photo_limit: number
          stamp_label: string | null
          start_date: string
          tags: string[]
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          budget_krw?: number | null
          code?: string | null
          cover_color?: number
          cover_photo_path?: string | null
          cover_stamp?: string | null
          created_at?: string
          currency_code?: string
          destination?: string | null
          end_date: string
          exchange_rate?: number
          id?: string
          line_limit?: number
          photo_limit?: number
          stamp_label?: string | null
          start_date: string
          tags?: string[]
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          budget_krw?: number | null
          code?: string | null
          cover_color?: number
          cover_photo_path?: string | null
          cover_stamp?: string | null
          created_at?: string
          currency_code?: string
          destination?: string | null
          end_date?: string
          exchange_rate?: number
          id?: string
          line_limit?: number
          photo_limit?: number
          stamp_label?: string | null
          start_date?: string
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tn_visits: {
        Row: {
          atlas: string
          companions: string | null
          created_at: string
          fill_color: string | null
          day: number | null
          id: string
          memo: string | null
          month: number | null
          photo_path: string | null
          region_code: string
          sticker: string | null
          thumb_path: string | null
          trip_id: string | null
          updated_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          atlas: string
          companions?: string | null
          created_at?: string
          fill_color?: string | null
          day?: number | null
          id?: string
          memo?: string | null
          month?: number | null
          photo_path?: string | null
          region_code: string
          sticker?: string | null
          thumb_path?: string | null
          trip_id?: string | null
          updated_at?: string
          user_id?: string
          year: number
        }
        Update: {
          atlas?: string
          companions?: string | null
          created_at?: string
          fill_color?: string | null
          day?: number | null
          id?: string
          memo?: string | null
          month?: number | null
          photo_path?: string | null
          region_code?: string
          sticker?: string | null
          thumb_path?: string | null
          trip_id?: string | null
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "tn_visits_trip_id_user_id_fkey"
            columns: ["trip_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tn_trips"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      tn_search: {
        Args: { q: string }
        Returns: {
          date: string
          kind: string
          snippet: string
          trip_id: string
          trip_title: string
        }[]
      }
      tn_stats: { Args: never; Returns: Json }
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
