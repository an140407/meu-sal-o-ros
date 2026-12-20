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
      atendimento_pagamentos: {
        Row: {
          atendimento_id: string
          created_at: string
          forma: string
          id: string
          ordem: number
          recebedor: string
          taxa_percentual: number
          user_id: string
          valor: number
        }
        Insert: {
          atendimento_id: string
          created_at?: string
          forma: string
          id?: string
          ordem?: number
          recebedor?: string
          taxa_percentual: number
          user_id?: string
          valor: number
        }
        Update: {
          atendimento_id?: string
          created_at?: string
          forma?: string
          id?: string
          ordem?: number
          recebedor?: string
          taxa_percentual?: number
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "atendimento_pagamentos_atendimento_id_fkey"
            columns: ["atendimento_id"]
            isOneToOne: false
            referencedRelation: "atendimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      atendimento_servicos: {
        Row: {
          atendimento_id: string
          created_at: string
          duracao_min: number
          id: string
          nome: string
          ordem: number
          servico_id: string | null
          user_id: string
          valor: number
        }
        Insert: {
          atendimento_id: string
          created_at?: string
          duracao_min?: number
          id?: string
          nome: string
          ordem?: number
          servico_id?: string | null
          user_id?: string
          valor?: number
        }
        Update: {
          atendimento_id?: string
          created_at?: string
          duracao_min?: number
          id?: string
          nome?: string
          ordem?: number
          servico_id?: string | null
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "atendimento_servicos_atendimento_id_fkey"
            columns: ["atendimento_id"]
            isOneToOne: false
            referencedRelation: "atendimentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atendimento_servicos_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      atendimentos: {
        Row: {
          cliente_id: string
          confirmado_em: string | null
          created_at: string
          data: string
          duracao_min: number
          forma_pagamento: string
          hora: string | null
          id: string
          lembrete_enviado_em: string | null
          observacoes: string | null
          percentual_ana: number
          serie_id: string | null
          servico_id: string | null
          sinal_devolvido_em: string | null
          sinal_em: string | null
          sinal_forma: string | null
          sinal_recebedor: string | null
          sinal_valor: number | null
          status: string
          taxa_percentual: number
          user_id: string
          valor_bruto: number
          valor_liquido: number
        }
        Insert: {
          cliente_id: string
          confirmado_em?: string | null
          created_at?: string
          data?: string
          duracao_min?: number
          forma_pagamento: string
          hora?: string | null
          id?: string
          lembrete_enviado_em?: string | null
          observacoes?: string | null
          percentual_ana?: number
          serie_id?: string | null
          servico_id?: string | null
          sinal_devolvido_em?: string | null
          sinal_em?: string | null
          sinal_forma?: string | null
          sinal_recebedor?: string | null
          sinal_valor?: number | null
          status?: string
          taxa_percentual?: number
          user_id?: string
          valor_bruto?: number
          valor_liquido?: number
        }
        Update: {
          cliente_id?: string
          confirmado_em?: string | null
          created_at?: string
          data?: string
          duracao_min?: number
          forma_pagamento?: string
          hora?: string | null
          id?: string
          lembrete_enviado_em?: string | null
          observacoes?: string | null
          percentual_ana?: number
          serie_id?: string | null
          servico_id?: string | null
          sinal_devolvido_em?: string | null
          sinal_em?: string | null
          sinal_forma?: string | null
          sinal_recebedor?: string | null
          sinal_valor?: number | null
          status?: string
          taxa_percentual?: number
          user_id?: string
          valor_bruto?: number
          valor_liquido?: number
        }
        Relationships: [
          {
            foreignKeyName: "atendimentos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atendimentos_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      bloqueios: {
        Row: {
          created_at: string
          data: string
          descricao: string | null
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          serie_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          data: string
          descricao?: string | null
          hora_fim?: string | null
          hora_inicio?: string | null
          id?: string
          serie_id?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          data?: string
          descricao?: string | null
          hora_fim?: string | null
          hora_inicio?: string | null
          id?: string
          serie_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      clientes: {
        Row: {
          alergias: string | null
          consentimento_data: string | null
          consentimento_lgpd: boolean
          created_at: string
          data_nascimento: string | null
          diabetes_circulacao: boolean
          gestante: boolean
          id: string
          medicamentos: string | null
          nome: string
          observacoes: string | null
          problema_unhas: string | null
          retorno_dias: number | null
          telefone: string | null
          user_id: string
        }
        Insert: {
          alergias?: string | null
          consentimento_data?: string | null
          consentimento_lgpd?: boolean
          created_at?: string
          data_nascimento?: string | null
          diabetes_circulacao?: boolean
          gestante?: boolean
          id?: string
          medicamentos?: string | null
          nome: string
          observacoes?: string | null
          problema_unhas?: string | null
          retorno_dias?: number | null
          telefone?: string | null
          user_id?: string
        }
        Update: {
          alergias?: string | null
          consentimento_data?: string | null
          consentimento_lgpd?: boolean
          created_at?: string
          data_nascimento?: string | null
          diabetes_circulacao?: boolean
          gestante?: boolean
          id?: string
          medicamentos?: string | null
          nome?: string
          observacoes?: string | null
          problema_unhas?: string | null
          retorno_dias?: number | null
          telefone?: string | null
          user_id?: string
        }
        Relationships: []
      }
      configuracoes: {
        Row: {
          hora_fim: string | null
          chave_pix: string | null
          hora_inicio: string | null
          nome_dona: string
          percentual_ana: number
          sinal_padrao: number | null
          taxa_credito: number
          taxa_debito: number
          user_id: string
        }
        Insert: {
          hora_fim?: string | null
          chave_pix?: string | null
          hora_inicio?: string | null
          nome_dona?: string
          percentual_ana?: number
          sinal_padrao?: number | null
          taxa_credito?: number
          taxa_debito?: number
          user_id?: string
        }
        Update: {
          hora_fim?: string | null
          chave_pix?: string | null
          hora_inicio?: string | null
          nome_dona?: string
          percentual_ana?: number
          sinal_padrao?: number | null
          taxa_credito?: number
          taxa_debito?: number
          user_id?: string
        }
        Relationships: []
      }
      despesas: {
        Row: {
          categoria: string | null
          created_at: string | null
          data: string
          descricao: string
          id: string
          user_id: string
          valor: number
        }
        Insert: {
          categoria?: string | null
          created_at?: string | null
          data?: string
          descricao: string
          id?: string
          user_id?: string
          valor: number
        }
        Update: {
          categoria?: string | null
          created_at?: string | null
          data?: string
          descricao?: string
          id?: string
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      repasses: {
        Row: {
          created_at: string | null
          data_recebimento: string
          id: string
          mes_referencia: string
          observacao: string | null
          user_id: string
          valor: number
        }
        Insert: {
          created_at?: string | null
          data_recebimento?: string
          id?: string
          mes_referencia: string
          observacao?: string | null
          user_id?: string
          valor: number
        }
        Update: {
          created_at?: string | null
          data_recebimento?: string
          id?: string
          mes_referencia?: string
          observacao?: string | null
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      repasses_diarios: {
        Row: {
          created_at: string
          de: string
          dia: string
          id: string
          user_id: string
          valor: number
        }
        Insert: {
          created_at?: string
          de: string
          dia: string
          id?: string
          user_id?: string
          valor: number
        }
        Update: {
          created_at?: string
          de?: string
          dia?: string
          id?: string
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      servicos: {
        Row: {
          ativo: boolean
          duracao_min: number
          id: string
          nome: string
          preco_padrao: number
          user_id: string
        }
        Insert: {
          ativo?: boolean
          duracao_min?: number
          id?: string
          nome: string
          preco_padrao?: number
          user_id?: string
        }
        Update: {
          ativo?: boolean
          duracao_min?: number
          id?: string
          nome?: string
          preco_padrao?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      alterar_retorno_cliente: {
        Args: {
          p_cliente_id: string
          p_dias: number
          p_hoje: string
          p_reorganizar: boolean
        }
        Returns: number
      }
      aplicar_aos_proximos_da_serie: {
        Args: { p_atendimento_id: string }
        Returns: number
      }
      criar_agendamentos_recorrentes: {
        Args: {
          p_cliente_id: string
          p_datas: string[]
          p_duracao_min: number
          p_hora: string
          p_intervalo_dias: number
          p_itens: Json
          p_observacoes: string
        }
        Returns: string[]
      }
      excluir_cliente: { Args: { p_cliente_id: string }; Returns: number }
      garantir_setup: { Args: never; Returns: undefined }
      salvar_itens_e_pagamentos: {
        Args: { p_atendimento_id: string; p_itens: Json; p_pagamentos: Json }
        Returns: undefined
      }
      remarcar_proximos_da_serie: {
        Args: {
          p_atendimento_id: string
          p_data_antes: string
          p_hoje: string
          p_ids: string[]
        }
        Returns: number
      }
      substituir_itens_atendimento: {
        Args: { p_atendimento_id: string; p_itens: Json }
        Returns: undefined
      }
      substituir_pagamentos_atendimento: {
        Args: { p_atendimento_id: string; p_pagamentos: Json }
        Returns: undefined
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
