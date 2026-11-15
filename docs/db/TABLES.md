### public.organizations  (rows: 1, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `name` | text | NO |  |  |
| `slug` | text | NO |  |  |
| `timezone` | text | NO | 'Asia/Kolkata'::text |  |
| `default_currency` | text | NO | 'INR'::text |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- editor_payables_organization_id_fkey: (organization_id) -> public.organizations(id)
- company_expenses_organization_id_fkey: (organization_id) -> public.organizations(id)
- founder_transactions_organization_id_fkey: (organization_id) -> public.organizations(id)
- ai_memory_items_organization_id_fkey: (organization_id) -> public.organizations(id)
- ai_usage_logs_organization_id_fkey: (organization_id) -> public.organizations(id)
- ai_conversations_organization_id_fkey: (organization_id) -> public.organizations(id)
- knowledge_tags_organization_id_fkey: (organization_id) -> public.organizations(id)
- knowledge_documents_organization_id_fkey: (organization_id) -> public.organizations(id)
- knowledge_categories_organization_id_fkey: (organization_id) -> public.organizations(id)
- teams_organization_id_fkey: (organization_id) -> public.organizations(id)
- money_goals_organization_id_fkey: (organization_id) -> public.organizations(id)
- vault_items_organization_id_fkey: (organization_id) -> public.organizations(id)
- journal_lines_organization_id_fkey: (organization_id) -> public.organizations(id)
- journal_entries_organization_id_fkey: (organization_id) -> public.organizations(id)
- organization_members_organization_id_fkey: (organization_id) -> public.organizations(id)
- tasks_organization_id_fkey: (organization_id) -> public.organizations(id)
- inbox_items_organization_id_fkey: (organization_id) -> public.organizations(id)
- resources_organization_id_fkey: (organization_id) -> public.organizations(id)
- resource_categories_organization_id_fkey: (organization_id) -> public.organizations(id)
- resource_collections_organization_id_fkey: (organization_id) -> public.organizations(id)
- voice_notes_organization_id_fkey: (organization_id) -> public.organizations(id)
- voice_note_transcripts_organization_id_fkey: (organization_id) -> public.organizations(id)
- voice_note_listeners_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_templates_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_template_versions_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_stages_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_stage_tasks_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_runs_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_run_stages_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_run_tasks_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_run_events_organization_id_fkey: (organization_id) -> public.organizations(id)
- clients_organization_id_fkey: (organization_id) -> public.organizations(id)
- projects_organization_id_fkey: (organization_id) -> public.organizations(id)
- editors_organization_id_fkey: (organization_id) -> public.organizations(id)
- financial_accounts_organization_id_fkey: (organization_id) -> public.organizations(id)
- financial_categories_organization_id_fkey: (organization_id) -> public.organizations(id)
- invoices_organization_id_fkey: (organization_id) -> public.organizations(id)
- invoice_items_organization_id_fkey: (organization_id) -> public.organizations(id)
- payment_records_organization_id_fkey: (organization_id) -> public.organizations(id)
- payment_allocations_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.profiles  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO |  |  |
| `full_name` | text | YES |  |  |
| `email` | text | YES |  |  |
| `avatar_url` | text | YES |  |  |
| `phone` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- profiles_id_fkey: (id) -> auth.users(id)

### public.organization_members  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `user_id` | uuid | NO |  |  |
| `role` | text | NO | 'founder'::text | role = ANY (ARRAY['founder'::text, 'admin'::text, 'member'::text]) |
| `status` | text | NO | 'active'::text | status = ANY (ARRAY['active'::text, 'invited'::text, 'suspended'::text]) |
| `joined_at` | timestamp with time zone | YES | now() |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- organization_members_user_id_fkey: (user_id) -> auth.users(id)
- organization_members_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.tasks  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `description` | text | YES |  |  |
| `status` | text | NO | 'todo'::text | status = ANY (ARRAY['inbox'::text, 'todo'::text, 'in_progress'::text, 'blocked'::text, 'waiting'::text, 'completed'::text, 'cancelled'::text]) |
| `priority` | text | NO | 'medium'::text | priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]) |
| `task_type` | text | NO | 'general'::text |  |
| `start_at` | timestamp with time zone | YES |  |  |
| `due_at` | timestamp with time zone | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |
| `estimated_minutes` | integer | YES |  | estimated_minutes IS NULL OR estimated_minutes >= 0 |
| `sort_order` | integer | NO | 0 |  |
| `parent_task_id` | uuid | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `updated_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |
| `deleted_at` | timestamp with time zone | YES |  |  |

PK: id

FKs out:
- task_assignees_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- tasks_organization_id_parent_task_id_fkey: (organization_id,parent_task_id) -> public.tasks(organization_id,id)
- tasks_updated_by_fkey: (updated_by) -> auth.users(id)
- tasks_created_by_fkey: (created_by) -> auth.users(id)
- task_dependencies_organization_id_depends_on_task_id_fkey: (organization_id,depends_on_task_id) -> public.tasks(organization_id,id)
- task_checklists_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- task_comments_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- task_activity_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- inbox_conversions_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- tasks_organization_id_fkey: (organization_id) -> public.organizations(id)
- task_dependencies_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)

### public.task_assignees  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `task_id` | uuid | NO |  |  |
| `user_id` | uuid | NO |  |  |
| `assigned_by` | uuid | YES |  |  |
| `assigned_at` | timestamp with time zone | YES | now() |  |
| `removed_at` | timestamp with time zone | YES |  |  |

PK: id

FKs out:
- task_assignees_assigned_by_fkey: (assigned_by) -> auth.users(id)
- task_assignees_user_id_fkey: (user_id) -> auth.users(id)
- task_assignees_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)

### public.task_comments  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `task_id` | uuid | NO |  |  |
| `user_id` | uuid | YES |  |  |
| `content` | text | NO |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- task_comments_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- task_comments_user_id_fkey: (user_id) -> auth.users(id)

### public.task_checklists  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `task_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `sort_order` | integer | YES | 0 |  |

