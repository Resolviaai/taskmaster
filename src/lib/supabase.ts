import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database.types';
import { env } from './env';

/**
 * Singleton Supabase client, typed against the minimal hand-written schema in
 * `src/types/database.types.ts` (regenerated/extended as modules land).
 */
export const supabase = createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'pkce',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
