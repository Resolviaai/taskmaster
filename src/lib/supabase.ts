import { createClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * Singleton Supabase client.
 *
 * NOTE: once `src/types/database.types.ts` is generated from the live schema
 * (next step after scaffold), swap in the generic:
 *   createClient<Database>(...)
 * so every query gets full row/insert/update typing.
 */
export const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'pkce',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
