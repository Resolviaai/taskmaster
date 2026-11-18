/**
 * Complete TypeScript database schema for supabase-js v2.
 *
 * Verified against:
 * - docs/db/TABLES.md (all 74 base public tables)
 * - supabase/migrations/0004_notifications_availability.sql (+3 tables)
 * - supabase/migrations/0005_ai_priority_and_finance_rpcs.sql (+1 additive
 *   table `task_priority_overrides`, optional additive columns on `tasks`,
 *   and atomic Finance RPCs — services gracefully degrade if 0005 is not yet
 *   applied on live Supabase).
 *
 * Conventions:
 * - Every table uses the canonical Row / Insert / Update / Relationships shape
 *   so postgrest-js generic resolution never collapses to `never`.
 * - Every PostgreSQL NUMERIC column is typed as `string` (never `number`) to
 *   prevent floating-point corruption on monetary values.
 * - Status/priority/type columns are `string` + DB CHECK constraints (see
 *   `src/schemas/enums.ts` for runtime Zod validation and UI metadata).
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      /* ================================================================== */
      /* Core / Tenancy / Identity                                          */
      /* ================================================================== */
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          timezone: string;
          default_currency: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          timezone?: string;
          default_currency?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          timezone?: string;
          default_currency?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          email: string | null;
          avatar_url: string | null;
          phone: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      organization_members: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: string;
          status: string;
          joined_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role?: string;
          status?: string;
          joined_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          role?: string;
          status?: string;
          joined_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'organization_members_organization_id_fkey';
            columns: ['organization_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };

      /* ================================================================== */
      /* Tasks                                                              */
      /* ================================================================== */
      tasks: {
        Row: {
          id: string;
          organization_id: string;
          title: string;
          description: string | null;
          status: string;
          priority: string;
          task_type: string;
          start_at: string | null;
          due_at: string | null;
          completed_at: string | null;
          estimated_minutes: number | null;
          sort_order: number;
          parent_task_id: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          /** Additive nullable columns from migration 0005 (optional until applied). */
          client_id?: string | null;
          project_id?: string | null;
          ai_priority_level?: string | null;
          ai_priority_score?: number | null;
          ai_reasoning?: string | null;
          ai_confidence?: string | null;
          escalation_state?: string | null;
          last_acted_at?: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          title: string;
          description?: string | null;
          status?: string;
          priority?: string;
          task_type?: string;
          start_at?: string | null;
          due_at?: string | null;
          completed_at?: string | null;
          estimated_minutes?: number | null;
          sort_order?: number;
          parent_task_id?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          client_id?: string | null;
          project_id?: string | null;
          ai_priority_level?: string | null;
          ai_priority_score?: number | null;
          ai_reasoning?: string | null;
          ai_confidence?: string | null;
          escalation_state?: string | null;
          last_acted_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          title?: string;
          description?: string | null;
          status?: string;
          priority?: string;
          task_type?: string;
          start_at?: string | null;
          due_at?: string | null;
          completed_at?: string | null;
          estimated_minutes?: number | null;
          sort_order?: number;
          parent_task_id?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          client_id?: string | null;
          project_id?: string | null;
          ai_priority_level?: string | null;
          ai_priority_score?: number | null;
          ai_reasoning?: string | null;
          ai_confidence?: string | null;
          escalation_state?: string | null;
          last_acted_at?: string | null;
        };
        Relationships: [];
      };

      task_assignees: {
        Row: {
          id: string;
          organization_id: string;
          task_id: string;
          user_id: string;
          assigned_by: string | null;
          assigned_at: string | null;
          removed_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          task_id: string;
          user_id: string;
          assigned_by?: string | null;
          assigned_at?: string | null;
          removed_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          task_id?: string;
          user_id?: string;
          assigned_by?: string | null;
          assigned_at?: string | null;
          removed_at?: string | null;
        };
        Relationships: [];
      };

      task_comments: {
        Row: {
          id: string;
          organization_id: string;
          task_id: string;
          user_id: string | null;
          content: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          task_id: string;
          user_id?: string | null;
          content: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          task_id?: string;
          user_id?: string | null;
          content?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };

      task_checklists: {
        Row: {
          id: string;
          organization_id: string;
          task_id: string;
          title: string;
          sort_order: number | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          task_id: string;
          title: string;
          sort_order?: number | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          task_id?: string;
          title?: string;
          sort_order?: number | null;
        };
        Relationships: [];
      };

      task_checklist_items: {
        Row: {
          id: string;
          organization_id: string;
          checklist_id: string;
          title: string;
          is_completed: boolean;
          completed_by: string | null;
          completed_at: string | null;
          sort_order: number | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          checklist_id: string;
          title: string;
          is_completed?: boolean;
          completed_by?: string | null;
          completed_at?: string | null;
          sort_order?: number | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          checklist_id?: string;
          title?: string;
          is_completed?: boolean;
          completed_by?: string | null;
          completed_at?: string | null;
          sort_order?: number | null;
        };
        Relationships: [];
      };

      task_dependencies: {
        Row: {
          id: string;
          organization_id: string;
          task_id: string;
          depends_on_task_id: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          task_id: string;
          depends_on_task_id: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          task_id?: string;
          depends_on_task_id?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };

      task_activity: {
        Row: {
          id: string;
          organization_id: string;
          task_id: string;
          actor_id: string | null;
          event_type: string;
          old_value: Json | null;
          new_value: Json | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          task_id: string;
          actor_id?: string | null;
          event_type: string;
          old_value?: Json | null;
          new_value?: Json | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          task_id?: string;
          actor_id?: string | null;
          event_type?: string;
          old_value?: Json | null;
          new_value?: Json | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      /** Additive audit table from migration 0005 (fallback: task_activity). */
      task_priority_overrides: {
        Row: {
          id: string;
          organization_id: string;
          task_id: string;
          ai_priority_level: string;
          ai_priority_score: number;
          ai_suggested_priority: string;
          founder_priority: string;
          reason: string | null;
          overridden_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          task_id: string;
          ai_priority_level: string;
          ai_priority_score: number;
          ai_suggested_priority: string;
          founder_priority: string;
          reason?: string | null;
          overridden_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          task_id?: string;
          ai_priority_level?: string;
          ai_priority_score?: number;
          ai_suggested_priority?: string;
          founder_priority?: string;
          reason?: string | null;
          overridden_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Shared Inbox                                                       */
      /* ================================================================== */
      inbox_items: {
        Row: {
          id: string;
          organization_id: string;
          title: string;
          content: string | null;
          source_type: string;
          source_url: string | null;
          sender: string | null;
          status: string;
          priority: string | null;
          received_at: string | null;
          assigned_to: string | null;
          created_by: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          title: string;
          content?: string | null;
          source_type?: string;
          source_url?: string | null;
          sender?: string | null;
          status?: string;
          priority?: string | null;
          received_at?: string | null;
          assigned_to?: string | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          title?: string;
          content?: string | null;
          source_type?: string;
          source_url?: string | null;
          sender?: string | null;
          status?: string;
          priority?: string | null;
          received_at?: string | null;
          assigned_to?: string | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };

      inbox_conversions: {
        Row: {
          id: string;
          organization_id: string;
          inbox_item_id: string;
          task_id: string | null;
          resource_id: string | null;
          converted_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          inbox_item_id: string;
          task_id?: string | null;
          resource_id?: string | null;
          converted_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          inbox_item_id?: string;
          task_id?: string | null;
          resource_id?: string | null;
          converted_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Saved Links & Resources                                            */
      /* ================================================================== */
      resources: {
        Row: {
          id: string;
          organization_id: string;
          title: string;
          url: string | null;
          description: string | null;
          resource_type: string;
          notes: string | null;
          is_favorite: boolean | null;
          created_by: string | null;
          created_at: string | null;
          updated_at: string | null;
          archived_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          title: string;
          url?: string | null;
          description?: string | null;
          resource_type?: string;
          notes?: string | null;
          is_favorite?: boolean | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
          archived_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          title?: string;
          url?: string | null;
          description?: string | null;
          resource_type?: string;
          notes?: string | null;
          is_favorite?: boolean | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
          archived_at?: string | null;
        };
        Relationships: [];
      };

      resource_categories: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
        };
        Relationships: [];
      };

      resource_category_assignments: {
        Row: {
          id: string;
          organization_id: string;
          resource_id: string;
          category_id: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          resource_id: string;
          category_id: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          resource_id?: string;
          category_id?: string;
        };
        Relationships: [];
      };

      resource_collections: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          description: string | null;
          created_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          description?: string | null;
          created_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          description?: string | null;
          created_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      resource_collection_items: {
        Row: {
          id: string;
          organization_id: string;
          collection_id: string;
          resource_id: string;
          added_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          collection_id: string;
          resource_id: string;
          added_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          collection_id?: string;
          resource_id?: string;
          added_at?: string | null;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Voice Notes                                                        */
      /* ================================================================== */
      voice_notes: {
        Row: {
          id: string;
          organization_id: string;
          title: string | null;
          description: string | null;
          storage_path: string | null;
          file_name: string | null;
          file_type: string | null;
          file_size: number | null;
          /** NUMERIC in Postgres — string for precision safety. */
          duration_seconds: string | null;
          status: string;
          recorded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          title?: string | null;
          description?: string | null;
          storage_path?: string | null;
          file_name?: string | null;
          file_type?: string | null;
          file_size?: number | null;
          duration_seconds?: string | null;
          status?: string;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          title?: string | null;
          description?: string | null;
          storage_path?: string | null;
          file_name?: string | null;
          file_type?: string | null;
          file_size?: number | null;
          duration_seconds?: string | null;
          status?: string;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      voice_note_transcripts: {
        Row: {
          id: string;
          organization_id: string;
          voice_note_id: string;
          transcript_text: string | null;
          language: string | null;
          transcription_provider: string | null;
          status: string;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          voice_note_id: string;
          transcript_text?: string | null;
          language?: string | null;
          transcription_provider?: string | null;
          status?: string;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          voice_note_id?: string;
          transcript_text?: string | null;
          language?: string | null;
          transcription_provider?: string | null;
          status?: string;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      voice_note_listeners: {
        Row: {
          id: string;
          organization_id: string;
          voice_note_id: string;
          user_id: string;
          listened_at: string | null;
          completed: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          voice_note_id: string;
          user_id: string;
          listened_at?: string | null;
          completed?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          voice_note_id?: string;
          user_id?: string;
          listened_at?: string | null;
          completed?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Workflows (Templates vs Runs — strictly separate tables)           */
      /* ================================================================== */
      workflow_templates: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          description: string | null;
          category: string | null;
          status: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          description?: string | null;
          category?: string | null;
          status?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          description?: string | null;
          category?: string | null;
          status?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      workflow_template_versions: {
        Row: {
          id: string;
          organization_id: string;
          template_id: string;
          version_number: number;
          description: string | null;
          is_published: boolean;
          published_at: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          template_id: string;
          version_number?: number;
          description?: string | null;
          is_published?: boolean;
          published_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          template_id?: string;
          version_number?: number;
          description?: string | null;
          is_published?: boolean;
          published_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };

      workflow_stages: {
        Row: {
          id: string;
          organization_id: string;
          template_version_id: string;
          name: string;
          description: string | null;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          template_version_id: string;
          name: string;
          description?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          template_version_id?: string;
          name?: string;
          description?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };

      workflow_stage_tasks: {
        Row: {
          id: string;
          organization_id: string;
          stage_id: string;
          title: string;
          description: string | null;
          default_priority: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          stage_id: string;
          title: string;
          description?: string | null;
          default_priority?: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          stage_id?: string;
          title?: string;
          description?: string | null;
          default_priority?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };

      workflow_runs: {
        Row: {
          id: string;
          organization_id: string;
          template_id: string;
          template_version_id: string;
          name: string;
          description: string | null;
          status: string;
          started_at: string | null;
          completed_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          template_id: string;
          template_version_id: string;
          name: string;
          description?: string | null;
          status?: string;
          started_at?: string | null;
          completed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          template_id?: string;
          template_version_id?: string;
          name?: string;
          description?: string | null;
          status?: string;
          started_at?: string | null;
          completed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      workflow_run_stages: {
        Row: {
          id: string;
          organization_id: string;
          workflow_run_id: string;
          source_stage_id: string | null;
          name: string;
          description: string | null;
          sort_order: number;
          status: string;
          started_at: string | null;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          workflow_run_id: string;
          source_stage_id?: string | null;
          name: string;
          description?: string | null;
          sort_order?: number;
          status?: string;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          workflow_run_id?: string;
          source_stage_id?: string | null;
          name?: string;
          description?: string | null;
          sort_order?: number;
          status?: string;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      workflow_run_tasks: {
        Row: {
          id: string;
          organization_id: string;
          workflow_run_id: string;
          workflow_run_stage_id: string;
          source_task_id: string | null;
          title: string;
          description: string | null;
          priority: string;
          status: string;
          sort_order: number;
          assigned_to: string | null;
          due_date: string | null;
          started_at: string | null;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          workflow_run_id: string;
          workflow_run_stage_id: string;
          source_task_id?: string | null;
          title: string;
          description?: string | null;
          priority?: string;
          status?: string;
          sort_order?: number;
          assigned_to?: string | null;
          due_date?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          workflow_run_id?: string;
          workflow_run_stage_id?: string;
          source_task_id?: string | null;
          title?: string;
          description?: string | null;
          priority?: string;
          status?: string;
          sort_order?: number;
          assigned_to?: string | null;
          due_date?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      workflow_run_events: {
        Row: {
          id: string;
          organization_id: string;
          workflow_run_id: string;
          event_type: string;
          description: string | null;
          payload: Json;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          workflow_run_id: string;
          event_type: string;
          description?: string | null;
          payload?: Json;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          workflow_run_id?: string;
          event_type?: string;
          description?: string | null;
          payload?: Json;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Clients CRM & Info-Sharing Tracker                                 */
      /* ================================================================== */
      clients: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          company_name: string | null;
          email: string | null;
          phone: string | null;
          country: string | null;
          timezone: string | null;
          industry: string | null;
          source: string | null;
          status: string;
          payment_terms: string | null;
          internal_notes: string | null;
          created_by: string | null;
          created_at: string | null;
          updated_at: string | null;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          company_name?: string | null;
          email?: string | null;
          phone?: string | null;
          country?: string | null;
          timezone?: string | null;
          industry?: string | null;
          source?: string | null;
          status?: string;
          payment_terms?: string | null;
          internal_notes?: string | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          company_name?: string | null;
          email?: string | null;
          phone?: string | null;
          country?: string | null;
          timezone?: string | null;
          industry?: string | null;
          source?: string | null;
          status?: string;
          payment_terms?: string | null;
          internal_notes?: string | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };

      client_contacts: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string;
          name: string;
          email: string | null;
          phone: string | null;
          designation: string | null;
          is_primary: boolean | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id: string;
          name: string;
          email?: string | null;
          phone?: string | null;
          designation?: string | null;
          is_primary?: boolean | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_id?: string;
          name?: string;
          email?: string | null;
          phone?: string | null;
          designation?: string | null;
          is_primary?: boolean | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      client_notes: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string;
          content: string;
          created_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id: string;
          content: string;
          created_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_id?: string;
          content?: string;
          created_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      client_rates: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string;
          service_name: string;
          /** NUMERIC in Postgres — string only. */
          amount: string;
          currency: string;
          pricing_unit: string;
          effective_from: string;
          effective_until: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id: string;
          service_name: string;
          amount: string;
          currency?: string;
          pricing_unit?: string;
          effective_from?: string;
          effective_until?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_id?: string;
          service_name?: string;
          amount?: string;
          currency?: string;
          pricing_unit?: string;
          effective_from?: string;
          effective_until?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      client_status_history: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string;
          old_status: string | null;
          new_status: string;
          changed_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id: string;
          old_status?: string | null;
          new_status: string;
          changed_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_id?: string;
          old_status?: string | null;
          new_status?: string;
          changed_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      client_shared_items: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string;
          title: string;
          description: string | null;
          information_type: string | null;
          current_version: string | null;
          status: string;
          created_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id: string;
          title: string;
          description?: string | null;
          information_type?: string | null;
          current_version?: string | null;
          status?: string;
          created_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_id?: string;
          title?: string;
          description?: string | null;
          information_type?: string | null;
          current_version?: string | null;
          status?: string;
          created_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      client_share_events: {
        Row: {
          id: string;
          organization_id: string;
          shared_item_id: string;
          channel: string | null;
          version_shared: string | null;
          notes: string | null;
          shared_by: string | null;
          shared_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          shared_item_id: string;
          channel?: string | null;
          version_shared?: string | null;
          notes?: string | null;
          shared_by?: string | null;
          shared_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          shared_item_id?: string;
          channel?: string | null;
          version_shared?: string | null;
          notes?: string | null;
          shared_by?: string | null;
          shared_at?: string | null;
        };
        Relationships: [];
      };

      client_share_recipients: {
        Row: {
          id: string;
          organization_id: string;
          share_event_id: string;
          contact_name: string | null;
          contact_email: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          share_event_id: string;
          contact_name?: string | null;
          contact_email?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          share_event_id?: string;
          contact_name?: string | null;
          contact_email?: string | null;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Projects                                                           */
      /* ================================================================== */
      projects: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string | null;
          name: string;
          description: string | null;
          status: string;
          priority: string;
          start_date: string | null;
          due_date: string | null;
          completed_at: string | null;
          created_by: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id?: string | null;
          name: string;
          description?: string | null;
          status?: string;
          priority?: string;
          start_date?: string | null;
          due_date?: string | null;
          completed_at?: string | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_id?: string | null;
          name?: string;
          description?: string | null;
          status?: string;
          priority?: string;
          start_date?: string | null;
          due_date?: string | null;
          completed_at?: string | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };

      project_members: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          user_id: string;
          assigned_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          user_id: string;
          assigned_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          user_id?: string;
          assigned_at?: string | null;
        };
        Relationships: [];
      };

      project_milestones: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          title: string;
          description: string | null;
          due_date: string | null;
          status: string | null;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          title: string;
          description?: string | null;
          due_date?: string | null;
          status?: string | null;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          title?: string;
          description?: string | null;
          due_date?: string | null;
          status?: string | null;
          completed_at?: string | null;
        };
        Relationships: [];
      };

      project_deliverables: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          title: string;
          description: string | null;
          status: string | null;
          due_at: string | null;
          delivered_at: string | null;
          storage_path: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          title: string;
          description?: string | null;
          status?: string | null;
          due_at?: string | null;
          delivered_at?: string | null;
          storage_path?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          title?: string;
          description?: string | null;
          status?: string | null;
          due_at?: string | null;
          delivered_at?: string | null;
          storage_path?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      project_updates: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          content: string;
          created_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          content: string;
          created_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          content?: string;
          created_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      project_status_history: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          old_status: string | null;
          new_status: string;
          changed_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          old_status?: string | null;
          new_status: string;
          changed_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          old_status?: string | null;
          new_status?: string;
          changed_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Editors & Editor Payables                                          */
      /* ================================================================== */
      editors: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          email: string | null;
          phone: string | null;
          status: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          email?: string | null;
          phone?: string | null;
          status?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          email?: string | null;
          phone?: string | null;
          status?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      editor_payables: {
        Row: {
          id: string;
          organization_id: string;
          editor_id: string;
          project_id: string | null;
          description: string | null;
          /** NUMERIC in Postgres — string only. */
          amount: string;
          currency: string;
          due_date: string | null;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          editor_id: string;
          project_id?: string | null;
          description?: string | null;
          amount: string;
          currency?: string;
          due_date?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          editor_id?: string;
          project_id?: string | null;
          description?: string | null;
          amount?: string;
          currency?: string;
          due_date?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Finance                                                            */
      /* ================================================================== */
      financial_accounts: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          account_type: string;
          currency: string;
          /** NUMERIC in Postgres — string only. */
          opening_balance: string;
          /** NUMERIC in Postgres — string only. */
          current_balance: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          account_type: string;
          currency?: string;
          opening_balance?: string;
          current_balance?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          account_type?: string;
          currency?: string;
          opening_balance?: string;
          current_balance?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      financial_categories: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          category_type: string;
          description: string | null;
          parent_category_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          category_type: string;
          description?: string | null;
          parent_category_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          category_type?: string;
          description?: string | null;
          parent_category_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };

      invoices: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string;
          invoice_number: string;
          issue_date: string;
          due_date: string | null;
          currency: string;
          /** NUMERIC in Postgres — string only. */
          subtotal: string;
          /** NUMERIC in Postgres — string only. */
          tax_amount: string;
          /** NUMERIC in Postgres — string only. */
          discount_amount: string;
          /** NUMERIC in Postgres — string only. */
          total_amount: string;
          status: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id: string;
          invoice_number: string;
          issue_date?: string;
          due_date?: string | null;
          currency?: string;
          subtotal?: string;
          tax_amount?: string;
          discount_amount?: string;
          total_amount?: string;
          status?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_id?: string;
          invoice_number?: string;
          issue_date?: string;
          due_date?: string | null;
          currency?: string;
          subtotal?: string;
          tax_amount?: string;
          discount_amount?: string;
          total_amount?: string;
          status?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      invoice_items: {
        Row: {
          id: string;
          organization_id: string;
          invoice_id: string;
          description: string;
          /** NUMERIC in Postgres — string only. */
          quantity: string;
          /** NUMERIC in Postgres — string only. */
          unit_price: string;
          /** NUMERIC in Postgres — string only. */
          amount: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          invoice_id: string;
          description: string;
          quantity?: string;
          unit_price?: string;
          amount?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          invoice_id?: string;
          description?: string;
          quantity?: string;
          unit_price?: string;
          amount?: string;
          created_at?: string;
        };
        Relationships: [];
      };

      payment_records: {
        Row: {
          id: string;
          organization_id: string;
          account_id: string | null;
          payment_type: string;
          /** NUMERIC in Postgres — string only. */
          amount: string;
          currency: string;
          payment_date: string;
          payment_method: string | null;
          transaction_reference: string | null;
          status: string;
          description: string | null;
          notes: string | null;
          recorded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          account_id?: string | null;
          payment_type: string;
          amount: string;
          currency?: string;
          payment_date?: string;
          payment_method?: string | null;
          transaction_reference?: string | null;
          status?: string;
          description?: string | null;
          notes?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          account_id?: string | null;
          payment_type?: string;
          amount?: string;
          currency?: string;
          payment_date?: string;
          payment_method?: string | null;
          transaction_reference?: string | null;
          status?: string;
          description?: string | null;
          notes?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      payment_allocations: {
        Row: {
          id: string;
          organization_id: string;
          payment_id: string;
          invoice_id: string | null;
          editor_payable_id: string | null;
          /** NUMERIC in Postgres — string only. */
          amount: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          payment_id: string;
          invoice_id?: string | null;
          editor_payable_id?: string | null;
          amount: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          payment_id?: string;
          invoice_id?: string | null;
          editor_payable_id?: string | null;
          amount?: string;
          created_at?: string;
        };
        Relationships: [];
      };

      company_expenses: {
        Row: {
          id: string;
          organization_id: string;
          category_id: string | null;
          payment_id: string | null;
          account_id: string | null;
          description: string;
          /** NUMERIC in Postgres — string only. */
          amount: string;
          currency: string;
          expense_date: string;
          status: string;
          receipt_storage_path: string | null;
          notes: string | null;
          recorded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          category_id?: string | null;
          payment_id?: string | null;
          account_id?: string | null;
          description: string;
          amount: string;
          currency?: string;
          expense_date?: string;
          status?: string;
          receipt_storage_path?: string | null;
          notes?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          category_id?: string | null;
          payment_id?: string | null;
          account_id?: string | null;
          description?: string;
          amount?: string;
          currency?: string;
          expense_date?: string;
          status?: string;
          receipt_storage_path?: string | null;
          notes?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      founder_transactions: {
        Row: {
          id: string;
          organization_id: string;
          founder_id: string;
          payment_id: string | null;
          account_id: string | null;
          transaction_type: string;
          /** NUMERIC in Postgres — string only. */
          amount: string;
          currency: string;
          transaction_date: string;
          description: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          founder_id: string;
          payment_id?: string | null;
          account_id?: string | null;
          transaction_type: string;
          amount: string;
          currency?: string;
          transaction_date?: string;
          description?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          founder_id?: string;
          payment_id?: string | null;
          account_id?: string | null;
          transaction_type?: string;
          amount?: string;
          currency?: string;
          transaction_date?: string;
          description?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };

      journal_entries: {
        Row: {
          id: string;
          organization_id: string;
          entry_number: number;
          entry_date: string;
          description: string | null;
          status: string;
          posted_at: string | null;
          posted_by: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          entry_number?: number;
          entry_date?: string;
          description?: string | null;
          status?: string;
          posted_at?: string | null;
          posted_by?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          entry_number?: number;
          entry_date?: string;
          description?: string | null;
          status?: string;
          posted_at?: string | null;
          posted_by?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      journal_lines: {
        Row: {
          id: string;
          organization_id: string;
          journal_entry_id: string;
          account_id: string;
          description: string | null;
          /** NUMERIC in Postgres — string only. */
          debit: string;
          /** NUMERIC in Postgres — string only. */
          credit: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          journal_entry_id: string;
          account_id: string;
          description?: string | null;
          debit?: string;
          credit?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          journal_entry_id?: string;
          account_id?: string;
          description?: string | null;
          debit?: string;
          credit?: string;
          created_at?: string;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Important Details Vault                                            */
      /* ================================================================== */
      vault_items: {
        Row: {
          id: string;
          organization_id: string;
          title: string;
          content: string | null;
          category: string | null;
          sensitivity: string;
          expires_at: string | null;
          created_by: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          title: string;
          content?: string | null;
          category?: string | null;
          sensitivity?: string;
          expires_at?: string | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          title?: string;
          content?: string | null;
          category?: string | null;
          sensitivity?: string;
          expires_at?: string | null;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };

      vault_versions: {
        Row: {
          id: string;
          organization_id: string;
          vault_item_id: string;
          content: string | null;
          version: number;
          changed_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          vault_item_id: string;
          content?: string | null;
          version: number;
          changed_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          vault_item_id?: string;
          content?: string | null;
          version?: number;
          changed_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      vault_access_logs: {
        Row: {
          id: string;
          organization_id: string;
          vault_item_id: string;
          user_id: string | null;
          action: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          vault_item_id: string;
          user_id?: string | null;
          action: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          vault_item_id?: string;
          user_id?: string | null;
          action?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Money Goals                                                        */
      /* ================================================================== */
      money_goals: {
        Row: {
          id: string;
          organization_id: string;
          title: string;
          description: string | null;
          /** NUMERIC in Postgres — string only. */
          target_amount: string;
          currency: string;
          goal_type: string;
          owner_id: string | null;
          start_date: string | null;
          target_date: string | null;
          status: string;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          title: string;
          description?: string | null;
          target_amount: string;
          currency?: string;
          goal_type?: string;
          owner_id?: string | null;
          start_date?: string | null;
          target_date?: string | null;
          status?: string;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          title?: string;
          description?: string | null;
          target_amount?: string;
          currency?: string;
          goal_type?: string;
          owner_id?: string | null;
          start_date?: string | null;
          target_date?: string | null;
          status?: string;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };

      money_goal_contributions: {
        Row: {
          id: string;
          organization_id: string;
          goal_id: string;
          /** NUMERIC in Postgres — string only. */
          amount: string;
          currency: string;
          contribution_date: string;
          payment_id: string | null;
          notes: string | null;
          created_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          goal_id: string;
          amount: string;
          currency?: string;
          contribution_date?: string;
          payment_id?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          goal_id?: string;
          amount?: string;
          currency?: string;
          contribution_date?: string;
          payment_id?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      money_goal_milestones: {
        Row: {
          id: string;
          organization_id: string;
          goal_id: string;
          title: string;
          /** NUMERIC in Postgres — string only. */
          target_amount: string | null;
          target_date: string | null;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          goal_id: string;
          title: string;
          target_amount?: string | null;
          target_date?: string | null;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          goal_id?: string;
          title?: string;
          target_amount?: string | null;
          target_date?: string | null;
          completed_at?: string | null;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Team                                                               */
      /* ================================================================== */
      teams: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          description: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          description?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
          description?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      team_members: {
        Row: {
          id: string;
          organization_id: string;
          team_id: string;
          user_id: string;
          joined_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          team_id: string;
          user_id: string;
          joined_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          team_id?: string;
          user_id?: string;
          joined_at?: string | null;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Notifications & Availability (0004_notifications_availability.sql) */
      /* ================================================================== */
      notifications: {
        Row: {
          id: string;
          organization_id: string;
          recipient_user_id: string;
          type: string;
          title: string;
          body: string | null;
          entity_type: string | null;
          entity_id: string | null;
          priority: string;
          read_at: string | null;
          expires_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          recipient_user_id: string;
          type: string;
          title: string;
          body?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          priority?: string;
          read_at?: string | null;
          expires_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          recipient_user_id?: string;
          type?: string;
          title?: string;
          body?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          priority?: string;
          read_at?: string | null;
          expires_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };

      notification_preferences: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          task_updates: boolean;
          due_reminders: boolean;
          client_updates: boolean;
          payment_alerts: boolean;
          workflow_alerts: boolean;
          system_alerts: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          task_updates?: boolean;
          due_reminders?: boolean;
          client_updates?: boolean;
          payment_alerts?: boolean;
          workflow_alerts?: boolean;
          system_alerts?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          task_updates?: boolean;
          due_reminders?: boolean;
          client_updates?: boolean;
          payment_alerts?: boolean;
          workflow_alerts?: boolean;
          system_alerts?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      availability_entries: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          status: string;
          starts_at: string;
          ends_at: string;
          all_day: boolean;
          reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          status?: string;
          starts_at: string;
          ends_at: string;
          all_day?: boolean;
          reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          status?: string;
          starts_at?: string;
          ends_at?: string;
          all_day?: boolean;
          reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* Knowledge & SOP Library                                            */
      /* ================================================================== */
      knowledge_categories: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
        };
        Relationships: [];
      };

      knowledge_documents: {
        Row: {
          id: string;
          organization_id: string;
          category_id: string | null;
          title: string;
          description: string | null;
          content: string | null;
          status: string;
          created_by: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          category_id?: string | null;
          title: string;
          description?: string | null;
          content?: string | null;
          status?: string;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          category_id?: string | null;
          title?: string;
          description?: string | null;
          content?: string | null;
          status?: string;
          created_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };

      knowledge_document_versions: {
        Row: {
          id: string;
          organization_id: string;
          document_id: string;
          version: number;
          title: string;
          content: string | null;
          changed_by: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          document_id: string;
          version: number;
          title: string;
          content?: string | null;
          changed_by?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          document_id?: string;
          version?: number;
          title?: string;
          content?: string | null;
          changed_by?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      knowledge_tags: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          name?: string;
        };
        Relationships: [];
      };

      knowledge_tag_assignments: {
        Row: {
          id: string;
          organization_id: string;
          document_id: string;
          tag_id: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          document_id: string;
          tag_id: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          document_id?: string;
          tag_id?: string;
        };
        Relationships: [];
      };

      knowledge_comments: {
        Row: {
          id: string;
          organization_id: string;
          document_id: string;
          user_id: string | null;
          content: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          document_id: string;
          user_id?: string | null;
          content: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          document_id?: string;
          user_id?: string | null;
          content?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };

      /* ================================================================== */
      /* AI Assistant                                                       */
      /* ================================================================== */
      ai_conversations: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          title: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          title?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          title?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };

      ai_messages: {
        Row: {
          id: string;
          organization_id: string;
          conversation_id: string;
          role: string;
          content: string | null;
          metadata: Json;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          conversation_id: string;
          role: string;
          content?: string | null;
          metadata?: Json;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          conversation_id?: string;
          role?: string;
          content?: string | null;
          metadata?: Json;
          created_at?: string | null;
        };
        Relationships: [];
      };

      ai_tool_executions: {
        Row: {
          id: string;
          organization_id: string;
          conversation_id: string;
          tool_name: string;
          input_data: Json | null;
          output_data: Json | null;
          status: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          conversation_id: string;
          tool_name: string;
          input_data?: Json | null;
          output_data?: Json | null;
          status?: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          conversation_id?: string;
          tool_name?: string;
          input_data?: Json | null;
          output_data?: Json | null;
          status?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };

      ai_feedback: {
        Row: {
          id: string;
          organization_id: string;
          message_id: string;
          user_id: string | null;
          rating: number | null;
          feedback: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          message_id: string;
          user_id?: string | null;
          rating?: number | null;
          feedback?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          message_id?: string;
          user_id?: string | null;
          rating?: number | null;
          feedback?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      ai_usage_logs: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string | null;
          model: string | null;
          provider: string | null;
          input_tokens: number | null;
          output_tokens: number | null;
          /** NUMERIC in Postgres — string only. */
          cost: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id?: string | null;
          model?: string | null;
          provider?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          cost?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string | null;
          model?: string | null;
          provider?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          cost?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };

      ai_memory_items: {
        Row: {
          id: string;
          organization_id: string;
          content: string;
          memory_type: string | null;
          source: string | null;
          approved_by: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          content: string;
          memory_type?: string | null;
          source?: string | null;
          approved_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          content?: string;
          memory_type?: string | null;
          source?: string | null;
          approved_by?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      /**
       * Cash-basis month totals for the org (completed payment_records only;
       * income = client_payment + company_income, paid = company_expense +
       * editor_payment; profit = received − paid). NUMERIC values arrive as
       * strings — never sum or delta them in JS.
       */
      get_month_money_summary: {
        Args: { p_organization_id: string };
        Returns: {
          income_received: string;
          expenses_paid: string;
          profit: string;
        }[];
      };
      /**
       * The single active money goal (earliest non-null target date, then
       * oldest) with its contribution progress — computed in SQL.
       */
      get_active_money_goal: {
        Args: { p_organization_id: string };
        Returns: {
          id: string;
          title: string;
          target_amount: string;
          contributed_amount: string;
          progress_percent: number;
          currency: string;
          target_date: string | null;
        }[];
      };
      /**
       * Posts a balanced double-entry journal entry (>=2 lines, debits = credits,
       * total > 0). Authenticated founders only.
       */
      post_journal_entry: {
        Args: { p_entry_id: string };
        Returns: undefined;
      };
      /**
       * Additive RPC (migration 0005): inserts a payment_records row and
       * atomically applies the balance delta to financial_accounts when
       * status = 'completed' and account_id is set.
       */
      record_payment_with_balance: {
        Args: {
          p_organization_id: string;
          p_payment_type: string;
          p_amount: string;
          p_currency?: string;
          p_payment_date?: string;
          p_account_id?: string | null;
          p_payment_method?: string | null;
          p_transaction_reference?: string | null;
          p_status?: string;
          p_description?: string | null;
          p_notes?: string | null;
          p_balance_direction?: string | null;
        };
        Returns: {
          id: string;
          organization_id: string;
          account_id: string | null;
          payment_type: string;
          amount: string;
          currency: string;
          payment_date: string;
          status: string;
          description: string | null;
          created_at: string;
        }[];
      };
      /**
       * Additive RPC (migration 0005): reverses a completed payment record
       * (marks status = 'refunded', appends reversal reason, and reverses the
       * financial_accounts balance delta atomically — never deletes history).
       */
      reverse_payment_with_balance: {
        Args: {
          p_organization_id: string;
          p_payment_id: string;
          p_reason: string;
          p_balance_direction?: string | null;
        };
        Returns: {
          id: string;
          status: string;
          reversed_amount: string;
          account_id: string | null;
          new_account_balance: string | null;
        }[];
      };
      /**
       * Additive RPC (migration 0005): full monthly financial overview using
       * pure SQL NUMERIC aggregation (separates revenue, expenses, profit,
       * cash balance, receivables, and payables).
       */
      get_finance_month_overview: {
        Args: {
          p_organization_id: string;
          p_month_start?: string | null;
        };
        Returns: {
          month_start: string;
          month_end: string;
          income_received: string;
          company_expenses_paid: string;
          editor_payments_paid: string;
          total_expenses_paid: string;
          profit: string;
          total_cash_balance: string;
          outstanding_receivables: string;
          outstanding_payables: string;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type TableName = keyof Database['public']['Tables'];

export type Tables<T extends TableName> = Database['public']['Tables'][T] extends { Row: infer R }
  ? R
  : never;

export type TablesInsert<T extends TableName> = Database['public']['Tables'][T] extends {
  Insert: infer I;
}
  ? I
  : never;

export type TablesUpdate<T extends TableName> = Database['public']['Tables'][T] extends {
  Update: infer U;
}
  ? U
  : never;
