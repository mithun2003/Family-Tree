import { useState, useEffect, useCallback } from 'react';
import { supabase, Person, Relationship, Family, getSupabaseConfigError } from './lib/supabase';
import FamilyTree from './components/FamilyTree';
import PersonModal, { PersonFormData } from './components/PersonModal';
import PendingRelativePanel from './components/PendingRelativePanel';
import { RelativeType, DraftRelativePerson, PendingRelativeDraft, createEmptyDraft } from './features/relativeDrafts';
import { LogIn, LogOut, Share2, Plus, TreePine, Pencil } from 'lucide-react';

function getReadableSupabaseError(err: unknown): string {
  const message = (err as { message?: string })?.message ?? '';
  const hint = (err as { hint?: string })?.hint ?? '';
  const code = (err as { code?: string })?.code ?? '';
  const status = (err as { status?: number })?.status;
  const combined = `${message} ${hint}`;

  if (status === 404 || code === 'PGRST205') {
    return "Supabase database is not initialized for this project. Run supabase_schema.sql in the Supabase SQL editor, then insert a family row with slug 'my-family'.";
  }

  if (status === 406 || code === 'PGRST116' || combined.includes('Cannot coerce the result to a single JSON object')) {
    return "No visible family row found for slug 'my-family'. Insert it into public.families and ensure SELECT policy allows reads.";
  }

  if (
    combined.includes('Invalid path specified in request URL') ||
    combined.includes('No API key found in request')
  ) {
    return 'Supabase URL is misconfigured. Set VITE_SUPABASE_URL to only your base project URL (https://your-project-ref.supabase.co) and remove /rest/v1 or /auth/v1.';
  }

  return message || 'Supabase request failed. Check your Supabase URL, anon key, and auth provider settings.';
}

function getRequestedFamilySlug(): string {
  const querySlug = new URLSearchParams(window.location.search).get('slug')?.trim();
  if (querySlug) return querySlug;

  const pathSegments = window.location.pathname.split('/').filter(Boolean);
  return pathSegments[pathSegments.length - 1] || 'my-family';
}

function shouldStartInTreeView(): boolean {
  return !!new URLSearchParams(window.location.search).get('slug')?.trim();
}

function normalizeSlug(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'my-family'
  );
}

function getDefaultFamilyName(profile: { full_name?: string; name?: string } | undefined): string {
  const candidate = (profile?.full_name || profile?.name || '').trim();
  if (!candidate || candidate.includes('@')) {
    return 'My Family';
  }
  return `${candidate}'s Family`;
}