PK: id

FKs out:
- task_checklists_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- task_checklist_items_checklist_id_fkey: (checklist_id) -> public.task_checklists(id)

### public.task_checklist_items  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `checklist_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `is_completed` | boolean | NO | false |  |
| `completed_by` | uuid | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |
| `sort_order` | integer | YES | 0 |  |

PK: id

FKs out:
- task_checklist_items_completed_by_fkey: (completed_by) -> auth.users(id)
- task_checklist_items_checklist_id_fkey: (checklist_id) -> public.task_checklists(id)

### public.task_dependencies  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `task_id` | uuid | NO |  |  |
| `depends_on_task_id` | uuid | NO |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- task_dependencies_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- task_dependencies_organization_id_depends_on_task_id_fkey: (organization_id,depends_on_task_id) -> public.tasks(organization_id,id)

### public.task_activity  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `task_id` | uuid | NO |  |  |
| `actor_id` | uuid | YES |  |  |
| `event_type` | text | NO |  |  |
| `old_value` | jsonb | YES |  |  |
| `new_value` | jsonb | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- task_activity_actor_id_fkey: (actor_id) -> auth.users(id)
- task_activity_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)

### public.inbox_items  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `content` | text | YES |  |  |
| `source_type` | text | NO | 'manual'::text |  |
| `source_url` | text | YES |  |  |
| `sender` | text | YES |  |  |
| `status` | text | NO | 'unprocessed'::text | status = ANY (ARRAY['unprocessed'::text, 'pending'::text, 'in_progress'::text, 'completed'::text, 'archived'::text]) |
| `priority` | text | YES | 'medium'::text |  |
| `received_at` | timestamp with time zone | YES | now() |  |
| `assigned_to` | uuid | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- inbox_conversions_organization_id_inbox_item_id_fkey: (organization_id,inbox_item_id) -> public.inbox_items(organization_id,id)
- inbox_items_assigned_to_fkey: (assigned_to) -> auth.users(id)
- inbox_items_organization_id_fkey: (organization_id) -> public.organizations(id)
- inbox_items_created_by_fkey: (created_by) -> auth.users(id)

### public.resources  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `url` | text | YES |  |  |
| `description` | text | YES |  |  |
| `resource_type` | text | NO | 'link'::text |  |
| `notes` | text | YES |  |  |
| `is_favorite` | boolean | YES | false |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |
| `archived_at` | timestamp with time zone | YES |  |  |

PK: id

FKs out:
- resource_category_assignments_organization_id_resource_id_fkey: (organization_id,resource_id) -> public.resources(organization_id,id)
- inbox_conversions_organization_id_resource_id_fkey: (organization_id,resource_id) -> public.resources(organization_id,id)
- resource_collection_items_organization_id_resource_id_fkey: (organization_id,resource_id) -> public.resources(organization_id,id)
- resources_created_by_fkey: (created_by) -> auth.users(id)
- resources_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.resource_categories  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |

PK: id

FKs out:
- resource_category_assignments_organization_id_category_id_fkey: (organization_id,category_id) -> public.resource_categories(organization_id,id)
- resource_categories_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.resource_category_assignments  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `resource_id` | uuid | NO |  |  |
| `category_id` | uuid | NO |  |  |

PK: id

FKs out:
- resource_category_assignments_organization_id_category_id_fkey: (organization_id,category_id) -> public.resource_categories(organization_id,id)
- resource_category_assignments_organization_id_resource_id_fkey: (organization_id,resource_id) -> public.resources(organization_id,id)

### public.resource_collections  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `description` | text | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- resource_collections_created_by_fkey: (created_by) -> auth.users(id)
- resource_collections_organization_id_fkey: (organization_id) -> public.organizations(id)
- resource_collection_items_organization_id_collection_id_fkey: (organization_id,collection_id) -> public.resource_collections(organization_id,id)

### public.resource_collection_items  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `collection_id` | uuid | NO |  |  |
| `resource_id` | uuid | NO |  |  |
| `added_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- resource_collection_items_organization_id_collection_id_fkey: (organization_id,collection_id) -> public.resource_collections(organization_id,id)
- resource_collection_items_organization_id_resource_id_fkey: (organization_id,resource_id) -> public.resources(organization_id,id)

### public.inbox_conversions  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `inbox_item_id` | uuid | NO |  |  |
| `task_id` | uuid | YES |  |  |
| `resource_id` | uuid | YES |  |  |
| `converted_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- inbox_conversions_organization_id_task_id_fkey: (organization_id,task_id) -> public.tasks(organization_id,id)
- inbox_conversions_converted_by_fkey: (converted_by) -> auth.users(id)
- inbox_conversions_organization_id_inbox_item_id_fkey: (organization_id,inbox_item_id) -> public.inbox_items(organization_id,id)
- inbox_conversions_organization_id_resource_id_fkey: (organization_id,resource_id) -> public.resources(organization_id,id)

