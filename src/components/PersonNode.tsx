import { memo } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { User, Heart, Baby, Users, UserPlus } from 'lucide-react';
import { cn } from '../utils/cn';

export interface PersonNodeData {
  label: string;
  firstName: string;
  lastName: string | null;
  gender: 'M' | 'F' | 'O';
  isLiving: boolean;
  birthDate?: string;
  deathDate?: string;
  imageUrl?: string | null;
  email?: string;
  isSingle?: boolean;
  hasParents?: boolean;
  isAdmin?: boolean;
  onAddRelative?: (personId: string, type: 'PARENT' | 'SPOUSE' | 'CHILD' | 'SIBLING') => void;
  onEdit?: (personId: string) => void;
}

const MaleUserIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
    <circle cx="12" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.8" />
    <path d="M6.5 19.25a5.5 5.5 0 0 1 11 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M16.75 4.25h3v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M14.5 9.5 19.75 4.25" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const FemaleUserIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
    <circle cx="12" cy="7.5" r="3.25" stroke="currentColor" strokeWidth="1.8" />
    <path d="M6.5 16.75a5.5 5.5 0 0 1 11 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 16.25v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M9.5 19.5h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const PersonNode = ({ data, id, selected }: NodeProps<PersonNodeData>) => {
  const genderColor = data.gender === 'M' ? 'border-blue-500' : data.gender === 'F' ? 'border-pink-500' : 'border-gray-500';
  const genderBg = data.gender === 'M' ? 'bg-blue-500/10' : data.gender === 'F' ? 'bg-pink-500/10' : 'bg-gray-500/10';
  const FallbackIcon = data.gender === 'M' ? MaleUserIcon : data.gender === 'F' ? FemaleUserIcon : User;

  return (
    <div className={cn(
      "relative w-[200px] h-[176px] px-4 py-3 rounded-xl border-2 bg-zinc-900 text-white shadow-2xl transition-all duration-300",
      genderColor,
      selected ? "ring-4 ring-white/20 scale-105" : "scale-100",
      !data.isLiving && "opacity-80"
    )}>
      {/* Handles */}
      <Handle type="target" position={Position.Top} className="w-3 h-3 opacity-0" />
      <Handle type="source" position={Position.Bottom} className="w-3 h-3 opacity-0" />
      
      {/* Left/Right handles for spouse connectors */}
      <Handle type="target" position={Position.Left} id="spouse-left" className="w-2 h-2 opacity-0" />
      <Handle type="source" position={Position.Left} id="spouse-left" className="w-2 h-2 opacity-0" />
      <Handle type="target" position={Position.Right} id="spouse-right" className="w-2 h-2 opacity-0" />
      <Handle type="source" position={Position.Right} id="spouse-right" className="w-2 h-2 opacity-0" />

      <div className="flex flex-col items-center gap-2">
        {/* Profile Image */}
        <div className={cn(
          "w-16 h-16 rounded-full border-2 overflow-hidden flex items-center justify-center",
          genderColor,
          genderBg
        )}>
          {data.imageUrl ? (
            <img src={data.imageUrl} alt={data.firstName} className="w-full h-full object-cover" />
          ) : (
            <FallbackIcon className={cn("w-8 h-8", data.gender === 'M' ? "text-blue-400" : data.gender === 'F' ? "text-pink-400" : "text-gray-400")} />
          )}
        </div>

        {/* Name & Info */}
        <div className="text-center">
          <div className="font-bold text-sm leading-tight">
            {data.firstName} {data.lastName}
          </div>
          <div className="text-[10px] text-zinc-400 mt-1 flex flex-col">
             <span>{data.isLiving ? 'Living' : 'Deceased'}</span>
             <span>Status: {data.isSingle ? 'Single' : 'Married'}</span>
             {data.isLiving && data.email && <span>{data.email}</span>}
             {data.birthDate && (
                <span>
                  {new Date(data.birthDate).getFullYear()}
                  {data.deathDate ? ` - ${new Date(data.deathDate).getFullYear()}` : ''}
                </span>
              )}
          </div>
        </div>
      </div>

      {/* Admin Controls */}
      {data.isAdmin && (
        <div className="absolute -right-2 -top-2 flex flex-col gap-1">
          {!data.hasParents && (
            <button 
              onClick={(e) => { e.stopPropagation(); data.onAddRelative?.(id, 'PARENT'); }}
              className="p-1 bg-zinc-800 border border-zinc-700 rounded-full hover:bg-zinc-700 text-zinc-400 hover:text-white"
              title="Add Parents"
            >
              <UserPlus size={12} />
            </button>
          )}
          <button 
            onClick={(e) => { e.stopPropagation(); data.onAddRelative?.(id, 'CHILD'); }}
            className="p-1 bg-zinc-800 border border-zinc-700 rounded-full hover:bg-zinc-700 text-zinc-400 hover:text-white"
            title="Add Child"
          >
            <Baby size={12} />
          </button>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              if (!data.hasParents) return;
              data.onAddRelative?.(id, 'SIBLING');
            }}
            disabled={!data.hasParents}
            className="p-1 bg-zinc-800 border border-zinc-700 rounded-full hover:bg-zinc-700 text-zinc-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
            title={data.hasParents ? 'Add Sibling' : 'Add parents first'}
          >
            <Users size={12} />
          </button>
          {!data.isSingle && (
            <button 
              onClick={(e) => { e.stopPropagation(); data.onAddRelative?.(id, 'SPOUSE'); }}
              className="p-1 bg-zinc-800 border border-zinc-700 rounded-full hover:bg-zinc-700 text-zinc-400 hover:text-white"
              title="Add Spouse"
            >
              <Heart size={12} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default memo(PersonNode);