export default function App() {
  const [view, setView] = useState<'home' | 'tree' | 'login'>(() =>
    shouldStartInTreeView() ? 'tree' : 'home'
  );
  const [family, setFamily] = useState<Family | null>(null);
  const [persons, setPersons] = useState<Person[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'manual' | 'error'>('idle');
  const [pendingRelativeDraft, setPendingRelativeDraft] = useState<PendingRelativeDraft | null>(null);

  const createFamilyForCurrentUser = useCallback(async (requestedSlug: string) => {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr) throw userErr;
    if (!userData.user) {
      throw { status: 401, message: 'Sign in to create your first family tree.' };
    }

    const profile = userData.user.user_metadata as { full_name?: string; name?: string } | undefined;
    const familyName = getDefaultFamilyName(profile);
    const baseSlug = normalizeSlug(requestedSlug);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const slug = attempt === 0 ? baseSlug : `${baseSlug}-${Math.random().toString(36).slice(2, 8)}`;
      const { data, error } = await supabase
        .from('families')
        .insert({ name: familyName, slug, owner_id: userData.user.id })
        .select('*')
        .single();

      if (!error) {
        return data;
      }

      if ((error as { code?: string }).code !== '23505') {
        throw error;
      }
    }

    throw { message: 'Could not create a unique family slug. Please retry.' };
  }, []);

  // Auth Check
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const authenticated = !!session;
      setIsAdmin(authenticated);
      if (authenticated) {
        setView('tree');
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const authenticated = !!session;
      setIsAdmin(authenticated);
      if (authenticated) {
        setView('tree');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Fetch Data with retry logic
  const fetchData = useCallback(async (slug: string, retryCount = 0) => {
    setLoading(true);
    if (retryCount === 0) {
      setError(null);
    }
    let willRetry = false;
    
    // Check if we have Supabase config
    const isSupabaseConfigured =
      import.meta.env.VITE_SUPABASE_URL &&
      (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
    const supabaseConfigError = getSupabaseConfigError();

    if (!isSupabaseConfigured) {
      // Load Demo Data
      const demoFamily: Family = { id: '1', name: 'The Thompson Family', slug: 'my-family', owner_id: '1', created_at: '' };
      const demoPersons: Person[] = [
        { id: '1', family_id: '1', first_name: 'John', last_name: 'Thompson', gender: 'M', birth_date: '1945-05-12', death_date: null, is_living: true, is_single: false, email: 'john@example.com', phone: null, address: null, bio: null, profile_image_url: null },
        { id: '2', family_id: '1', first_name: 'Mary', last_name: 'Thompson', gender: 'F', birth_date: '1948-08-20', death_date: null, is_living: true, is_single: false, email: 'mary@example.com', phone: null, address: null, bio: null, profile_image_url: null },
        { id: '3', family_id: '1', first_name: 'David', last_name: 'Thompson', gender: 'M', birth_date: '1972-03-15', death_date: null, is_living: true, is_single: true, email: null, phone: null, address: null, bio: null, profile_image_url: null },
        { id: '4', family_id: '1', first_name: 'Sarah', last_name: 'Thompson', gender: 'F', birth_date: '1975-11-22', death_date: null, is_living: true, is_single: true, email: null, phone: null, address: null, bio: null, profile_image_url: null },
        { id: '5', family_id: '1', first_name: 'Emily', last_name: 'Thompson', gender: 'F', birth_date: '2005-01-10', death_date: null, is_living: true, is_single: true, email: null, phone: null, address: null, bio: null, profile_image_url: null },
      ];
      const demoRels: Relationship[] = [
        { id: 'r1', person_id: '1', related_person_id: '2', relationship_type: 'SPOUSE' },
        { id: 'r2', person_id: '1', related_person_id: '3', relationship_type: 'PARENT' },
        { id: 'r3', person_id: '2', related_person_id: '3', relationship_type: 'PARENT' },
        { id: 'r4', person_id: '1', related_person_id: '4', relationship_type: 'PARENT' },
        { id: 'r5', person_id: '2', related_person_id: '4', relationship_type: 'PARENT' },
        { id: 'r6', person_id: '3', related_person_id: '5', relationship_type: 'PARENT' },
      ];
      
      setFamily(demoFamily);
      setPersons(demoPersons);
      setRelationships(demoRels);
      setLoading(false);
      return;
    }

    if (supabaseConfigError) {
      setError(supabaseConfigError);
      setLoading(false);
      return;
    }

    try {
      // 1. Fetch Family
      const { data: familyData, error: familyErr } = await supabase
        .from('families')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (familyErr) throw familyErr;

      let activeFamily = familyData;

      if (!activeFamily) {
        const { data: fallbackFamily, error: fallbackErr } = await supabase
          .from('families')
          .select('*')
          .limit(1)
          .maybeSingle();

        if (fallbackErr) throw fallbackErr;
        if (!fallbackFamily) {
          if (isAdmin) {
            activeFamily = await createFamilyForCurrentUser(slug);
          } else {
            throw {
              status: 406,
              message: `No visible family row found for slug '${slug}'. Insert a row in public.families or pass a valid ?slug=... in the URL.`,
            };
          }
        } else {
          activeFamily = fallbackFamily;
        }
      }
      setFamily(activeFamily);

      // 2. Fetch Persons
      const { data: personsData, error: personsErr } = await supabase
        .from('persons')
        .select('*')
        .eq('family_id', activeFamily.id);

      if (personsErr) throw personsErr;
      setPersons(personsData || []);

      // 3. Fetch Relationships
      const personIds = (personsData || []).map(p => p.id);
      if (personIds.length > 0) {
        const { data: relsData, error: relsErr } = await supabase
          .from('relationships')
          .select('*')
          .in('person_id', personIds);

        if (relsErr) throw relsErr;
        setRelationships(relsData || []);
      } else {
        setRelationships([]);
      }
    } catch (err: any) {
      const isNetworkError = !err.message || err.message.includes('Failed to fetch') || err.message.includes('Network');
      const maxRetries = 3;
      
      if (isNetworkError && retryCount < maxRetries) {
        // Retry with exponential backoff
        willRetry = true;
        const delay = Math.pow(2, retryCount) * 1000;
        setTimeout(() => fetchData(slug, retryCount + 1), delay);
      } else {
        setError(getReadableSupabaseError(err));
      }
    } finally {
      if (!willRetry) {
        setLoading(false);
      }
    }
  }, [createFamilyForCurrentUser, isAdmin]);

  useEffect(() => {
    if (view === 'tree') {
      fetchData(getRequestedFamilySlug());
    }
  }, [view, fetchData]);

  const handlePersonClick = (person: Person) => {
    setPendingRelativeDraft(null);
    setSelectedPerson(person);
    setIsModalOpen(true);
  };

  const handleAddRelative = (personId: string, type: RelativeType) => {
    const anchor = persons.find((p) => p.id === personId);
    if (!anchor) return;

    if (type === 'SIBLING') {
      const hasParent = relationships.some(
        (relation) =>
          relation.relationship_type === 'PARENT' && relation.related_person_id === personId
      );
      if (!hasParent) {
        window.alert('Add parents first before creating a sibling.');
        return;
      }
    }

    const spouseGender: Person['gender'] =
      anchor.gender === 'M' ? 'F' : anchor.gender === 'F' ? 'M' : 'O';

    if (type === 'PARENT') {
      setPendingRelativeDraft({
        anchorPersonId: personId,
        relationType: type,
        cards: [createEmptyDraft('M'), createEmptyDraft('F')],
        marriedParents: true,
      });
      return;
    }

    if (type === 'SPOUSE') {
      setPendingRelativeDraft({
        anchorPersonId: personId,
        relationType: type,
        cards: [createEmptyDraft(spouseGender)],
        marriedParents: false,
      });
      return;
    }

    setPendingRelativeDraft({
      anchorPersonId: personId,
      relationType: type,
      cards: [createEmptyDraft('O')],
      marriedParents: false,
    });
  };

  const handleSavePerson = async (data: PersonFormData) => {
    if (!family) {
      setError('No family loaded');
      return;
    }
    
    try {
      setError(null);
      const personPayload: Partial<Person> = {
        ...data,
        is_single: !!data.is_single,
        email: data.is_living ? (data.email || '').trim() || null : null,
        phone: data.is_living ? (data.phone || '').trim() || null : null,
        address: data.is_living ? (data.address || '').trim() || null : null,
      };

      if (data.id) {
        // Update
        const { error } = await supabase
          .from('persons')
          .update(personPayload)
          .eq('id', data.id);
        if (error) throw error;
      } else {
        if (persons.length > 0) {
          throw new Error('Use relationship actions on a person card to add new members into the tree.');
        }
        // Create
        const { error } = await supabase
          .from('persons')
          .insert({ ...personPayload, family_id: family.id });
        if (error) throw error;
      }
      
      setIsModalOpen(false);
      setSelectedPerson(null);
      fetchData(family.slug);
    } catch (err: any) {
      setError(err.message || 'Failed to save person');
    }
  };

  const handleDeletePerson = async (personId: string) => {
    if (!family) return;
    
    const confirmed = window.confirm('Are you sure you want to delete this person? This action cannot be undone.');
    if (!confirmed) return;

    try {
      setError(null);
      const { error } = await supabase
        .from('persons')
        .delete()
        .eq('id', personId);
      
      if (error) throw error;
      
      setIsModalOpen(false);
      setSelectedPerson(null);
      fetchData(family.slug);
    } catch (err: any) {
      setError(err.message || 'Failed to delete person');
    }
  };

  const handleDraftFieldChange = (
    cardIndex: number,
    field: keyof DraftRelativePerson,
    value: string | boolean
  ) => {
    setPendingRelativeDraft((prev) => {
      if (!prev) return prev;
      const nextCards = [...prev.cards];
      nextCards[cardIndex] = { ...nextCards[cardIndex], [field]: value } as DraftRelativePerson;
      return { ...prev, cards: nextCards };
    });
  };

  const toInsertPerson = (draft: DraftRelativePerson) => ({
    family_id: family!.id,
    first_name: draft.first_name.trim(),
    last_name: draft.last_name.trim() || null,
    gender: draft.gender,
    is_living: draft.is_living,
    is_single: true,
    email: null,
    phone: null,
    address: null,
    birth_date: draft.birth_date || null,
    death_date: null,
    bio: draft.bio.trim() || null,
    profile_image_url: null,
  });

  const handleSavePendingRelative = async () => {
    if (!family || !pendingRelativeDraft) return;
    const anchor = persons.find((p) => p.id === pendingRelativeDraft.anchorPersonId);
    if (!anchor) {
      setError('Base person not found for this relation.');
      return;
    }

    if (pendingRelativeDraft.cards.some((card) => !card.first_name.trim())) {
      setError('Please fill first name for all new cards before saving.');
      return;
    }

    try {
      setError(null);
      const createdIds: string[] = [];

      for (const card of pendingRelativeDraft.cards) {
        const { data: created, error: createErr } = await supabase
          .from('persons')
          .insert(toInsertPerson(card))
          .select('id')
          .single();
        if (createErr) throw createErr;
        createdIds.push(created.id);
      }

      const relationRows: Array<{ person_id: string; related_person_id: string; relationship_type: 'PARENT' | 'SPOUSE' }> = [];
      if (pendingRelativeDraft.relationType === 'CHILD') {
        relationRows.push({
          person_id: anchor.id,
          related_person_id: createdIds[0],
          relationship_type: 'PARENT',
        });
      } else if (pendingRelativeDraft.relationType === 'SPOUSE') {
        relationRows.push({
          person_id: anchor.id,
          related_person_id: createdIds[0],
          relationship_type: 'SPOUSE',
        });
      } else if (pendingRelativeDraft.relationType === 'PARENT') {
        relationRows.push(
          {
            person_id: createdIds[0],
            related_person_id: anchor.id,
            relationship_type: 'PARENT',
          },
          {
            person_id: createdIds[1],
            related_person_id: anchor.id,
            relationship_type: 'PARENT',
          }
        );
        if (pendingRelativeDraft.marriedParents) {
          relationRows.push({
            person_id: createdIds[0],
            related_person_id: createdIds[1],
            relationship_type: 'SPOUSE',
          });
        }
      } else if (pendingRelativeDraft.relationType === 'SIBLING') {
        const { data: parentRels, error: parentErr } = await supabase
          .from('relationships')
          .select('person_id')
          .eq('relationship_type', 'PARENT')
          .eq('related_person_id', anchor.id);

        if (parentErr) throw parentErr;
        if (!parentRels || parentRels.length === 0) {
          window.alert('Add parents first before creating a sibling.');
          return;
        }

        parentRels.forEach((parentRel) => {
          relationRows.push({
            person_id: parentRel.person_id,
            related_person_id: createdIds[0],
            relationship_type: 'PARENT',
          });
        });
      }

      if (relationRows.length > 0) {
        const { error: relErr } = await supabase.from('relationships').insert(relationRows);
        if (relErr) throw relErr;
      }
      if (pendingRelativeDraft.relationType === 'SPOUSE') {
        const { error: singleErr } = await supabase
          .from('persons')
          .update({ is_single: false })
          .in('id', [anchor.id, createdIds[0]]);
        if (singleErr) throw singleErr;
      } else if (pendingRelativeDraft.relationType === 'PARENT' && pendingRelativeDraft.marriedParents) {
        const { error: singleErr } = await supabase
          .from('persons')
          .update({ is_single: false })
          .in('id', [createdIds[0], createdIds[1]]);
        if (singleErr) throw singleErr;
      }

      setPendingRelativeDraft(null);
      fetchData(family.slug);
    } catch (err: any) {
      setError(err.message || 'Failed to save relative');
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setIsAdmin(false);
    setFamily(null);
    setPersons([]);
    setRelationships([]);
    setPendingRelativeDraft(null);
    setView('home');
  };

  const handleRenameFamily = async () => {
    if (!family) return;
    const nextName = window.prompt('Enter your family tree name', family.name)?.trim();
    if (!nextName || nextName === family.name) return;

    try {
      setError(null);
      const { error: updateErr } = await supabase
        .from('families')
        .update({ name: nextName })
        .eq('id', family.id);

      if (updateErr) throw updateErr;
      setFamily({ ...family, name: nextName });
    } catch (err: any) {
      setError(err.message || 'Failed to rename family tree');
    }
  };

  const handleShareTree = async () => {
    if (!family) {
      setShareStatus('error');
      setTimeout(() => setShareStatus('idle'), 2500);
      return;
    }
    const shareUrl = new URL(window.location.origin + window.location.pathname);
    shareUrl.searchParams.set('slug', family.slug);

    try {
      await navigator.clipboard.writeText(shareUrl.toString());
      setShareStatus('copied');
    } catch {
      window.prompt('Copy this share URL:', shareUrl.toString());
      setShareStatus('manual');
    }
    setTimeout(() => setShareStatus('idle'), 2500);
  };

  if (view === 'home') {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col">
        {/* Navigation */}
        <nav className="p-6 flex justify-between items-center border-b border-zinc-900">
          <div className="flex items-center gap-2 font-bold text-xl">
            <TreePine className="text-indigo-500" />
            <span>Kith & Kin</span>
          </div>
          <div className="flex gap-4">
            {isAdmin ? (
              <>
                <button 
                  onClick={() => setView('tree')}
                  className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-full font-semibold transition-all shadow-lg shadow-indigo-600/20"
                >
                  My Tree
                </button>
                <button 
                  onClick={handleSignOut}
                  className="px-4 py-2 text-zinc-400 hover:text-white transition-colors flex items-center gap-2"
                >
                  <LogOut size={18} />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <button 
                  onClick={() => setView('login')}
                  className="px-4 py-2 text-zinc-400 hover:text-white transition-colors flex items-center gap-2"
                >
                  <LogIn size={18} />
                  <span>Login</span>
                </button>
                <button 
                  onClick={() => setView('tree')}
                  className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-full font-semibold transition-all shadow-lg shadow-indigo-600/20"
                >
                  View My Tree
                </button>
              </>
            )}
          </div>
        </nav>

        {/* Hero */}
        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-4xl mx-auto">
          <h1 className="text-5xl md:text-7xl p-4 font-extrabold tracking-tight mb-6 bg-gradient-to-b from-white to-zinc-500 bg-clip-text text-transparent">
            Visualize Your <br /> Family Heritage
          </h1>
          <p className="text-zinc-400 text-lg md:text-xl mb-10 max-w-2xl">
            Create a beautiful, modern family tree. Share your history with relatives instantly. 
            No logins required for viewers, just simple and elegant visual storytelling.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <button 
              onClick={() => setView('tree')}
              className="px-8 py-4 bg-white text-zinc-950 rounded-full font-bold text-lg hover:bg-zinc-200 transition-all flex items-center gap-2"
            >
              Explore the Tree
            </button>
            <button className="px-8 py-4 bg-zinc-900 border border-zinc-800 rounded-full font-bold text-lg hover:bg-zinc-800 transition-all flex items-center gap-2">
              <Share2 size={20} />
              Share Link
            </button>
          </div>

          <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-6 rounded-2xl bg-zinc-900/50 border border-zinc-800">
              <div className="w-10 h-10 bg-indigo-500/10 text-indigo-500 rounded-lg flex items-center justify-center mb-4">
                <Share2 size={20} />
              </div>
              <h3 className="font-bold text-lg mb-2">Public Share</h3>
              <p className="text-zinc-500 text-sm">Send a link to your family. They can view the tree without creating an account.</p>
            </div>
            <div className="p-6 rounded-2xl bg-zinc-900/50 border border-zinc-800">
              <div className="w-10 h-10 bg-indigo-500/10 text-indigo-500 rounded-lg flex items-center justify-center mb-4">
                <Plus size={20} />
              </div>
              <h3 className="font-bold text-lg mb-2">Easy Editing</h3>
              <p className="text-zinc-500 text-sm">Add parents, spouses, and children with a single click. The layout updates automatically.</p>
            </div>
            <div className="p-6 rounded-2xl bg-zinc-900/50 border border-zinc-800">
              <div className="w-10 h-10 bg-indigo-500/10 text-indigo-500 rounded-lg flex items-center justify-center mb-4">
                <TreePine size={20} />
              </div>
              <h3 className="font-bold text-lg mb-2">Clean Design</h3>
              <p className="text-zinc-500 text-sm">Modern dark UI with intuitive pan and zoom controls inspired by the best visual tools.</p>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="p-8 border-t border-zinc-900 flex justify-between items-center text-zinc-500 text-sm">
          <div>© 2026 Kith & Kin. Built for families.</div>
          <div className="flex gap-4">
          </div>
        </footer>
      </div>
    );
  }

  if (view === 'login') {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md p-8 bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl text-center">
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center text-white">
              <LogIn size={32} />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">Admin Login</h2>
          <p className="text-zinc-400 mb-8">Access the editor to manage your family tree.</p>
          
           <button 
              onClick={async () => {
                setLoginError(null);

                const configError = getSupabaseConfigError();
                if (configError) {
                  setLoginError(configError);
                  return;
                }

                const { error: oauthError } = await supabase.auth.signInWithOAuth({
                  provider: 'google',
                  options: { redirectTo: window.location.origin },
                });

                if (oauthError) {
                  setLoginError(getReadableSupabaseError(oauthError));
                }
              }}
              className="w-full py-3 bg-white text-zinc-950 rounded-xl font-bold hover:bg-zinc-200 transition-all flex items-center justify-center gap-3"
           >
             Sign in with Google
           </button>
           {loginError && (
             <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
               {loginError}
             </div>
           )}
          
          <button 
            onClick={() => setView('home')}
            className="mt-6 text-zinc-500 hover:text-white transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen relative overflow-hidden flex flex-col">
      {/* Overlay Header */}
      <div className="absolute top-0 inset-x-0 z-10 p-4 pointer-events-none">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-4 pointer-events-auto">
            <button 
              onClick={() => setView('home')}
              className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg text-white hover:bg-zinc-800"
            >
              <TreePine size={24} />
            </button>
            <div className="bg-zinc-900/80 backdrop-blur-md border border-zinc-800 px-4 py-2 rounded-xl">
              <h1 className="text-white font-bold">{loading ? 'Loading...' : family?.name || 'Family Tree'}</h1>
            </div>
          </div>

           <div className="flex flex-col items-end gap-2 pointer-events-auto">
            {shareStatus !== 'idle' && (
              <div className="text-xs text-zinc-300 bg-zinc-900/90 border border-zinc-700 rounded-lg px-3 py-1">
                {shareStatus === 'copied' && 'Share link copied'}
                {shareStatus === 'manual' && 'Copy the link from the prompt'}
                {shareStatus === 'error' && 'Family not loaded yet'}
              </div>
            )}
            <div className="flex gap-2">
            {isAdmin && (
              <>
                <button 
                  onClick={handleRenameFamily}
                  className="bg-zinc-900/80 backdrop-blur-md border border-zinc-800 text-white px-4 py-2 rounded-xl font-semibold hover:bg-zinc-800 flex items-center gap-2"
                >
                  <Pencil size={16} />
                  <span>Rename</span>
                </button>
                {persons.length === 0 && (
                  <button 
                    onClick={() => { setSelectedPerson(null); setIsModalOpen(true); }}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-xl font-semibold flex items-center gap-2 shadow-lg shadow-indigo-600/20"
                  >
                    <Plus size={18} />
                    <span>Add Person</span>
                  </button>
                )}
              </>
            )}
            {!isAdmin && (
              <button
                onClick={() => setView('login')}
                className="bg-zinc-900/80 backdrop-blur-md border border-zinc-800 text-white px-4 py-2 rounded-xl font-semibold hover:bg-zinc-800 flex items-center gap-2"
              >
                <LogIn size={16} />
                <span>Login</span>
              </button>
            )}
            <button
              onClick={handleShareTree}
              className="bg-zinc-900/80 backdrop-blur-md border border-zinc-800 text-white px-4 py-2 rounded-xl font-semibold hover:bg-zinc-800"
            >
              Share Tree
            </button>
            </div>
          </div>
        </div>
      </div>

      {pendingRelativeDraft && isAdmin && (
        <PendingRelativePanel
          draft={pendingRelativeDraft}
          onDraftFieldChange={handleDraftFieldChange}
          onToggleMarriedParents={(checked) =>
            setPendingRelativeDraft((prev) => (prev ? { ...prev, marriedParents: checked } : prev))
          }
          onCancel={() => setPendingRelativeDraft(null)}
          onSave={handleSavePendingRelative}
        />
      )}

      {loading ? (
        <div className="flex-1 bg-zinc-950 flex items-center justify-center">
           <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : error ? (
        <div className="flex-1 bg-zinc-950 flex items-center justify-center text-white">
          <div className="text-center max-w-md">
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-6 mb-4">
              <h3 className="font-bold text-red-400 mb-2">Connection Error</h3>
              <p className="text-zinc-300 text-sm mb-4">{error}</p>
              <div className="flex gap-3 justify-center">
                <button 
                  onClick={() => fetchData(family?.slug || getRequestedFamilySlug())}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg font-semibold transition-colors"
                >
                  Retry
                </button>
                <button 
                  onClick={() => setView('home')} 
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg font-semibold transition-colors"
                >
                  Back Home
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <FamilyTree 
          persons={persons} 
          relationships={relationships} 
          isAdmin={isAdmin}
          onPersonClick={handlePersonClick}
          onAddRelative={handleAddRelative}
        />
      )}

      <PersonModal 
        isOpen={isModalOpen} 
        onClose={() => { setIsModalOpen(false); setSelectedPerson(null); }}
        person={selectedPerson}
        isAdmin={isAdmin}
        onSave={handleSavePerson}
        onDelete={handleDeletePerson}
      />
    </div>
  );
}