### public.voice_notes  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `title` | text | YES |  |  |
| `description` | text | YES |  |  |
| `storage_path` | text | YES |  |  |
| `file_name` | text | YES |  |  |
| `file_type` | text | YES |  |  |
| `file_size` | bigint | YES |  |  |
| `duration_seconds` | numeric | YES |  |  |
| `status` | text | NO | 'uploaded'::text | status = ANY (ARRAY['uploading'::text, 'uploaded'::text, 'processing'::text, 'processed'::text, 'failed'::text, 'archived'::text]) |
| `recorded_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- voice_notes_organization_id_fkey: (organization_id) -> public.organizations(id)
- voice_notes_recorded_by_fkey: (recorded_by) -> auth.users(id)
- voice_note_transcripts_organization_id_voice_note_id_fkey: (organization_id,voice_note_id) -> public.voice_notes(organization_id,id)
- voice_note_listeners_organization_id_voice_note_id_fkey: (organization_id,voice_note_id) -> public.voice_notes(organization_id,id)

### public.voice_note_transcripts  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `voice_note_id` | uuid | NO |  |  |
| `transcript_text` | text | YES |  |  |
| `language` | text | YES |  |  |
| `transcription_provider` | text | YES |  |  |
| `status` | text | NO | 'pending'::text | status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text]) |
| `metadata` | jsonb | NO | '{}'::jsonb |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- voice_note_transcripts_organization_id_fkey: (organization_id) -> public.organizations(id)
- voice_note_transcripts_organization_id_voice_note_id_fkey: (organization_id,voice_note_id) -> public.voice_notes(organization_id,id)

### public.voice_note_listeners  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `voice_note_id` | uuid | NO |  |  |
| `user_id` | uuid | NO |  |  |
| `listened_at` | timestamp with time zone | YES |  |  |
| `completed` | boolean | NO | false |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- voice_note_listeners_organization_id_fkey: (organization_id) -> public.organizations(id)
- voice_note_listeners_user_id_fkey: (user_id) -> auth.users(id)
- voice_note_listeners_organization_id_voice_note_id_fkey: (organization_id,voice_note_id) -> public.voice_notes(organization_id,id)

### public.workflow_templates  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `description` | text | YES |  |  |
| `category` | text | YES |  |  |
| `status` | text | NO | 'draft'::text | status = ANY (ARRAY['draft'::text, 'active'::text, 'archived'::text]) |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- workflow_templates_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_runs_organization_id_template_id_fkey: (organization_id,template_id) -> public.workflow_templates(organization_id,id)
- workflow_templates_created_by_fkey: (created_by) -> auth.users(id)
- workflow_template_versions_organization_id_template_id_fkey: (organization_id,template_id) -> public.workflow_templates(organization_id,id)

### public.workflow_template_versions  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `template_id` | uuid | NO |  |  |
| `version_number` | integer | NO | 1 |  |
| `description` | text | YES |  |  |
| `is_published` | boolean | NO | false |  |
| `published_at` | timestamp with time zone | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- workflow_template_versions_created_by_fkey: (created_by) -> auth.users(id)
- workflow_runs_organization_id_template_version_id_fkey: (organization_id,template_version_id) -> public.workflow_template_versions(organization_id,id)
- workflow_stages_organization_id_template_version_id_fkey: (organization_id,template_version_id) -> public.workflow_template_versions(organization_id,id)
- workflow_template_versions_organization_id_template_id_fkey: (organization_id,template_id) -> public.workflow_templates(organization_id,id)
- workflow_template_versions_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.workflow_stages  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `template_version_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `description` | text | YES |  |  |
| `sort_order` | integer | NO | 0 |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- workflow_stage_tasks_organization_id_stage_id_fkey: (organization_id,stage_id) -> public.workflow_stages(organization_id,id)
- workflow_run_stages_organization_id_source_stage_id_fkey: (organization_id,source_stage_id) -> public.workflow_stages(organization_id,id)
- workflow_stages_organization_id_template_version_id_fkey: (organization_id,template_version_id) -> public.workflow_template_versions(organization_id,id)
- workflow_stages_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.workflow_stage_tasks  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `stage_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `description` | text | YES |  |  |
| `default_priority` | text | NO | 'medium'::text | default_priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]) |
| `sort_order` | integer | NO | 0 |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- workflow_stage_tasks_organization_id_stage_id_fkey: (organization_id,stage_id) -> public.workflow_stages(organization_id,id)
- workflow_run_tasks_organization_id_source_task_id_fkey: (organization_id,source_task_id) -> public.workflow_stage_tasks(organization_id,id)
- workflow_stage_tasks_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.workflow_runs  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `template_id` | uuid | NO |  |  |
| `template_version_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `description` | text | YES |  |  |
| `status` | text | NO | 'active'::text | status = ANY (ARRAY['draft'::text, 'active'::text, 'paused'::text, 'completed'::text, 'cancelled'::text]) |
| `started_at` | timestamp with time zone | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- workflow_run_stages_organization_id_workflow_run_id_fkey: (organization_id,workflow_run_id) -> public.workflow_runs(organization_id,id)
- workflow_run_tasks_organization_id_workflow_run_id_fkey: (organization_id,workflow_run_id) -> public.workflow_runs(organization_id,id)
- workflow_run_events_organization_id_workflow_run_id_fkey: (organization_id,workflow_run_id) -> public.workflow_runs(organization_id,id)
- workflow_runs_created_by_fkey: (created_by) -> auth.users(id)
- workflow_runs_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_runs_organization_id_template_id_fkey: (organization_id,template_id) -> public.workflow_templates(organization_id,id)
- workflow_runs_organization_id_template_version_id_fkey: (organization_id,template_version_id) -> public.workflow_template_versions(organization_id,id)

