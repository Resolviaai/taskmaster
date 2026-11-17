/**
 * Hand-written minimal database types for supabase-js v2.
 *
 * Coverage grows module by module; every table below is verified against the
 * live project (columns + nullability + checks + FKs queried via MCP —
 * latest 2026-11-16). Keep this canonical generated shape — EVERY table has
 * Row / Insert / Update / Relationships (postgrest-js's generic resolution
 * collapses to `never` when tables are missing keys) — so a future
 * `supabase gen types typescript` output drops in cleanly.
 *
 * Conventions:
 * - NUMERIC columns are `string` in Row types (never number — float safety).
 * - status/priority/type columns are `string` + CHECK constraints (no enums).
 * - Relationships stay empty except verified FKs actually used for embeds
 *   (organization_members → organizations). Screens otherwise use plain
 *   selects + client-side merges (task_assignees.user_id FKs to auth.users,
 *   so PostgREST cannot embed profiles through it anyway).
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          full_name: string | null
          email: string | null
          avatar_url: string | null
          phone: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          full_name?: string | null
          email?: string | null
          avatar_url?: string | null
          phone?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          full_name?: string | null
          email?: string | null
          avatar_url?: string | null
          phone?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      organization_members: {
        Row: {
          id: string
          organization_id: string
          user_id: string
          role: string
          status: string
          joined_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          user_id: string
          role?: string
          status?: string
          joined_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          user_id?: string
          role?: string
          status?: string
          joined_at?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'organization_members_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      }
      organizations: {
        Row: {
          id: string
          name: string
          slug: string
          timezone: string
          default_currency: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          slug: string
          timezone?: string
          default_currency?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          timezone?: string
          default_currency?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          id: string
          organization_id: string
          title: string
          description: string | null
          status: string
          priority: string
          task_type: string
          start_at: string | null
          due_at: string | null
          completed_at: string | null
          estimated_minutes: number | null
          sort_order: number
          parent_task_id: string | null
          created_by: string | null
          updated_by: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          title: string
          description?: string | null
          status?: string
          priority?: string
          task_type?: string
          start_at?: string | null
          due_at?: string | null
          completed_at?: string | null
          estimated_minutes?: number | null
          sort_order?: number
          parent_task_id?: string | null
          created_by?: string | null
          updated_by?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          title?: string
          description?: string | null
          status?: string
          priority?: string
          task_type?: string
          start_at?: string | null
          due_at?: string | null
          completed_at?: string | null
          estimated_minutes?: number | null
          sort_order?: number
          parent_task_id?: string | null
          created_by?: string | null
          updated_by?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      task_assignees: {
        Row: {
          id: string
          organization_id: string
          task_id: string
          user_id: string
          assigned_by: string | null
          assigned_at: string | null
          removed_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          task_id: string
          user_id: string
          assigned_by?: string | null
          assigned_at?: string | null
          removed_at?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          task_id?: string
          user_id?: string
          assigned_by?: string | null
          assigned_at?: string | null
          removed_at?: string | null
        }
        Relationships: []
      }
      projects: {
        Row: {
          id: string
          organization_id: string
          client_id: string | null
          name: string
          description: string | null
          status: string
          priority: string
          start_date: string | null
          due_date: string | null
          completed_at: string | null
          created_by: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          client_id?: string | null
          name: string
          description?: string | null
          status?: string
          priority?: string
          start_date?: string | null
          due_date?: string | null
          completed_at?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          client_id?: string | null
          name?: string
          description?: string | null
          status?: string
          priority?: string
          start_date?: string | null
          due_date?: string | null
          completed_at?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_deliverables: {
        Row: {
          id: string
          organization_id: string
          project_id: string
          title: string
          description: string | null
          status: string | null
          due_at: string | null
          delivered_at: string | null
          storage_path: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          project_id: string
          title: string
          description?: string | null
          status?: string | null
          due_at?: string | null
          delivered_at?: string | null
          storage_path?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          project_id?: string
          title?: string
          description?: string | null
          status?: string | null
          due_at?: string | null
          delivered_at?: string | null
          storage_path?: string | null
          created_at?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          id: string
          organization_id: string
          name: string
          company_name: string | null
          email: string | null
          phone: string | null
          country: string | null
          timezone: string | null
          industry: string | null
          source: string | null
          status: string
          payment_terms: string | null
          internal_notes: string | null
          created_by: string | null
          created_at: string | null
          updated_at: string | null
          deleted_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          name: string
          company_name?: string | null
          email?: string | null
          phone?: string | null
          country?: string | null
          timezone?: string | null
          industry?: string | null
          source?: string | null
          status?: string
          payment_terms?: string | null
          internal_notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          name?: string
          company_name?: string | null
          email?: string | null
          phone?: string | null
          country?: string | null
          timezone?: string | null
          industry?: string | null
          source?: string | null
          status?: string
          payment_terms?: string | null
          internal_notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      payment_records: {
        Row: {
          id: string
          organization_id: string
          account_id: string | null
          payment_type: string
          amount: string
          currency: string
          payment_date: string
          payment_method: string | null
          transaction_reference: string | null
          status: string
          description: string | null
          notes: string | null
          recorded_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          account_id?: string | null
          payment_type: string
          amount: string
          currency?: string
          payment_date?: string
          payment_method?: string | null
          transaction_reference?: string | null
          status?: string
          description?: string | null
          notes?: string | null
          recorded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          account_id?: string | null
          payment_type?: string
          amount?: string
          currency?: string
          payment_date?: string
          payment_method?: string | null
          transaction_reference?: string | null
          status?: string
          description?: string | null
          notes?: string | null
          recorded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          id: string
          organization_id: string
          recipient_user_id: string
          type: string
          title: string
          body: string | null
          entity_type: string | null
          entity_id: string | null
          priority: string
          read_at: string | null
          expires_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          recipient_user_id: string
          type: string
          title: string
          body?: string | null
          entity_type?: string | null
          entity_id?: string | null
          priority?: string
          read_at?: string | null
          expires_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          recipient_user_id?: string
          type?: string
          title?: string
          body?: string | null
          entity_type?: string | null
          entity_id?: string | null
          priority?: string
          read_at?: string | null
          expires_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      money_goals: {
        Row: {
          id: string
          organization_id: string
          title: string
          description: string | null
          target_amount: string
          currency: string
          goal_type: string
          owner_id: string | null
          start_date: string | null
          target_date: string | null
          status: string
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          title: string
          description?: string | null
          target_amount: string
          currency?: string
          goal_type?: string
          owner_id?: string | null
          start_date?: string | null
          target_date?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          title?: string
          description?: string | null
          target_amount?: string
          currency?: string
          goal_type?: string
          owner_id?: string | null
          start_date?: string | null
          target_date?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      /**
       * Cash-basis month totals for the org (completed payment_records only;
       * income = client_payment + company_income, paid = company_expense +
       * editor_payment; profit = received − paid). NUMERIC values arrive as
       * strings — never sum or delta them in JS.
       */
      get_month_money_summary: {
        Args: { p_organization_id: string }
        Returns: {
          income_received: string
          expenses_paid: string
          profit: string
        }[]
      }
      /**
       * The single active money goal (earliest non-null target date, then
       * oldest) with its contribution progress — computed in SQL.
       */
      get_active_money_goal: {
        Args: { p_organization_id: string }
        Returns: {
          id: string
          title: string
          target_amount: string
          contributed_amount: string
          progress_percent: number
          currency: string
          target_date: string | null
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

export type Tables<
  T extends keyof Database['public']['Tables'],
> = Database['public']['Tables'][T] extends { Row: infer R } ? R : never

export type TablesInsert<
  T extends keyof Database['public']['Tables'],
> = Database['public']['Tables'][T] extends { Insert: infer I } ? I : never

export type TablesUpdate<
  T extends keyof Database['public']['Tables'],
> = Database['public']['Tables'][T] extends { Update: infer U } ? U : never
