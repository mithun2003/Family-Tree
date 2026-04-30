import type { Person } from '../lib/supabase';

export type RelativeType = 'PARENT' | 'SPOUSE' | 'CHILD' | 'SIBLING';

export interface DraftRelativePerson {
  first_name: string;
  last_name: string;
  gender: Person['gender'];
  is_living: boolean;
  birth_date: string;
  bio: string;
}

export interface PendingRelativeDraft {
  anchorPersonId: string;
  relationType: RelativeType;
  cards: DraftRelativePerson[];
  marriedParents: boolean;
}

export function createEmptyDraft(gender: Person['gender'] = 'O'): DraftRelativePerson {
  return {
    first_name: '',
    last_name: '',
    gender,
    is_living: true,
    birth_date: '',
    bio: '',
  };
}