### public.workflow_run_stages  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `workflow_run_id` | uuid | NO |  |  |
| `source_stage_id` | uuid | YES |  |  |
| `name` | text | NO |  |  |
| `description` | text | YES |  |  |
| `sort_order` | integer | NO | 0 |  |
| `status` | text | NO | 'pending'::text | status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'completed'::text, 'skipped'::text, 'blocked'::text]) |
| `started_at` | timestamp with time zone | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- workflow_run_stages_organization_id_source_stage_id_fkey: (organization_id,source_stage_id) -> public.workflow_stages(organization_id,id)
- workflow_run_tasks_organization_id_workflow_run_stage_id_fkey: (organization_id,workflow_run_stage_id) -> public.workflow_run_stages(organization_id,id)
- workflow_run_stages_organization_id_workflow_run_id_fkey: (organization_id,workflow_run_id) -> public.workflow_runs(organization_id,id)
- workflow_run_stages_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.workflow_run_tasks  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `workflow_run_id` | uuid | NO |  |  |
| `workflow_run_stage_id` | uuid | NO |  |  |
| `source_task_id` | uuid | YES |  |  |
| `title` | text | NO |  |  |
| `description` | text | YES |  |  |
| `priority` | text | NO | 'medium'::text | priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]) |
| `status` | text | NO | 'pending'::text | status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'completed'::text, 'skipped'::text, 'blocked'::text]) |
| `sort_order` | integer | NO | 0 |  |
| `assigned_to` | uuid | YES |  |  |
| `due_date` | timestamp with time zone | YES |  |  |
| `started_at` | timestamp with time zone | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- workflow_run_tasks_organization_id_workflow_run_stage_id_fkey: (organization_id,workflow_run_stage_id) -> public.workflow_run_stages(organization_id,id)
- workflow_run_tasks_organization_id_source_task_id_fkey: (organization_id,source_task_id) -> public.workflow_stage_tasks(organization_id,id)
- workflow_run_tasks_organization_id_workflow_run_id_fkey: (organization_id,workflow_run_id) -> public.workflow_runs(organization_id,id)
- workflow_run_tasks_assigned_to_fkey: (assigned_to) -> auth.users(id)
- workflow_run_tasks_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.workflow_run_events  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `workflow_run_id` | uuid | NO |  |  |
| `event_type` | text | NO |  |  |
| `description` | text | YES |  |  |
| `payload` | jsonb | NO | '{}'::jsonb |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- workflow_run_events_organization_id_fkey: (organization_id) -> public.organizations(id)
- workflow_run_events_created_by_fkey: (created_by) -> auth.users(id)
- workflow_run_events_organization_id_workflow_run_id_fkey: (organization_id,workflow_run_id) -> public.workflow_runs(organization_id,id)

### public.clients  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `company_name` | text | YES |  |  |
| `email` | text | YES |  |  |
| `phone` | text | YES |  |  |
| `country` | text | YES |  |  |
| `timezone` | text | YES |  |  |
| `industry` | text | YES |  |  |
| `source` | text | YES |  |  |
| `status` | text | NO | 'prospect'::text | status = ANY (ARRAY['prospect'::text, 'active'::text, 'paused'::text, 'completed'::text, 'lost'::text]) |
| `payment_terms` | text | YES |  |  |
| `internal_notes` | text | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |
| `deleted_at` | timestamp with time zone | YES |  |  |

PK: id

FKs out:
- projects_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- client_status_history_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- invoices_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- clients_organization_id_fkey: (organization_id) -> public.organizations(id)
- clients_created_by_fkey: (created_by) -> auth.users(id)
- client_contacts_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- client_notes_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- client_rates_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- client_shared_items_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)

### public.client_contacts  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `client_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `email` | text | YES |  |  |
| `phone` | text | YES |  |  |
| `designation` | text | YES |  |  |
| `is_primary` | boolean | YES | false |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- client_contacts_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)

### public.client_notes  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `client_id` | uuid | NO |  |  |
| `content` | text | NO |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- client_notes_created_by_fkey: (created_by) -> auth.users(id)
- client_notes_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)

### public.client_rates  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `client_id` | uuid | NO |  |  |
| `service_name` | text | NO |  |  |
| `amount` | numeric | NO |  | amount >= 0::numeric |
| `currency` | text | NO | 'USD'::text |  |
| `pricing_unit` | text | NO | 'minute'::text |  |
| `effective_from` | date | NO | CURRENT_DATE |  |
| `effective_until` | date | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- client_rates_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)

### public.client_shared_items  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `client_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `description` | text | YES |  |  |
| `information_type` | text | YES |  |  |
| `current_version` | text | YES |  |  |
| `status` | text | NO | 'pending'::text | status = ANY (ARRAY['pending'::text, 'shared'::text, 'updated'::text, 'withdrawn'::text]) |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- client_share_events_organization_id_shared_item_id_fkey: (organization_id,shared_item_id) -> public.client_shared_items(organization_id,id)
- client_shared_items_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- client_shared_items_created_by_fkey: (created_by) -> auth.users(id)

### public.client_share_events  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `shared_item_id` | uuid | NO |  |  |
| `channel` | text | YES |  |  |
| `version_shared` | text | YES |  |  |
| `notes` | text | YES |  |  |
| `shared_by` | uuid | YES |  |  |
| `shared_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- client_share_recipients_organization_id_share_event_id_fkey: (organization_id,share_event_id) -> public.client_share_events(organization_id,id)
- client_share_events_organization_id_shared_item_id_fkey: (organization_id,shared_item_id) -> public.client_shared_items(organization_id,id)
- client_share_events_shared_by_fkey: (shared_by) -> auth.users(id)

### public.client_share_recipients  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `share_event_id` | uuid | NO |  |  |
| `contact_name` | text | YES |  |  |
| `contact_email` | text | YES |  |  |

PK: id

FKs out:
- client_share_recipients_organization_id_share_event_id_fkey: (organization_id,share_event_id) -> public.client_share_events(organization_id,id)

### public.projects  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `client_id` | uuid | YES |  |  |
| `name` | text | NO |  |  |
| `description` | text | YES |  |  |
| `status` | text | NO | 'planning'::text | status = ANY (ARRAY['planning'::text, 'active'::text, 'on_hold'::text, 'completed'::text, 'cancelled'::text]) |
| `priority` | text | NO | 'medium'::text | priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]) |
| `start_date` | date | YES |  |  |
| `due_date` | date | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- projects_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- projects_organization_id_fkey: (organization_id) -> public.organizations(id)
- project_members_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)
- project_milestones_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)
- project_deliverables_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)
- project_updates_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)
- project_status_history_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)
- editor_payables_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)
- projects_created_by_fkey: (created_by) -> auth.users(id)

### public.project_members  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `project_id` | uuid | NO |  |  |
| `user_id` | uuid | NO |  |  |
| `assigned_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- project_members_user_id_fkey: (user_id) -> auth.users(id)
- project_members_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)

