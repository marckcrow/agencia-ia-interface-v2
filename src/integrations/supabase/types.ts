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
      conteudos: {
        Row: {
          agente: string | null
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          id: string
          origem: string
          produto_id: string
          resumo: string | null
          status: Database["public"]["Enums"]["status_conteudo"]
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          agente?: string | null
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          origem?: string
          produto_id: string
          resumo?: string | null
          status?: Database["public"]["Enums"]["status_conteudo"]
          tipo: string
          titulo: string
        }
        Update: {
          agente?: string | null
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          origem?: string
          produto_id?: string
          resumo?: string | null
          status?: Database["public"]["Enums"]["status_conteudo"]
          tipo?: string
          titulo?: string
        }
        Relationships: []
      }
      decisoes: {
        Row: {
          conteudo_id: string
          criado_em: string
          decidido_por: string | null
          decidido_por_email: string | null
          decisao: string
          id: string
          orientacoes: string | null
          status_anterior: Database["public"]["Enums"]["status_conteudo"]
          status_novo: Database["public"]["Enums"]["status_conteudo"]
        }
        ComputedFields: never
        Insert: {
          conteudo_id: string
          criado_em?: string
          decidido_por?: string | null
          decidido_por_email?: string | null
          decisao: string
          id?: string
          orientacoes?: string | null
          status_anterior: Database["public"]["Enums"]["status_conteudo"]
          status_novo: Database["public"]["Enums"]["status_conteudo"]
        }
        Update: {
          conteudo_id?: string
          criado_em?: string
          decidido_por?: string | null
          decidido_por_email?: string | null
          decisao?: string
          id?: string
          orientacoes?: string | null
          status_anterior?: Database["public"]["Enums"]["status_conteudo"]
          status_novo?: Database["public"]["Enums"]["status_conteudo"]
        }
        Relationships: [
          {
            foreignKeyName: "decisoes_conteudo_id_fkey"
            columns: ["conteudo_id"]
            isOneToOne: false
            referencedRelation: "conteudos"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["papel_app"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["papel_app"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["papel_app"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["papel_app"]
          _user_id: string
        }
        Returns: boolean
      }
      reenviar_para_revisao: {
        Args: { _conteudo_id: string }
        Returns: undefined
      }
      registrar_decisao: {
        Args: { _conteudo_id: string; _decisao: string; _orientacoes: string }
        Returns: Database["public"]["Enums"]["status_conteudo"]
      }
    }
    Enums: {
      papel_app: "diretor"
      status_conteudo:
        | "rascunho"
        | "em_revisao"
        | "aprovado"
        | "agendado"
        | "publicado"
        | "falhou"
        | "cancelado"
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
      papel_app: ["diretor"],
      status_conteudo: [
        "rascunho",
        "em_revisao",
        "aprovado",
        "agendado",
        "publicado",
        "falhou",
        "cancelado",
      ],
    },
  },
} as const
