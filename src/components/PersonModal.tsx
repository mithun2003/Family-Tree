import React, { useState, useEffect } from 'react';
import { X, Save, Trash2, Camera } from 'lucide-react';
import { Person, supabase } from '../lib/supabase';

export type PersonFormData = Partial<Person>;
const TODAY_ISO = new Date().toISOString().split('T')[0];

interface PersonModalProps {
  person: Person | null;
  isOpen: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onSave: (data: PersonFormData) => void;
  onDelete?: (id: string) => void;
}

const PersonModal: React.FC<PersonModalProps> = ({
  person,
  isOpen,
  isAdmin,
  onClose,
  onSave,
  onDelete
}) => {
  const [formData, setFormData] = useState<PersonFormData>({
    is_single: false,
    email: '',
    phone: '',
    address: '',
  });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (person) {
      setFormData(person);
    } else {
      setFormData({
        first_name: '',
        last_name: '',
        gender: 'M',
        is_living: true,
        birth_date: null,
        death_date: null,
        bio: '',
        is_single: true,
        email: null,
        phone: null,
        address: null,
      });
    }
    setUploadError(null);
  }, [person, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    const val = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;
    setFormData(prev => ({ ...prev, [name]: val }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Image must be less than 5MB');
      return;
    }

    try {
      setUploading(true);
      setUploadError(null);

      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `profiles/${fileName}`;

      const { error: uploadErr } = await supabase.storage
        .from('family-tree-profiles')
        .upload(filePath, file, { upsert: true });

      if (uploadErr) throw uploadErr;

      const { data } = supabase.storage
        .from('family-tree-profiles')
        .getPublicUrl(filePath);

      setFormData(prev => ({ ...prev, profile_image_url: data.publicUrl }));
    } catch (err: any) {
      setUploadError(err.message || 'Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-zinc-800">
          <h2 className="text-xl font-bold text-white">
            {isAdmin ? (person ? 'Edit Person' : 'Add Person') : 'Person Details'}
          </h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-white transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Profile Image (Read-only or Upload Placeholder) */}
            <div className="md:col-span-2 flex flex-col items-center gap-4 mb-4">
               <div className="relative group">
                 <div className="w-32 h-32 rounded-full border-4 border-zinc-800 overflow-hidden bg-zinc-800">
                    {formData.profile_image_url ? (
                      <img src={formData.profile_image_url} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600">
                        <Camera size={48} />
                      </div>
                    )}
                 </div>
                 {isAdmin && (
                   <>
                     <input
                       type="file"
                       accept="image/*"
                       onChange={handleImageUpload}
                       disabled={uploading}
                       id="image-upload"
                       className="hidden"
                     />
                     <label
                       htmlFor="image-upload"
                       className="absolute bottom-0 right-0 p-2 bg-indigo-600 rounded-full text-white shadow-lg hover:bg-indigo-500 transition-colors cursor-pointer disabled:opacity-50"
                     >
                       <Camera size={16} />
                     </label>
                   </>
                 )}
               </div>
                {uploadError && (
                  <p className="text-sm text-red-400">{uploadError}</p>
                )}
                {uploading && (
                  <p className="text-sm text-indigo-400">Uploading...</p>
                )}
               {!isAdmin && formData.profile_image_url === null && (
                 <p className="text-sm text-zinc-500 italic">No image uploaded</p>
               )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-500 uppercase">First Name</label>
              <input
                type="text"
                name="first_name"
                value={formData.first_name || ''}
                onChange={handleChange}
                disabled={!isAdmin}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-500 uppercase">Last Name</label>
              <input
                type="text"
                name="last_name"
                value={formData.last_name || ''}
                onChange={handleChange}
                disabled={!isAdmin}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-500 uppercase">Gender</label>
              <select
                name="gender"
                value={formData.gender || 'M'}
                onChange={handleChange}
                disabled={!isAdmin}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
                <option value="O">Other</option>
              </select>
            </div>
<div className="space-y-1">
                <div className="text-xs font-semibold text-zinc-500 uppercase h-4"></div>

            <div className="md:col-span-2 flex flex-wrap items-center gap-6 pt-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="is_living"
                  name="is_living"
                  checked={formData.is_living || false}
                  onChange={handleChange}
                  disabled={!isAdmin}
                  className="w-4 h-4 rounded border-zinc-700 bg-zinc-800 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
                />
                <span className="text-sm text-zinc-300">Living</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="is_single"
                  name="is_single"
                  checked={formData.is_single || false}
                  onChange={handleChange}
                  disabled={!isAdmin}
                  className="w-4 h-4 rounded border-zinc-700 bg-zinc-800 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
                />
                <span className="text-sm text-zinc-300">Single</span>
              </label>
            </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-500 uppercase">Birth Date</label>
              <input
                type="date"
                name="birth_date"
                value={formData.birth_date || ''}
                onChange={handleChange}
                max={TODAY_ISO}
                disabled={!isAdmin}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
              />
            </div>

            {!formData.is_living && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500 uppercase">Death Date</label>
                <input
                  type="date"
                  name="death_date"
                  value={formData.death_date || ''}
                  onChange={handleChange}
                  disabled={!isAdmin}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>
            )}

            {formData.is_living && (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-500 uppercase">Email</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email ?? ''}
                    onChange={handleChange}
                    disabled={!isAdmin}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-500 uppercase">Phone</label>
                  <input
                    type="text"
                    name="phone"
                    value={formData.phone ?? ''}
                    onChange={handleChange}
                    disabled={!isAdmin}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-zinc-500 uppercase">Address</label>
                  <input
                    type="text"
                    name="address"
                    value={formData.address ?? ''}
                    onChange={handleChange}
                    disabled={!isAdmin}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  />
                </div>
              </>
            )}

            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-zinc-500 uppercase">Biography</label>
              <textarea
                name="bio"
                value={formData.bio || ''}
                onChange={handleChange}
                disabled={!isAdmin}
                rows={3}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
              />
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className="p-6 border-t border-zinc-800 flex items-center justify-between bg-zinc-900/50">
            {person && onDelete ? (
              <button 
                onClick={() => onDelete(person.id)}
                className="flex items-center gap-2 px-4 py-2 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
              >
                <Trash2 size={18} />
                <span>Delete</span>
              </button>
            ) : <div></div>}
            
            <div className="flex items-center gap-3">
              <button 
                onClick={onClose}
                className="px-4 py-2 text-zinc-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={() => onSave(formData)}
                className="flex items-center gap-2 px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg shadow-lg shadow-indigo-600/20 transition-all"
              >
                <Save size={18} />
                <span>Save</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PersonModal;
