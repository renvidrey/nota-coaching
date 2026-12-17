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
      audit_log: {
        Row: {
          action: string
          date: string
          details: Json | null
          id: number
          qui: string | null
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          date?: string
          details?: Json | null
          id?: never
          qui?: string | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          date?: string
          details?: Json | null
          id?: never
          qui?: string | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      enrollments: {
        Row: {
          created_at: string
          date_limite_paiement: string
          id: string
          nom_promo_appliquee: string | null
          prix_convenu: number
          promo_id: string
          student_id: string
          type_tarif: Database["public"]["Enums"]["tarif_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_limite_paiement: string
          id?: string
          nom_promo_appliquee?: string | null
          prix_convenu?: number
          promo_id: string
          student_id: string
          type_tarif?: Database["public"]["Enums"]["tarif_type"]
        }
        Update: {
          created_at?: string
          date_limite_paiement?: string
          id?: string
          nom_promo_appliquee?: string | null
          prix_convenu?: number
          promo_id?: string
          student_id?: string
          type_tarif?: Database["public"]["Enums"]["tarif_type"]
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promo_stats"
            referencedColumns: ["promo_id"]
          },
          {
            foreignKeyName: "enrollments_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          date_debut: string
          date_fin: string
          id: string
          origine: Database["public"]["Enums"]["membership_origin"]
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_debut: string
          date_fin?: string
          id?: string
          origine?: Database["public"]["Enums"]["membership_origin"]
          student_id: string
        }
        Update: {
          created_at?: string
          date_debut?: string
          date_fin?: string
          id?: string
          origine?: Database["public"]["Enums"]["membership_origin"]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          adresse_facturation: string | null
          created_at: string
          created_by: string | null
          date_paiement: string
          enrollment_id: string | null
          id: string
          kind: Database["public"]["Enums"]["payment_kind"]
          lignes_recu: NonNullable<Json>
          membership_id: string | null
          mode: Database["public"]["Enums"]["payment_mode"]
          montant: number
          motif_annulation: string | null
          numero_recu: string | null
          preuve_path: string | null
          reference_transaction: string | null
          remise: number
          statut: Database["public"]["Enums"]["payment_status"]
          tva_taux: number
          verifie: boolean
          verifie_le: string | null
          verifie_par: string | null
        }
        ComputedFields: never
        Insert: {
          adresse_facturation?: string | null
          created_at?: string
          created_by?: string | null
          date_paiement?: string
          enrollment_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["payment_kind"]
          lignes_recu?: NonNullable<Json>
          membership_id?: string | null
          mode: Database["public"]["Enums"]["payment_mode"]
          montant: number
          motif_annulation?: string | null
          numero_recu?: string | null
          preuve_path?: string | null
          reference_transaction?: string | null
          remise?: number
          statut?: Database["public"]["Enums"]["payment_status"]
          tva_taux?: number
          verifie?: boolean
          verifie_le?: string | null
          verifie_par?: string | null
        }
        Update: {
          adresse_facturation?: string | null
          created_at?: string
          created_by?: string | null
          date_paiement?: string
          enrollment_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["payment_kind"]
          lignes_recu?: NonNullable<Json>
          membership_id?: string | null
          mode?: Database["public"]["Enums"]["payment_mode"]
          montant?: number
          motif_annulation?: string | null
          numero_recu?: string | null
          preuve_path?: string | null
          reference_transaction?: string | null
          remise?: number
          statut?: Database["public"]["Enums"]["payment_status"]
          tva_taux?: number
          verifie?: boolean
          verifie_le?: string | null
          verifie_par?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "enrollment_balances"
            referencedColumns: ["enrollment_id"]
          },
          {
            foreignKeyName: "payments_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          nom_complet: string
          telephone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          nom_complet?: string
          telephone?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          nom_complet?: string
          telephone?: string | null
        }
        Relationships: []
      }
      promos: {
        Row: {
          capacite: number
          created_at: string
          date_debut: string
          id: string
          nom: string
          nom_promo: string | null
          prix_normal: number
          prix_promo: number | null
        }
        ComputedFields: never
        Insert: {
          capacite: number
          created_at?: string
          date_debut: string
          id?: string
          nom: string
          nom_promo?: string | null
          prix_normal: number
          prix_promo?: number | null
        }
        Update: {
          capacite?: number
          created_at?: string
          date_debut?: string
          id?: string
          nom?: string
          nom_promo?: string | null
          prix_normal?: number
          prix_promo?: number | null
        }
        Relationships: []
      }
      receipt_counters: {
        Row: {
          last_value: number
          year: number
        }
        ComputedFields: never
        Insert: {
          last_value?: number
          year: number
        }
        Update: {
          last_value?: number
          year?: number
        }
        Relationships: []
      }
      settings: {
        Row: {
          duree_grace_jours: number
          id: number
          prix_renouvellement: number
        }
        ComputedFields: never
        Insert: {
          duree_grace_jours?: number
          id?: number
          prix_renouvellement?: number
        }
        Update: {
          duree_grace_jours?: number
          id?: number
          prix_renouvellement?: number
        }
        Relationships: []
      }
      students: {
        Row: {
          created_at: string
          email: string | null
          id: string
          nom_complet: string
          telephone: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          nom_complet: string
          telephone?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          nom_complet?: string
          telephone?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      enrollment_balances: {
        Row: {
          created_at: string | null
          date_limite_paiement: string | null
          enrollment_id: string | null
          nom_promo_appliquee: string | null
          prix_convenu: number | null
          promo_id: string | null
          reste: number | null
          statut: string | null
          student_id: string | null
          total_paye: number | null
          type_tarif: Database["public"]["Enums"]["tarif_type"] | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          date_limite_paiement?: string | null
          enrollment_id?: string | null
          nom_promo_appliquee?: string | null
          prix_convenu?: number | null
          promo_id?: string | null
          reste?: never
          statut?: never
          student_id?: string | null
          total_paye?: never
          type_tarif?: Database["public"]["Enums"]["tarif_type"] | null
        }
        Update: {
          created_at?: string | null
          date_limite_paiement?: string | null
          enrollment_id?: string | null
          nom_promo_appliquee?: string | null
          prix_convenu?: number | null
          promo_id?: string | null
          reste?: never
          statut?: never
          student_id?: string | null
          total_paye?: never
          type_tarif?: Database["public"]["Enums"]["tarif_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promo_stats"
            referencedColumns: ["promo_id"]
          },
          {
            foreignKeyName: "enrollments_promo_id_fkey"
            columns: ["promo_id"]
            isOneToOne: false
            referencedRelation: "promos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_stats: {
        Row: {
          capacite: number | null
          date_debut: string | null
          encaisse: number | null
          nom: string | null
          nom_promo: string | null
          prix_normal: number | null
          prix_promo: number | null
          promo_id: string | null
          reservees: number | null
          restantes: number | null
          reste_a_encaisser: number | null
          soldees: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_finance_staff: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      my_student_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      app_role: "boss" | "secretaire" | "moderateur" | "eleve" | "admin"
      membership_origin: "programme" | "livre"
      payment_kind: "enrollment" | "membership"
      payment_mode:
        | "mobile_money"
        | "especes"
        | "virement"
        | "orange_money"
        | "mtn_money"
      payment_status: "valide" | "annule"
      tarif_type: "normal" | "promo"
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
      app_role: ["boss", "secretaire", "moderateur", "eleve", "admin"],
      membership_origin: ["programme", "livre"],
      payment_kind: ["enrollment", "membership"],
      payment_mode: [
        "mobile_money",
        "especes",
        "virement",
        "orange_money",
        "mtn_money",
      ],
      payment_status: ["valide", "annule"],
      tarif_type: ["normal", "promo"],
    },
  },
} as const
