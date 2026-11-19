import { supabase } from '@/lib/supabase';
import type { ApiKeyRecord, CreateApiKeyInput, GeneratedKeyResult } from '../schemas/api-keys.schema';

const STORAGE_KEY = 'taskmaster_mock_api_keys';

function getLocalKeys(): ApiKeyRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalKeys(keys: ApiKeyRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

async function sha256Hex(message: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function generateSecureRandomHex(byteCount = 32): string {
  const array = new Uint8Array(byteCount);
  crypto.getRandomValues(array);
  return Array.from(array)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function listApiKeys(userId: string): Promise<ApiKeyRecord[]> {
  try {
    const { data, error } = await (supabase as any)
      .from('api_keys')
      .select('id, organization_id, user_id, name, key_prefix, scopes, last_used_at, revoked_at, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      // Fallback if table not yet migrated
      if (error.code === '42P01' || error.message.includes('relation "public.api_keys" does not exist')) {
        return getLocalKeys().filter((k) => k.user_id === userId);
      }
      throw error;
    }

    return (data as ApiKeyRecord[]) || [];
  } catch {
    return getLocalKeys().filter((k) => k.user_id === userId);
  }
}

export async function createApiKey(
  input: CreateApiKeyInput,
  userId: string,
  organizationId: string,
): Promise<GeneratedKeyResult> {
  const randomHex = generateSecureRandomHex(32);
  const plaintextKey = `tm_live_${randomHex}`;
  const key_prefix = `tm_live_${randomHex.slice(0, 8)}…`;
  const key_hash = await sha256Hex(plaintextKey);
  const scopes = input.scope === 'read_only' ? ['read'] : ['read', 'write'];

  try {
    const { data, error } = await (supabase as any)
      .from('api_keys')
      .insert({
        organization_id: organizationId,
        user_id: userId,
        name: input.name,
        key_prefix,
        key_hash,
        scopes,
      })
      .select('id, organization_id, user_id, name, key_prefix, scopes, last_used_at, revoked_at, created_at')
      .single();

    if (error) {
      if (error.code === '42P01' || error.message.includes('relation "public.api_keys" does not exist')) {
        const localRecord: ApiKeyRecord = {
          id: `local-key-${Date.now()}`,
          organization_id: organizationId,
          user_id: userId,
          name: input.name,
          key_prefix,
          scopes,
          last_used_at: null,
          revoked_at: null,
          created_at: new Date().toISOString(),
        };
        const existing = getLocalKeys();
        saveLocalKeys([localRecord, ...existing]);
        return { record: localRecord, plaintextKey };
      }
      throw error;
    }

    return { record: data as ApiKeyRecord, plaintextKey };
  } catch (err: unknown) {
    const errMessage = err instanceof Error ? err.message : String(err);
    if (errMessage.includes('relation "public.api_keys" does not exist')) {
      const localRecord: ApiKeyRecord = {
        id: `local-key-${Date.now()}`,
        organization_id: organizationId,
        user_id: userId,
        name: input.name,
        key_prefix,
        scopes,
        last_used_at: null,
        revoked_at: null,
        created_at: new Date().toISOString(),
      };
      const existing = getLocalKeys();
      saveLocalKeys([localRecord, ...existing]);
      return { record: localRecord, plaintextKey };
    }
    throw err;
  }
}

export async function revokeApiKey(keyId: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    const { error } = await (supabase as any)
      .from('api_keys')
      .update({ revoked_at: now })
      .eq('id', keyId);

    if (error) {
      if (error.code === '42P01' || error.message.includes('relation "public.api_keys" does not exist')) {
        const existing = getLocalKeys().map((k) => (k.id === keyId ? { ...k, revoked_at: now } : k));
        saveLocalKeys(existing);
        return;
      }
      throw error;
    }
  } catch {
    const existing = getLocalKeys().map((k) => (k.id === keyId ? { ...k, revoked_at: now } : k));
    saveLocalKeys(existing);
  }
}
