import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  '';
const normalizedSupabaseUrl = (() => {
  try {
    return new URL(supabaseUrl).origin;
  } catch {
    return supabaseUrl;
  }
})();

export const supabase = createClient(normalizedSupabaseUrl, supabaseAnonKey);

export function getSupabaseConfigError(): string | null {
  const trimmedUrl = supabaseUrl.trim();
  const trimmedAnonKey = supabaseAnonKey.trim();

  if (!trimmedUrl || !trimmedAnonKey) {
    return 'Supabase is not configured. Set VITE_SUPABASE_URL and either VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY in your .env file.';
  }

  try {
    new URL(trimmedUrl);
  } catch {
    return 'VITE_SUPABASE_URL is invalid. Use the base project URL like https://your-project-ref.supabase.co';
  }

  return null;
}

export type Gender = 'M' | 'F' | 'O';
export type RelationshipType = 'SPOUSE' | 'PARENT';

export interface Family {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  created_at: string;
}

export interface Person {
  id: string;
  family_id: string;
  first_name: string;
  last_name: string | null;
  gender: Gender;
  birth_date: string | null;
  death_date: string | null;
  is_living: boolean;
  is_single: boolean;
  email: string | null;
  phone: string | null;
  address: string | null;
  bio: string | null;
  profile_image_url: string | null;
}

export interface Relationship {
  id: string;
  person_id: string;
  related_person_id: string;
  relationship_type: RelationshipType;
}

export interface TreeData {
  persons: Person[];
  relationships: Relationship[];
}