### public.project_milestones  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `project_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `description` | text | YES |  |  |
| `due_date` | date | YES |  |  |
| `status` | text | YES | 'pending'::text | status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'completed'::text]) |
| `completed_at` | timestamp with time zone | YES |  |  |

PK: id

FKs out:
- project_milestones_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)

### public.project_deliverables  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `project_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `description` | text | YES |  |  |
| `status` | text | YES | 'pending'::text | status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'review'::text, 'approved'::text, 'delivered'::text]) |
| `due_at` | timestamp with time zone | YES |  |  |
| `delivered_at` | timestamp with time zone | YES |  |  |
| `storage_path` | text | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- project_deliverables_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)

### public.project_updates  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `project_id` | uuid | NO |  |  |
| `content` | text | NO |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- project_updates_created_by_fkey: (created_by) -> auth.users(id)
- project_updates_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)

### public.client_status_history  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `client_id` | uuid | NO |  |  |
| `old_status` | text | YES |  |  |
| `new_status` | text | NO |  |  |
| `changed_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- client_status_history_changed_by_fkey: (changed_by) -> auth.users(id)
- client_status_history_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)

### public.project_status_history  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `project_id` | uuid | NO |  |  |
| `old_status` | text | YES |  |  |
| `new_status` | text | NO |  |  |
| `changed_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- project_status_history_changed_by_fkey: (changed_by) -> auth.users(id)
- project_status_history_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)

### public.editors  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `email` | text | YES |  |  |
| `phone` | text | YES |  |  |
| `status` | text | NO | 'active'::text | status = ANY (ARRAY['active'::text, 'inactive'::text, 'on_leave'::text, 'blacklisted'::text]) |
| `notes` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- editor_payables_organization_id_editor_id_fkey: (organization_id,editor_id) -> public.editors(organization_id,id)
- editors_organization_id_fkey: (organization_id) -> public.organizations(id)

### public.financial_accounts  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `account_type` | text | NO |  | account_type = ANY (ARRAY['cash'::text, 'bank'::text, 'upi'::text, 'wallet'::text, 'credit_card'::text, 'other'::text]) |
| `currency` | text | NO | 'INR'::text |  |
| `opening_balance` | numeric | NO | 0 |  |
| `current_balance` | numeric | NO | 0 |  |
| `is_active` | boolean | NO | true |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- financial_accounts_organization_id_fkey: (organization_id) -> public.organizations(id)
- payment_records_organization_id_account_id_fkey: (organization_id,account_id) -> public.financial_accounts(organization_id,id)
- company_expenses_organization_id_account_id_fkey: (organization_id,account_id) -> public.financial_accounts(organization_id,id)
- founder_transactions_organization_id_account_id_fkey: (organization_id,account_id) -> public.financial_accounts(organization_id,id)
- journal_lines_organization_id_account_id_fkey: (organization_id,account_id) -> public.financial_accounts(organization_id,id)

### public.financial_categories  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `category_type` | text | NO |  | category_type = ANY (ARRAY['income'::text, 'expense'::text, 'transfer'::text, 'other'::text]) |
| `description` | text | YES |  |  |
| `parent_category_id` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- financial_categories_organization_id_fkey: (organization_id) -> public.organizations(id)
- financial_categories_organization_id_parent_category_id_fkey: (organization_id,parent_category_id) -> public.financial_categories(organization_id,id)
- company_expenses_organization_id_category_id_fkey: (organization_id,category_id) -> public.financial_categories(organization_id,id)

### public.invoices  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `client_id` | uuid | NO |  |  |
| `invoice_number` | text | NO |  |  |
| `issue_date` | date | NO | CURRENT_DATE |  |
| `due_date` | date | YES |  |  |
| `currency` | text | NO | 'USD'::text |  |
| `subtotal` | numeric | NO | 0 |  |
| `tax_amount` | numeric | NO | 0 |  |
| `discount_amount` | numeric | NO | 0 |  |
| `total_amount` | numeric | NO | 0 |  |
| `status` | text | NO | 'draft'::text | status = ANY (ARRAY['draft'::text, 'sent'::text, 'partially_paid'::text, 'paid'::text, 'overdue'::text, 'cancelled'::text]) |
| `notes` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- invoices_organization_id_client_id_fkey: (organization_id,client_id) -> public.clients(organization_id,id)
- invoices_organization_id_fkey: (organization_id) -> public.organizations(id)
- invoice_items_organization_id_invoice_id_fkey: (organization_id,invoice_id) -> public.invoices(organization_id,id)
- payment_allocations_organization_id_invoice_id_fkey: (organization_id,invoice_id) -> public.invoices(organization_id,id)

### public.invoice_items  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `invoice_id` | uuid | NO |  |  |
| `description` | text | NO |  |  |
| `quantity` | numeric | NO | 1 | quantity > 0::numeric |
| `unit_price` | numeric | NO | 0 |  |
| `amount` | numeric | NO | 0 |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- invoice_items_organization_id_fkey: (organization_id) -> public.organizations(id)
- invoice_items_organization_id_invoice_id_fkey: (organization_id,invoice_id) -> public.invoices(organization_id,id)

