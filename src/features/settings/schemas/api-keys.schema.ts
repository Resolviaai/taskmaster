import { z } from 'zod';

export const apiKeyScopeSchema = z.enum(['read_write', 'read_only']);
export type ApiKeyScope = z.infer<typeof apiKeyScopeSchema>;

export const createApiKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Key name must be at least 2 characters')
    .max(50, 'Key name cannot exceed 50 characters'),
  scope: apiKeyScopeSchema.default('read_write'),
});

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export interface ApiKeyRecord {
  id: string;
  organization_id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface GeneratedKeyResult {
  record: ApiKeyRecord;
  plaintextKey: string;
}
