import { z } from 'zod';

/**
 * Validates build-time environment variables. Fails fast with a readable
 * message instead of runtime "supabaseUrl is required" errors deep in the
 * data layer.
 */
const envSchema = z.object({
  VITE_SUPABASE_URL: z.string().url('VITE_SUPABASE_URL must be a valid URL'),
  VITE_SUPABASE_ANON_KEY: z
    .string()
    .min(1, 'VITE_SUPABASE_ANON_KEY is missing — copy it from Supabase Dashboard → Settings → API Keys into .env'),
});

const parsed = envSchema.safeParse(import.meta.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `- ${i.message}`).join('\n');
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

export const env = parsed.data;