### public.payment_records  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `account_id` | uuid | YES |  |  |
| `payment_type` | text | NO |  | payment_type = ANY (ARRAY['client_payment'::text, 'editor_payment'::text, 'company_income'::text, 'company_expense'::text, 'founder_transaction'::text, 'transfer'::text, 'other'::text]) |
| `amount` | numeric | NO |  | amount > 0::numeric |
| `currency` | text | NO | 'INR'::text |  |
| `payment_date` | date | NO | CURRENT_DATE |  |
| `payment_method` | text | YES |  |  |
| `transaction_reference` | text | YES |  |  |
| `status` | text | NO | 'completed'::text | status = ANY (ARRAY['pending'::text, 'completed'::text, 'failed'::text, 'refunded'::text]) |
| `description` | text | YES |  |  |
| `notes` | text | YES |  |  |
| `recorded_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- payment_records_organization_id_fkey: (organization_id) -> public.organizations(id)
- payment_records_recorded_by_fkey: (recorded_by) -> auth.users(id)
- payment_records_organization_id_account_id_fkey: (organization_id,account_id) -> public.financial_accounts(organization_id,id)
- payment_allocations_organization_id_payment_id_fkey: (organization_id,payment_id) -> public.payment_records(organization_id,id)
- company_expenses_organization_id_payment_id_fkey: (organization_id,payment_id) -> public.payment_records(organization_id,id)
- founder_transactions_organization_id_payment_id_fkey: (organization_id,payment_id) -> public.payment_records(organization_id,id)
- money_goal_contributions_organization_id_payment_id_fkey: (organization_id,payment_id) -> public.payment_records(organization_id,id)

### public.editor_payables  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `editor_id` | uuid | NO |  |  |
| `project_id` | uuid | YES |  |  |
| `description` | text | YES |  |  |
| `amount` | numeric | NO |  | amount >= 0::numeric |
| `currency` | text | NO | 'INR'::text |  |
| `due_date` | date | YES |  |  |
| `status` | text | NO | 'pending'::text | status = ANY (ARRAY['pending'::text, 'partially_paid'::text, 'paid'::text, 'cancelled'::text]) |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- editor_payables_organization_id_fkey: (organization_id) -> public.organizations(id)
- editor_payables_organization_id_editor_id_fkey: (organization_id,editor_id) -> public.editors(organization_id,id)
- editor_payables_organization_id_project_id_fkey: (organization_id,project_id) -> public.projects(organization_id,id)
- payment_allocations_organization_id_editor_payable_id_fkey: (organization_id,editor_payable_id) -> public.editor_payables(organization_id,id)

### public.payment_allocations  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `payment_id` | uuid | NO |  |  |
| `invoice_id` | uuid | YES |  |  |
| `editor_payable_id` | uuid | YES |  |  |
| `amount` | numeric | NO |  | amount > 0::numeric |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- payment_allocations_organization_id_fkey: (organization_id) -> public.organizations(id)
- payment_allocations_organization_id_payment_id_fkey: (organization_id,payment_id) -> public.payment_records(organization_id,id)
- payment_allocations_organization_id_invoice_id_fkey: (organization_id,invoice_id) -> public.invoices(organization_id,id)
- payment_allocations_organization_id_editor_payable_id_fkey: (organization_id,editor_payable_id) -> public.editor_payables(organization_id,id)

### public.company_expenses  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `category_id` | uuid | YES |  |  |
| `payment_id` | uuid | YES |  |  |
| `account_id` | uuid | YES |  |  |
| `description` | text | NO |  |  |
| `amount` | numeric | NO |  | amount >= 0::numeric |
| `currency` | text | NO | 'INR'::text |  |
| `expense_date` | date | NO | CURRENT_DATE |  |
| `status` | text | NO | 'recorded'::text | status = ANY (ARRAY['recorded'::text, 'pending'::text, 'reimbursed'::text, 'cancelled'::text]) |
| `receipt_storage_path` | text | YES |  |  |
| `notes` | text | YES |  |  |
| `recorded_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- company_expenses_organization_id_fkey: (organization_id) -> public.organizations(id)
- company_expenses_recorded_by_fkey: (recorded_by) -> auth.users(id)
- company_expenses_organization_id_category_id_fkey: (organization_id,category_id) -> public.financial_categories(organization_id,id)
- company_expenses_organization_id_payment_id_fkey: (organization_id,payment_id) -> public.payment_records(organization_id,id)
- company_expenses_organization_id_account_id_fkey: (organization_id,account_id) -> public.financial_accounts(organization_id,id)

### public.founder_transactions  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `founder_id` | uuid | NO |  |  |
| `payment_id` | uuid | YES |  |  |
| `account_id` | uuid | YES |  |  |
| `transaction_type` | text | NO |  | transaction_type = ANY (ARRAY['withdrawal'::text, 'contribution'::text, 'reimbursement'::text, 'salary'::text, 'other'::text]) |
| `amount` | numeric | NO |  | amount > 0::numeric |
| `currency` | text | NO | 'INR'::text |  |
| `transaction_date` | date | NO | CURRENT_DATE |  |
| `description` | text | YES |  |  |
| `notes` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- founder_transactions_organization_id_fkey: (organization_id) -> public.organizations(id)
- founder_transactions_founder_id_fkey: (founder_id) -> auth.users(id)
- founder_transactions_organization_id_payment_id_fkey: (organization_id,payment_id) -> public.payment_records(organization_id,id)
- founder_transactions_organization_id_account_id_fkey: (organization_id,account_id) -> public.financial_accounts(organization_id,id)

