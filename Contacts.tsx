import React, { useState } from 'react';
import { Contact, ContactType } from '../types';
import { generateId } from '../utils';
import { UserPlus, Trash, MapPin, Building, ShoppingBag } from 'lucide-react';

interface ContactsProps {
  contacts: Contact[];
  onAddContact: (contact: Contact) => void;
  onDeleteContact: (id: string) => void;
}

export const Contacts: React.FC<ContactsProps> = ({ contacts, onAddContact, onDeleteContact }) => {
  const [newContactName, setNewContactName] = useState('');
  const [newContactCountry, setNewContactCountry] = useState('');
  const [newContactType, setNewContactType] = useState<ContactType>('packer');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName) return;

    onAddContact({
      id: generateId(),
      name: newContactName,
      country: newContactCountry,
      type: newContactType
    });

    setNewContactName('');
    setNewContactCountry('');
  };

  const packers = contacts.filter(c => c.type === 'packer');
  const buyers = contacts.filter(c => c.type === 'buyer');

  const ContactList = ({ title, list, icon: Icon, colorClass }: any) => (
    <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
      <div className={`p-4 border-b border-slate-100 flex items-center gap-2 ${colorClass} bg-opacity-10`}>
        <Icon className={colorClass} size={20} />
        <h3 className="font-bold text-slate-800">{title} ({list.length})</h3>
      </div>
      <div className="divide-y divide-slate-100">
        {list.length === 0 && <p className="p-4 text-slate-400 text-sm italic">Henüz kayıt yok.</p>}
        {list.map((c: Contact) => (
          <div key={c.id} className="p-4 flex items-center justify-between group hover:bg-slate-50">
             <div>
                <p className="font-medium text-slate-800">{c.name}</p>
                {c.country && (
                    <div className="flex items-center gap-1 text-xs text-slate-500 mt-1">
                        <MapPin size={12} />
                        {c.country}
                    </div>
                )}
             </div>
             <button 
                onClick={() => { if(window.confirm('Bu kişiyi silmek istiyor musunuz?')) onDeleteContact(c.id); }}
                className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
             >
                <Trash size={18} />
             </button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Add New Form */}
      <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200">
        <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <UserPlus size={20} className="text-brand-600" />
            Yeni Kişi Ekle
        </h3>
        <form onSubmit={handleAdd} className="flex flex-col md:flex-row gap-4 items-end">
          <div className="flex-1 w-full">
            <label className="block text-xs font-medium text-slate-500 mb-1">Firma Adı</label>
            <input 
              type="text" required 
              className="w-full border rounded-md p-2"
              placeholder="Örn: Super Nuts LLC"
              value={newContactName} onChange={e => setNewContactName(e.target.value)}
            />
          </div>
          <div className="w-full md:w-1/4">
            <label className="block text-xs font-medium text-slate-500 mb-1">Ülke</label>
            <input 
              type="text" 
              className="w-full border rounded-md p-2"
              placeholder="Örn: USA"
              value={newContactCountry} onChange={e => setNewContactCountry(e.target.value)}
            />
          </div>
          <div className="w-full md:w-1/4">
            <label className="block text-xs font-medium text-slate-500 mb-1">Tip</label>
            <select 
              className="w-full border rounded-md p-2 bg-white"
              value={newContactType} onChange={e => setNewContactType(e.target.value as ContactType)}
            >
              <option value="packer">Tedarikçi (Packer)</option>
              <option value="buyer">Alıcı (Buyer)</option>
            </select>
          </div>
          <button type="submit" className="w-full md:w-auto px-6 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-md font-medium">
            Ekle
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <ContactList title="Tedarikçiler" list={packers} icon={Building} colorClass="text-blue-600" />
        <ContactList title="Alıcılar" list={buyers} icon={ShoppingBag} colorClass="text-purple-600" />
      </div>
    </div>
  );
};