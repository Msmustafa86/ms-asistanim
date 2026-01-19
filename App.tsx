import React, { useState, useEffect } from 'react';
import { Deal, Contact } from './types';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Deals } from './pages/Deals';
import { Contacts } from './pages/Contacts';
import { VoiceAssistant } from './components/VoiceAssistant';
import { Download, Upload, Check, AlertTriangle, ShieldAlert, ShieldCheck, Trash2, Smartphone, Share, PlusSquare, Menu } from 'lucide-react';
import { formatBytes } from './utils';

const STORAGE_KEY_DEALS = 'broker_deals_v1';
const STORAGE_KEY_CONTACTS = 'broker_contacts_v1';
const STORAGE_KEY_LAST_BACKUP = 'broker_last_backup_v1';
const STORAGE_LIMIT = 5 * 1024 * 1024; // Approx 5MB

// --- Sub-component for Settings ---
const SettingsView: React.FC<{
    storageUsage: number;
    lastBackup: number | null;
    onExport: () => void;
    onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onReset: () => void;
}> = ({ storageUsage, lastBackup, onExport, onImport, onReset }) => {
    const usagePercent = (storageUsage / STORAGE_LIMIT) * 100;
    const daysSinceBackup = lastBackup ? Math.floor((Date.now() - lastBackup) / (1000 * 60 * 60 * 24)) : null;

    return (
        <div className="max-w-2xl mx-auto space-y-6">
            
            {/* Install Guide Card */}
            <div className="bg-slate-900 text-white p-6 rounded-xl shadow-lg border border-slate-700">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-brand-500 rounded-lg text-white">
                        <Smartphone size={24} />
                    </div>
                    <div>
                        <h3 className="font-bold text-lg">Telefona Nasıl Yüklenir?</h3>
                        <p className="text-slate-300 text-sm">Bu uygulamayı iPhone veya Android telefonunuza uygulama olarak indirin.</p>
                    </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
                    <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
                        <h4 className="font-bold text-slate-100 mb-2 flex items-center gap-2">
                            <span className="text-xl">🍎</span> iPhone (iOS)
                        </h4>
                        <ol className="text-sm text-slate-300 space-y-2 list-decimal list-inside">
                            <li>Safari tarayıcısında bu sayfayı açın.</li>
                            <li>Ekranın altındaki <b>Paylaş</b> <Share size={14} className="inline mx-1" /> butonuna basın.</li>
                            <li>Açılan menüde aşağı kaydırın.</li>
                            <li><b>"Ana Ekrana Ekle"</b> <PlusSquare size={14} className="inline mx-1" /> seçeneğine basın.</li>
                            <li>Sağ üstten <b>"Ekle"</b> diyerek tamamlayın.</li>
                        </ol>
                    </div>

                    <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
                        <h4 className="font-bold text-slate-100 mb-2 flex items-center gap-2">
                            <span className="text-xl">🤖</span> Android
                        </h4>
                        <ol className="text-sm text-slate-300 space-y-2 list-decimal list-inside">
                            <li>Chrome tarayıcısında bu sayfayı açın.</li>
                            <li>Sağ üstteki <b>Üç Nokta</b> <Menu size={14} className="inline mx-1" /> menüsüne basın.</li>
                            <li><b>"Uygulamayı Yükle"</b> veya <b>"Ana Ekrana Ekle"</b> seçeneğine basın.</li>
                            <li>Gelen onayı kabul edin.</li>
                        </ol>
                    </div>
                </div>
            </div>

            {/* Health Status Card */}
            <div className={`p-6 rounded-xl border ${daysSinceBackup !== null && daysSinceBackup < 7 ? 'bg-green-50 border-green-200' : 'bg-orange-50 border-orange-200'} shadow-sm`}>
                <div className="flex items-center gap-3 mb-4">
                    {daysSinceBackup !== null && daysSinceBackup < 7 ? (
                        <ShieldCheck size={32} className="text-green-600" />
                    ) : (
                        <ShieldAlert size={32} className="text-orange-600" />
                    )}
                    <div>
                        <h3 className="font-bold text-lg text-slate-800">Veri Güvenliği Durumu</h3>
                        <p className="text-sm text-slate-600">
                            {daysSinceBackup === null
                                ? 'Henüz hiç yedek alınmamış.'
                                : `Son yedekleme: ${daysSinceBackup === 0 ? 'Bugün' : daysSinceBackup + ' gün önce'}`}
                        </p>
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="flex justify-between text-xs font-medium text-slate-500 uppercase tracking-wide">
                        <span>Hafıza Kullanımı</span>
                        <span>{formatBytes(storageUsage)} / ~5MB</span>
                    </div>
                    <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div
                            className={`h-full ${usagePercent > 80 ? 'bg-red-500' : 'bg-brand-500'}`}
                            style={{ width: `${Math.max(usagePercent, 1)}%` }}
                        ></div>
                    </div>
                </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h2 className="text-xl font-bold mb-4 text-slate-800">Yedekleme & Senkronizasyon</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <button
                        onClick={onExport}
                        className="flex items-center justify-center gap-3 p-4 border-2 border-brand-100 bg-brand-50 hover:bg-brand-100 rounded-xl transition-colors text-brand-700 font-semibold group"
                    >
                        <div className="p-2 bg-brand-200 rounded-full text-brand-700 group-hover:scale-110 transition-transform">
                            <Download size={24} />
                        </div>
                        <div className="text-left">
                            <div className="text-sm opacity-75">Cihazdan Al</div>
                            <div>Yedek İndir</div>
                        </div>
                    </button>

                    <label className="cursor-pointer flex items-center justify-center gap-3 p-4 border-2 border-blue-100 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors text-blue-700 font-semibold group">
                        <div className="p-2 bg-blue-200 rounded-full text-blue-700 group-hover:scale-110 transition-transform">
                            <Upload size={24} />
                        </div>
                        <div className="text-left">
                            <div className="text-sm opacity-75">Cihaza Yükle</div>
                            <div>Yedek Dosyası Seç</div>
                        </div>
                        <input type="file" accept=".json" onChange={onImport} className="hidden" />
                    </label>
                </div>
            </div>

            {/* Danger Zone */}
            <div className="bg-red-50 p-6 rounded-xl border border-red-100 mt-8">
                <h3 className="font-bold text-red-800 mb-2">Tehlikeli Bölge</h3>
                <button
                    onClick={onReset}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white border border-red-200 text-red-600 hover:bg-red-600 hover:text-white rounded-lg transition-colors font-semibold"
                >
                    <Trash2 size={20} />
                    Tüm Verileri Temizle / Fabrika Ayarlarına Dön
                </button>
            </div>
        </div>
    );
};

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [deals, setDeals] = useState<Deal[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [lastBackup, setLastBackup] = useState<number | null>(null);
  const [notification, setNotification] = useState<{msg: string, type: 'success' | 'error' | 'warning'} | null>(null);

  // Filter state
  const [filterPacker, setFilterPacker] = useState('all');
  const [filterBuyer, setFilterBuyer] = useState('all');

  // Storage Stats
  const [storageUsage, setStorageUsage] = useState(0);

  // Load Data
  useEffect(() => {
    const savedDeals = localStorage.getItem(STORAGE_KEY_DEALS);
    const savedContacts = localStorage.getItem(STORAGE_KEY_CONTACTS);
    const savedBackup = localStorage.getItem(STORAGE_KEY_LAST_BACKUP);

    if (savedDeals) setDeals(JSON.parse(savedDeals));
    if (savedContacts) setContacts(JSON.parse(savedContacts));
    if (savedBackup) setLastBackup(parseInt(savedBackup, 10));

    if (savedBackup) {
      const daysSince = (Date.now() - parseInt(savedBackup, 10)) / (1000 * 60 * 60 * 24);
      if (daysSince > 7) {
        setTimeout(() => {
            showNotification('Verilerinizi yedeklemeyeli 1 haftadan fazla oldu. Lütfen Veri Yönetimi menüsünden yedek alınız.', 'warning');
        }, 2000);
      }
    } else {
       setTimeout(() => {
        showNotification('Hoşgeldiniz! Veri güvenliğiniz için düzenli olarak yedek almayı unutmayın.', 'warning');
       }, 3000);
    }
  }, []);

  // Save Data
  useEffect(() => {
    const dealsStr = JSON.stringify(deals);
    const contactsStr = JSON.stringify(contacts);
    
    localStorage.setItem(STORAGE_KEY_DEALS, dealsStr);
    localStorage.setItem(STORAGE_KEY_CONTACTS, contactsStr);

    const totalBytes = new Blob([dealsStr, contactsStr]).size;
    setStorageUsage(totalBytes);
  }, [deals, contacts]);

  useEffect(() => {
    if (lastBackup) {
      localStorage.setItem(STORAGE_KEY_LAST_BACKUP, lastBackup.toString());
    }
  }, [lastBackup]);

  const showNotification = (msg: string, type: 'success' | 'error' | 'warning') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 5000);
  };

  const handleAddDeal = (deal: Deal) => {
    setDeals(prev => [deal, ...prev]);
    showNotification('Kontrat başarıyla eklendi', 'success');
  };

  const handleUpdateDeal = (updatedDeal: Deal) => {
    setDeals(deals.map(d => d.id === updatedDeal.id ? updatedDeal : d));
    showNotification('Kontrat güncellendi', 'success');
  };
  
  const handleBulkUpdateDeals = (updatedDeals: Deal[]) => {
      const updateMap = new Map(updatedDeals.map(d => [d.id, d]));
      setDeals(prev => prev.map(d => updateMap.has(d.id) ? updateMap.get(d.id)! : d));
      showNotification(`${updatedDeals.length} kontrat güncellendi`, 'success');
  };

  const handleDeleteDeal = (id: string) => {
    setDeals(deals.filter(d => d.id !== id));
    showNotification('Kontrat silindi', 'success');
  };

  const handleAddContact = (contact: Contact) => {
    setContacts(prev => [...prev, contact]);
    showNotification('Kişi eklendi', 'success');
  };

  const handleDeleteContact = (id: string) => {
    setContacts(contacts.filter(c => c.id !== id));
    showNotification('Kişi silindi', 'success');
  };

  const handleJumpToContact = (id: string, type: 'packer' | 'buyer') => {
      setFilterPacker('all');
      setFilterBuyer('all');
      if (type === 'packer') setFilterPacker(id);
      else setFilterBuyer(id);
      setActiveTab('deals');
  };

  const handleExport = () => {
    const data = {
      version: 1,
      date: new Date().toISOString(),
      deals,
      contacts
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `broker_backup_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    setLastBackup(Date.now());
    showNotification('Yedek dosyası indirildi. Lütfen bu dosyayı saklayın.', 'success');
  };

  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        if (json.deals && json.contacts) {
          if(window.confirm('Mevcut verilerin üzerine bu yedek dosyası yazılacak. Emin misiniz?')) {
            setDeals(json.deals);
            setContacts(json.contacts);
            setLastBackup(Date.now());
            showNotification('Veriler başarıyla yüklendi!', 'success');
          }
        } else {
          showNotification('Geçersiz dosya formatı.', 'error');
        }
      } catch (err) {
        showNotification('Dosya okuma hatası.', 'error');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleResetData = () => {
      if (window.confirm('Tüm veriler kalıcı olarak silinecek. Emin misiniz?')) {
          setDeals([]);
          setContacts([]);
          localStorage.removeItem(STORAGE_KEY_DEALS);
          localStorage.removeItem(STORAGE_KEY_CONTACTS);
          localStorage.removeItem(STORAGE_KEY_LAST_BACKUP);
          setLastBackup(null);
          showNotification('Veriler sıfırlandı.', 'success');
      }
  };

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {notification && (
        <div className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 text-white animate-bounce 
            ${notification.type === 'success' ? 'bg-green-600' : notification.type === 'error' ? 'bg-red-600' : 'bg-orange-500'}`}>
           {notification.type === 'success' ? <Check size={18} /> : <AlertTriangle size={18} />}
           {notification.msg}
        </div>
      )}

      <VoiceAssistant 
        contacts={contacts} 
        deals={deals} 
        onAddDeal={handleAddDeal} 
        onAddContact={handleAddContact} 
        onDeleteDeal={handleDeleteDeal}
      />

      {activeTab === 'dashboard' && (
          <Dashboard 
            deals={deals} 
            contacts={contacts} 
            onJumpToContact={handleJumpToContact} 
          />
      )}
      {activeTab === 'deals' && (
        <Deals 
          deals={deals} 
          contacts={contacts} 
          onAddDeal={handleAddDeal} 
          onUpdateDeal={handleUpdateDeal}
          onDeleteDeal={handleDeleteDeal}
          onBulkUpdateDeals={handleBulkUpdateDeals}
          filterPacker={filterPacker}
          setFilterPacker={setFilterPacker}
          filterBuyer={filterBuyer}
          setFilterBuyer={setFilterBuyer}
        />
      )}
      {activeTab === 'contacts' && (
        <Contacts 
          contacts={contacts} 
          onAddContact={handleAddContact} 
          onDeleteContact={handleDeleteContact}
        />
      )}
      {activeTab === 'settings' && (
          <SettingsView 
            storageUsage={storageUsage} 
            lastBackup={lastBackup} 
            onExport={handleExport} 
            onImport={handleImport} 
            onReset={handleResetData}
          />
      )}
    </Layout>
  );
};

export default App;