### public.journal_entries  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `entry_number IDENTITY` | bigint | NO |  |  |
| `entry_date` | date | NO | CURRENT_DATE |  |
| `description` | text | YES |  |  |
| `status` | text | NO | 'draft'::text | status = ANY (ARRAY['draft'::text, 'posted'::text, 'reversed'::text]) |
| `posted_at` | timestamp with time zone | YES |  |  |
| `posted_by` | uuid | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- journal_entries_organization_id_fkey: (organization_id) -> public.organizations(id)
- journal_entries_posted_by_fkey: (posted_by) -> auth.users(id)
- journal_entries_created_by_fkey: (created_by) -> auth.users(id)
- journal_lines_organization_id_journal_entry_id_fkey: (organization_id,journal_entry_id) -> public.journal_entries(organization_id,id)

### public.journal_lines  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `journal_entry_id` | uuid | NO |  |  |
| `account_id` | uuid | NO |  |  |
| `description` | text | YES |  |  |
| `debit` | numeric | NO | 0 | debit >= 0::numeric |
| `credit` | numeric | NO | 0 | credit >= 0::numeric |
| `created_at` | timestamp with time zone | NO | now() |  |

PK: id

FKs out:
- journal_lines_organization_id_fkey: (organization_id) -> public.organizations(id)
- journal_lines_organization_id_journal_entry_id_fkey: (organization_id,journal_entry_id) -> public.journal_entries(organization_id,id)
- journal_lines_organization_id_account_id_fkey: (organization_id,account_id) -> public.financial_accounts(organization_id,id)

### public.vault_items  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `content` | text | YES |  |  |
| `category` | text | YES |  |  |
| `sensitivity` | text | NO | 'normal'::text | sensitivity = ANY (ARRAY['normal'::text, 'confidential'::text, 'restricted'::text]) |
| `expires_at` | timestamp with time zone | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- vault_items_organization_id_fkey: (organization_id) -> public.organizations(id)
- vault_items_created_by_fkey: (created_by) -> auth.users(id)
- vault_versions_organization_id_vault_item_id_fkey: (organization_id,vault_item_id) -> public.vault_items(organization_id,id)
- vault_access_logs_organization_id_vault_item_id_fkey: (organization_id,vault_item_id) -> public.vault_items(organization_id,id)

### public.vault_versions  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `vault_item_id` | uuid | NO |  |  |
| `content` | text | YES |  |  |
| `version` | integer | NO |  |  |
| `changed_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- vault_versions_changed_by_fkey: (changed_by) -> auth.users(id)
- vault_versions_organization_id_vault_item_id_fkey: (organization_id,vault_item_id) -> public.vault_items(organization_id,id)

### public.vault_access_logs  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `vault_item_id` | uuid | NO |  |  |
| `user_id` | uuid | YES |  |  |
| `action` | text | NO |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- vault_access_logs_user_id_fkey: (user_id) -> auth.users(id)
- vault_access_logs_organization_id_vault_item_id_fkey: (organization_id,vault_item_id) -> public.vault_items(organization_id,id)

### public.money_goals  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `description` | text | YES |  |  |
| `target_amount` | numeric | NO |  | target_amount > 0::numeric |
| `currency` | text | NO | 'INR'::text |  |
| `goal_type` | text | NO | 'company'::text | goal_type = ANY (ARRAY['company'::text, 'founder'::text, 'savings'::text, 'revenue'::text, 'other'::text]) |
| `owner_id` | uuid | YES |  |  |
| `start_date` | date | YES |  |  |
| `target_date` | date | YES |  |  |
| `status` | text | NO | 'active'::text | status = ANY (ARRAY['active'::text, 'completed'::text, 'paused'::text, 'cancelled'::text]) |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- money_goals_organization_id_fkey: (organization_id) -> public.organizations(id)
- money_goals_owner_id_fkey: (owner_id) -> auth.users(id)
- money_goal_contributions_organization_id_goal_id_fkey: (organization_id,goal_id) -> public.money_goals(organization_id,id)
- money_goal_milestones_organization_id_goal_id_fkey: (organization_id,goal_id) -> public.money_goals(organization_id,id)

### public.money_goal_contributions  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `goal_id` | uuid | NO |  |  |
| `amount` | numeric | NO |  | amount > 0::numeric |
| `currency` | text | NO | 'INR'::text |  |
| `contribution_date` | date | NO | CURRENT_DATE |  |
| `payment_id` | uuid | YES |  |  |
| `notes` | text | YES |  |  |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- money_goal_contributions_created_by_fkey: (created_by) -> auth.users(id)
- money_goal_contributions_organization_id_goal_id_fkey: (organization_id,goal_id) -> public.money_goals(organization_id,id)
- money_goal_contributions_organization_id_payment_id_fkey: (organization_id,payment_id) -> public.payment_records(organization_id,id)

### public.money_goal_milestones  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `goal_id` | uuid | NO |  |  |
| `title` | text | NO |  |  |
| `target_amount` | numeric | YES |  |  |
| `target_date` | date | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |

PK: id

FKs out:
- money_goal_milestones_organization_id_goal_id_fkey: (organization_id,goal_id) -> public.money_goals(organization_id,id)

### public.teams  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |
| `description` | text | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- teams_organization_id_fkey: (organization_id) -> public.organizations(id)
- team_members_organization_id_team_id_fkey: (organization_id,team_id) -> public.teams(organization_id,id)

### public.team_members  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `team_id` | uuid | NO |  |  |
| `user_id` | uuid | NO |  |  |
| `joined_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- team_members_user_id_fkey: (user_id) -> auth.users(id)
- team_members_organization_id_team_id_fkey: (organization_id,team_id) -> public.teams(organization_id,id)

### public.knowledge_categories  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |

PK: id

FKs out:
- knowledge_categories_organization_id_fkey: (organization_id) -> public.organizations(id)
- knowledge_documents_organization_id_category_id_fkey: (organization_id,category_id) -> public.knowledge_categories(organization_id,id)

