import type { Person } from '../lib/supabase';
import type { PendingRelativeDraft, DraftRelativePerson } from '../features/relativeDrafts';
const TODAY_ISO = new Date().toISOString().split('T')[0];

interface PendingRelativePanelProps {
  draft: PendingRelativeDraft;
  onDraftFieldChange: (
    cardIndex: number,
    field: keyof DraftRelativePerson,
    value: string | boolean
  ) => void;
  onToggleMarriedParents: (checked: boolean) => void;
  onCancel: () => void;
  onSave: () => void;
}

function getRelationLabel(relationType: PendingRelativeDraft['relationType']): string {
  if (relationType === 'PARENT') return 'Parents';
  if (relationType === 'SIBLING') return 'Sibling';
  if (relationType === 'SPOUSE') return 'Spouse';
  return 'Child';
}

export default function PendingRelativePanel({
  draft,
  onDraftFieldChange,
  onToggleMarriedParents,
  onCancel,
  onSave,
}: PendingRelativePanelProps) {
  return (
    <div className="absolute top-24 right-4 z-20 w-full max-w-md pointer-events-auto">
      <div className="rounded-2xl border border-zinc-700 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-white">Add {getRelationLabel(draft.relationType)}</h3>
          <p className="text-xs text-zinc-400">These are temporary cards and are saved to the database only after you click Save.</p>
        </div>

        <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-1">
          {draft.cards.map((card, index) => (
            <div key={index} className="rounded-xl border border-zinc-700 bg-zinc-950/70 p-3">
              <p className="mb-2 text-xs font-semibold text-zinc-300">
                {draft.relationType === 'PARENT' ? (index === 0 ? 'Father' : 'Mother') : `New ${draft.relationType.toLowerCase()}`}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={card.first_name}
                  onChange={(e) => onDraftFieldChange(index, 'first_name', e.target.value)}
                  placeholder="First name"
                  className="col-span-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white"
                />
                <input
                  type="text"
                  value={card.last_name}
                  onChange={(e) => onDraftFieldChange(index, 'last_name', e.target.value)}
                  placeholder="Last name"
                  className="col-span-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white"
                />
                <select
                  value={card.gender}
                  onChange={(e) => onDraftFieldChange(index, 'gender', e.target.value as Person['gender'])}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white"
                >
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="O">Other</option>
                </select>
                <input
                  type="date"
                  value={card.birth_date}
                  onChange={(e) => onDraftFieldChange(index, 'birth_date', e.target.value)}
                  max={TODAY_ISO}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white"
                />
                <label className="col-span-2 flex items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={card.is_living}
                    onChange={(e) => onDraftFieldChange(index, 'is_living', e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-700 bg-zinc-900"
                  />
                  Living
                </label>
                <textarea
                  value={card.bio}
                  onChange={(e) => onDraftFieldChange(index, 'bio', e.target.value)}
                  placeholder="Bio (optional)"
                  rows={2}
                  className="col-span-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          ))}
        </div>

        {draft.relationType === 'PARENT' && (
          <label className="mt-3 flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={draft.marriedParents}
              onChange={(e) => onToggleMarriedParents(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-700 bg-zinc-900"
            />
            Married
          </label>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-zinc-300 hover:text-white">
            Cancel
          </button>
          <button onClick={onSave} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
