/**
 * Hand-written minimal database types for supabase-js v2.
 *
 * Coverage grows module by module; every table below is verified against the
 * live project (columns + nullability + checks + FKs queried via MCP —
 * latest 2026-11-17, wave 2: tasks family, clients family, finance family). Keep this canonical generated shape — EVERY table has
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
      task_comments: {
        Row: {
          id: string
          organization_id: string
          task_id: string
          user_id: string | null
          content: string
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          task_id: string
          user_id?: string | null
          content: string
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          task_id?: string
          user_id?: string | null
          content?: string
          created_at?: string
        }
        Relationships: []
      }
      task_checklists: {
        Row: {
          id: string
          organization_id: string
          task_id: string
          title: string
          sort_order: number | null
        }
        Insert: {
          id?: string
          organization_id: string
          task_id: string
          title: string
          sort_order?: number | null
        }
        Update: {
          id?: string
          organization_id?: string
          task_id?: string
          title?: string
          sort_order?: number | null
        }
        Relationships: []
      }
      task_checklist_items: {
        Row: {
          id: string
          organization_id: string
          checklist_id: string
          title: string
          is_completed: boolean
          completed_by: string | null
          completed_at: string | null
          sort_order: number | null
        }
        Insert: {
          id?: string
          organization_id: string
          checklist_id: string
          title: string
          is_completed?: boolean
          completed_by?: string | null
          completed_at?: string | null
          sort_order?: number | null
        }
        Update: {
          id?: string
          organization_id?: string
          checklist_id?: string
          title?: string
          is_completed?: boolean
          completed_by?: string | null
          completed_at?: string | null
          sort_order?: number | null
        }
        Relationships: []
      }
      task_dependencies: {
        Row: {
          id: string
          organization_id: string
          task_id: string
          depends_on_task_id: string
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          task_id: string
          depends_on_task_id: string
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          task_id?: string
          depends_on_task_id?: string
          created_at?: string
        }
        Relationships: []
      }
      task_activity: {
        Row: {
          id: string
          organization_id: string
          task_id: string
          actor_id: string | null
          event_type: string
          old_value: Json | null
          new_value: Json | null
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          task_id: string
          actor_id?: string | null
          event_type: string
          old_value?: Json | null
          new_value?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          task_id?: string
          actor_id?: string | null
          event_type?: string
          old_value?: Json | null
          new_value?: Json | null
          created_at?: string
        }
        Relationships: []
      }
      client_contacts: {
        Row: {
          id: string
          organization_id: string
          client_id: string
          name: string
          email: string | null
          phone: string | null
          designation: string | null
          is_primary: boolean | null
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          client_id: string
          name: string
          email?: string | null
          phone?: string | null
          designation?: string | null
          is_primary?: boolean | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          client_id?: string
          name?: string
          email?: string | null
          phone?: string | null
          designation?: string | null
          is_primary?: boolean | null
          created_at?: string
        }
        Relationships: []
      }
      client_notes: {
        Row: {
          id: string
          organization_id: string
          client_id: string
          content: string
          created_by: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          client_id: string
          content: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          client_id?: string
          content?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      client_rates: {
        Row: {
          id: string
          organization_id: string
          client_id: string
          service_name: string
          amount: string
          currency: string
          pricing_unit: string
          effective_from: string
          effective_until: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          client_id: string
          service_name: string
          amount: string
          currency?: string
          pricing_unit?: string
          effective_from?: string
          effective_until?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          client_id?: string
          service_name?: string
          amount?: string
          currency?: string
          pricing_unit?: string
          effective_from?: string
          effective_until?: string | null
          created_at?: string
        }
        Relationships: []
      }
      client_shared_items: {
        Row: {
          id: string
          organization_id: string
          client_id: string
          title: string
          description: string | null
          information_type: string | null
          current_version: string | null
          status: string
          created_by: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          client_id: string
          title: string
          description?: string | null
          information_type?: string | null
          current_version?: string | null
          status?: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          client_id?: string
          title?: string
          description?: string | null
          information_type?: string | null
          current_version?: string | null
          status?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      client_share_events: {
        Row: {
          id: string
          organization_id: string
          shared_item_id: string
          channel: string | null
          version_shared: string | null
          notes: string | null
          shared_by: string | null
          shared_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          shared_item_id: string
          channel?: string | null
          version_shared?: string | null
          notes?: string | null
          shared_by?: string | null
          shared_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          shared_item_id?: string
          channel?: string | null
          version_shared?: string | null
          notes?: string | null
          shared_by?: string | null
          shared_at?: string
        }
        Relationships: []
      }
      client_share_recipients: {
        Row: {
          id: string
          organization_id: string
          share_event_id: string
          contact_name: string | null
          contact_email: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          share_event_id: string
          contact_name?: string | null
          contact_email?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          share_event_id?: string
          contact_name?: string | null
          contact_email?: string | null
        }
        Relationships: []
      }
      client_status_history: {
        Row: {
          id: string
          organization_id: string
          client_id: string
          old_status: string | null
          new_status: string
          changed_by: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          client_id: string
          old_status?: string | null
          new_status: string
          changed_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          client_id?: string
          old_status?: string | null
          new_status?: string
          changed_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      financial_accounts: {
        Row: {
          id: string
          organization_id: string
          name: string
          account_type: string
          currency: string
          opening_balance: string
          current_balance: string
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          name: string
          account_type: string
          currency?: string
          opening_balance?: string
          current_balance?: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          name?: string
          account_type?: string
          currency?: string
          opening_balance?: string
          current_balance?: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      financial_categories: {
        Row: {
          id: string
          organization_id: string
          name: string
          category_type: string
          description: string | null
          parent_category_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          name: string
          category_type: string
          description?: string | null
          parent_category_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          name?: string
          category_type?: string
          description?: string | null
          parent_category_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      invoices: {
        Row: {
          id: string
          organization_id: string
          client_id: string
          invoice_number: string
          issue_date: string
          due_date: string | null
          currency: string
          subtotal: string
          tax_amount: string
          discount_amount: string
          total_amount: string
          status: string
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          client_id: string
          invoice_number: string
          issue_date?: string
          due_date?: string | null
          currency?: string
          subtotal?: string
          tax_amount?: string
          discount_amount?: string
          total_amount?: string
          status?: string
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          client_id?: string
          invoice_number?: string
          issue_date?: string
          due_date?: string | null
          currency?: string
          subtotal?: string
          tax_amount?: string
          discount_amount?: string
          total_amount?: string
          status?: string
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      invoice_items: {
        Row: {
          id: string
          organization_id: string
          invoice_id: string
          description: string
          quantity: string
          unit_price: string
          amount: string
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          invoice_id: string
          description: string
          quantity?: string
          unit_price?: string
          amount?: string
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          invoice_id?: string
          description?: string
          quantity?: string
          unit_price?: string
          amount?: string
          created_at?: string
        }
        Relationships: []
      }
      editor_payables: {
        Row: {
          id: string
          organization_id: string
          editor_id: string
          project_id: string | null
          description: string | null
          amount: string
          currency: string
          due_date: string | null
          status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          editor_id: string
          project_id?: string | null
          description?: string | null
          amount: string
          currency?: string
          due_date?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          editor_id?: string
          project_id?: string | null
          description?: string | null
          amount?: string
          currency?: string
          due_date?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      payment_allocations: {
        Row: {
          id: string
          organization_id: string
          payment_id: string
          invoice_id: string | null
          editor_payable_id: string | null
          amount: string
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          payment_id: string
          invoice_id?: string | null
          editor_payable_id?: string | null
          amount: string
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          payment_id?: string
          invoice_id?: string | null
          editor_payable_id?: string | null
          amount?: string
          created_at?: string
        }
        Relationships: []
      }
      company_expenses: {
        Row: {
          id: string
          organization_id: string
          category_id: string | null
          payment_id: string | null
          account_id: string | null
          description: string
          amount: string
          currency: string
          expense_date: string
          status: string
          receipt_storage_path: string | null
          notes: string | null
          recorded_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          category_id?: string | null
          payment_id?: string | null
          account_id?: string | null
          description: string
          amount: string
          currency?: string
          expense_date?: string
          status?: string
          receipt_storage_path?: string | null
          notes?: string | null
          recorded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          category_id?: string | null
          payment_id?: string | null
          account_id?: string | null
          description?: string
          amount?: string
          currency?: string
          expense_date?: string
          status?: string
          receipt_storage_path?: string | null
          notes?: string | null
          recorded_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      founder_transactions: {
        Row: {
          id: string
          organization_id: string
          founder_id: string
          payment_id: string | null
          account_id: string | null
          transaction_type: string
          amount: string
          currency: string
          transaction_date: string
          description: string | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          founder_id: string
          payment_id?: string | null
          account_id?: string | null
          transaction_type: string
          amount: string
          currency?: string
          transaction_date?: string
          description?: string | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          founder_id?: string
          payment_id?: string | null
          account_id?: string | null
          transaction_type?: string
          amount?: string
          currency?: string
          transaction_date?: string
          description?: string | null
          notes?: string | null
          created_at?: string
        }
        Relationships: []
      }
      money_goal_contributions: {
        Row: {
          id: string
          organization_id: string
          goal_id: string
          amount: string
          currency: string
          contribution_date: string
          payment_id: string | null
          notes: string | null
          created_by: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          goal_id: string
          amount: string
          currency?: string
          contribution_date?: string
          payment_id?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          goal_id?: string
          amount?: string
          currency?: string
          contribution_date?: string
          payment_id?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      money_goal_milestones: {
        Row: {
          id: string
          organization_id: string
          goal_id: string
          title: string
          target_amount: string | null
          target_date: string | null
          completed_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          goal_id: string
          title: string
          target_amount?: string | null
          target_date?: string | null
          completed_at?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          goal_id?: string
          title?: string
          target_amount?: string | null
          target_date?: string | null
          completed_at?: string | null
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
      /**
       * Wave 2 (migration `wave2_money_rpcs`, 2026-11-17). All invoker-rights —
       * RLS applies. Month functions take any date; the month is normalized to
       * its first day in SQL (org-local semantics per payment_date). Write RPCs
       * are atomic (insert + balance delta in one transaction) and RAISE on
       * invalid input — map PostgrestError.message to user-facing form errors.
       */
      get_money_summary_for_month: {
        Args: { p_organization_id: string; p_month: string }
        Returns: {
          income_received: string
          expenses_paid: string
          profit: string
        }[]
      }
      get_month_income_series: {
        Args: { p_organization_id: string; p_month: string }
        Returns: {
          day: string
          income: string
          cumulative: string
        }[]
      }
      get_cash_balances: {
        Args: { p_organization_id: string }
        Returns: {
          currency: string
          balance: string
        }[]
      }
      get_org_receivables: {
        Args: { p_organization_id: string }
        Returns: {
          currency: string
          invoiced_open: string
          allocated_received: string
          receivables: string
        }[]
      }
      get_client_money_summary: {
        Args: { p_organization_id: string; p_client_id: string }
        Returns: {
          currency: string
          invoiced_open: string
          allocated_received: string
          outstanding: string
        }[]
      }
      get_editor_payables_outstanding: {
        Args: { p_organization_id: string }
        Returns: {
          currency: string
          pending_amount: string
          partially_paid_amount: string
        }[]
      }
      /** Returns the inserted payment_records row (single object, not an array). */
      record_payment: {
        Args: {
          p_organization_id: string
          p_payment_type: string
          p_amount: string
          p_payment_date?: string
          p_account_id?: string | null
          p_currency?: string
          p_payment_method?: string | null
          p_transaction_reference?: string | null
          p_status?: string
          p_description?: string | null
          p_notes?: string | null
          p_recorded_by?: string | null
        }
        Returns: Database['public']['Tables']['payment_records']['Row']
      }
      /** Correct entry: compensating refunded row + inverse balance delta. */
      reverse_payment: {
        Args: { p_organization_id: string; p_payment_id: string; p_actor_id?: string | null }
        Returns: Database['public']['Tables']['payment_records']['Row']
      }
      /** Pending rows only: mark completed (applies delta) or failed. */
      set_payment_status: {
        Args: {
          p_organization_id: string
          p_payment_id: string
          p_new_status: string
          p_actor_id?: string | null
        }
        Returns: Database['public']['Tables']['payment_records']['Row']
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