### public.knowledge_documents  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `category_id` | uuid | YES |  |  |
| `title` | text | NO |  |  |
| `description` | text | YES |  |  |
| `content` | text | YES |  |  |
| `status` | text | NO | 'draft'::text | status = ANY (ARRAY['draft'::text, 'published'::text, 'archived'::text]) |
| `created_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- knowledge_documents_organization_id_fkey: (organization_id) -> public.organizations(id)
- knowledge_documents_created_by_fkey: (created_by) -> auth.users(id)
- knowledge_documents_organization_id_category_id_fkey: (organization_id,category_id) -> public.knowledge_categories(organization_id,id)
- knowledge_document_versions_organization_id_document_id_fkey: (organization_id,document_id) -> public.knowledge_documents(organization_id,id)
- knowledge_tag_assignments_organization_id_document_id_fkey: (organization_id,document_id) -> public.knowledge_documents(organization_id,id)
- knowledge_comments_organization_id_document_id_fkey: (organization_id,document_id) -> public.knowledge_documents(organization_id,id)

### public.knowledge_document_versions  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `document_id` | uuid | NO |  |  |
| `version` | integer | NO |  |  |
| `title` | text | NO |  |  |
| `content` | text | YES |  |  |
| `changed_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- knowledge_document_versions_changed_by_fkey: (changed_by) -> auth.users(id)
- knowledge_document_versions_organization_id_document_id_fkey: (organization_id,document_id) -> public.knowledge_documents(organization_id,id)

### public.knowledge_tags  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `name` | text | NO |  |  |

PK: id

FKs out:
- knowledge_tags_organization_id_fkey: (organization_id) -> public.organizations(id)
- knowledge_tag_assignments_organization_id_tag_id_fkey: (organization_id,tag_id) -> public.knowledge_tags(organization_id,id)

### public.knowledge_tag_assignments  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `document_id` | uuid | NO |  |  |
| `tag_id` | uuid | NO |  |  |

PK: id

FKs out:
- knowledge_tag_assignments_organization_id_document_id_fkey: (organization_id,document_id) -> public.knowledge_documents(organization_id,id)
- knowledge_tag_assignments_organization_id_tag_id_fkey: (organization_id,tag_id) -> public.knowledge_tags(organization_id,id)

### public.knowledge_comments  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `document_id` | uuid | NO |  |  |
| `user_id` | uuid | YES |  |  |
| `content` | text | NO |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- knowledge_comments_user_id_fkey: (user_id) -> auth.users(id)
- knowledge_comments_organization_id_document_id_fkey: (organization_id,document_id) -> public.knowledge_documents(organization_id,id)

### public.ai_conversations  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `user_id` | uuid | NO |  |  |
| `title` | text | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- ai_conversations_organization_id_fkey: (organization_id) -> public.organizations(id)
- ai_conversations_user_id_fkey: (user_id) -> auth.users(id)
- ai_messages_organization_id_conversation_id_fkey: (organization_id,conversation_id) -> public.ai_conversations(organization_id,id)
- ai_tool_executions_organization_id_conversation_id_fkey: (organization_id,conversation_id) -> public.ai_conversations(organization_id,id)

### public.ai_messages  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `conversation_id` | uuid | NO |  |  |
| `role` | text | NO |  | role = ANY (ARRAY['system'::text, 'user'::text, 'assistant'::text, 'tool'::text]) |
| `content` | text | YES |  |  |
| `metadata` | jsonb | NO | '{}'::jsonb |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- ai_messages_organization_id_conversation_id_fkey: (organization_id,conversation_id) -> public.ai_conversations(organization_id,id)
- ai_feedback_message_id_fkey: (message_id) -> public.ai_messages(id)

### public.ai_tool_executions  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `conversation_id` | uuid | NO |  |  |
| `tool_name` | text | NO |  |  |
| `input_data` | jsonb | YES |  |  |
| `output_data` | jsonb | YES |  |  |
| `status` | text | NO | 'pending'::text |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- ai_tool_executions_organization_id_conversation_id_fkey: (organization_id,conversation_id) -> public.ai_conversations(organization_id,id)

### public.ai_feedback  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `message_id` | uuid | NO |  |  |
| `user_id` | uuid | YES |  |  |
| `rating` | smallint | YES |  | rating >= 1 AND rating <= 5 |
| `feedback` | text | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- ai_feedback_message_id_fkey: (message_id) -> public.ai_messages(id)
- ai_feedback_user_id_fkey: (user_id) -> auth.users(id)

### public.ai_usage_logs  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `user_id` | uuid | YES |  |  |
| `model` | text | YES |  |  |
| `provider` | text | YES |  |  |
| `input_tokens` | integer | YES | 0 |  |
| `output_tokens` | integer | YES | 0 |  |
| `cost` | numeric | YES | 0 |  |
| `created_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- ai_usage_logs_organization_id_fkey: (organization_id) -> public.organizations(id)
- ai_usage_logs_user_id_fkey: (user_id) -> auth.users(id)

### public.ai_memory_items  (rows: 0, RLS: True)

| column | type | null | default | check |
|---|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |  |
| `organization_id` | uuid | NO |  |  |
| `content` | text | NO |  |  |
| `memory_type` | text | YES | 'general'::text |  |
| `source` | text | YES |  |  |
| `approved_by` | uuid | YES |  |  |
| `created_at` | timestamp with time zone | YES | now() |  |
| `updated_at` | timestamp with time zone | YES | now() |  |

PK: id

FKs out:
- ai_memory_items_organization_id_fkey: (organization_id) -> public.organizations(id)
- ai_memory_items_approved_by_fkey: (approved_by) -> auth.users(id)


