import { z } from 'zod';

import { normalizeSupabaseError, nowIso, validateInput } from '@/lib/api';
import { supabase } from '@/lib/supabase';

export const updateProfileSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(1, 'Display name is required')
    .max(120, 'Display name must be 120 characters or fewer'),
  phone: z
    .string()
    .trim()
    .max(40, 'Phone must be 40 characters or fewer')
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional(),
});

export type UpdateProfileInput = z.input<typeof updateProfileSchema>;

export const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .max(128, 'Password is too long'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type UpdatePasswordInput = z.input<typeof updatePasswordSchema>;

/** Updates the signed-in founder's profile (`profiles.full_name`, `phone`, `updated_at`). */
export async function updateOwnProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<void> {
  const validated = validateInput(updateProfileSchema, input);
  try {
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: validated.full_name,
        phone: validated.phone ?? null,
        updated_at: nowIso(),
      })
      .eq('id', userId);

    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Updates the signed-in founder's Supabase Auth password (never logs password). */
export async function updateOwnPassword(input: UpdatePasswordInput): Promise<void> {
  const validated = validateInput(updatePasswordSchema, input);
  try {
    const { error } = await supabase.auth.updateUser({
      password: validated.password,
    });
    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}
