import React, { useState, useMemo, useRef } from 'react';
import { Deal, Contact, FeeType, Unit } from '../types';
import { calculateDealFinancials, calculateEffectivePercentage, generateShareText, formatCurrency, formatDate, generateId, formatNumber, fileToBase64 } from '../utils';
import { Plus, Search, CheckCircle, XCircle, Trash2, Edit2, Calculator, Share2, Camera, Loader2, Sparkles, CheckSquare, Square, X, Printer, Download, Save, ChevronLeft } from 'lucide-react';
import { GoogleGenAI } from "@google/genai";

interface DealsProps {
  deals: Deal[];
  contacts: Contact[];
  onAddDeal: (deal: Deal) => void;
  onUpdateDeal: (deal: Deal) => void;
  onBulkUpdateDeals: (deals: Deal[]) => void;
  onDeleteDeal: (id: string) => void;
  // Lifted state props
  filterPacker: string;
  setFilterPacker: (id: string) => void;
  filterBuyer: string;
  setFilterBuyer: (id: string) => void;
}

export const Deals: React.FC<DealsProps> = ({ 
    deals, contacts, onAddDeal, onUpdateDeal, onBulkUpdateDeals, onDeleteDeal,
    filterPacker, setFilterPacker, filterBuyer, setFilterBuyer
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);
  const [printingDeal, setPrintingDeal] = useState<Deal | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Selection State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  // Local Filter
  const [searchTerm, setSearchTerm] = useState('');

  // Form State (Default Values)
  const initialFormState: Omit<Deal, 'id' | 'createdAt'> = {
    date: new Date().toISOString().split('T')[0],
    contractNo: '',
    packerId: '',
    buyerId: '',
    product: { name: 'Ceviz', variety: '', caliber: '' },
    quantity: 0,
    quantityUnit: 'kg',
    containerCount: 1,
    price: 0,
    priceUnit: 'kg',
    brokerage: {
      payer: 'packer',
      feeType: 'percent',
      feeValue: 0,
      extraFee: 0,
      isPaid: false
    },
    notes: ''
  };

  const [formData, setFormData] = useState<Omit<Deal, 'id' | 'createdAt'>>(initialFormState);

  // Filter Logic
  const filteredDeals = useMemo(() => {
    return deals.filter(deal => {
      const matchesPacker = filterPacker === 'all' || deal.packerId === filterPacker;
      const matchesBuyer = filterBuyer === 'all' || deal.buyerId === filterBuyer;
      const matchesSearch = searchTerm === '' || 
        deal.contractNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        deal.product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (deal.notes && deal.notes.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchesPacker && matchesBuyer && matchesSearch;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [deals, filterPacker, filterBuyer, searchTerm]);

  const openModal = (deal?: Deal) => {
    if (deal) {
      setEditingDeal(deal);
      setFormData({ ...deal });
    } else {
      setEditingDeal(null);
      setFormData(initialFormState);
    }
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingDeal) {
      onUpdateDeal({ ...editingDeal, ...formData });
    } else {
      onAddDeal({
        id: generateId(),
        createdAt: Date.now(),
        ...formData
      });
    }
    setIsModalOpen(false);
  };

  const handleShare = (deal: Deal, packerName: string, buyerName: string) => {
    const financials = calculateDealFinancials(deal);
    const text = generateShareText(deal, packerName, buyerName, financials);
    navigator.clipboard.writeText(text);
    setCopiedId(deal.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handlePrint = (deal: Deal) => {
      setPrintingDeal(deal);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Safety check for API key before processing
    if (!process.env.API_KEY) {
        alert("Bu özellik için Google Gemini API Anahtarı gereklidir.");
        return;
    }

    try {
        setIsScanning(true);
        const base64 = await fileToBase64(file);
        
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        // Construct a context-aware prompt with existing contact names
        const packerNames = contacts.filter(c => c.type === 'packer').map(c => c.name).join(', ');
        const buyerNames = contacts.filter(c => c.type === 'buyer').map(c => c.name).join(', ');

        const prompt = `Analyze this brokerage contract/invoice image. Extract the following details into JSON format:
        - date (YYYY-MM-DD)
        - contractNo
        - packerName (Try to match one of these: ${packerNames})
        - buyerName (Try to match one of these: ${buyerNames})
        - productName (e.g., Ceviz, Walnut, Almond)
        - productVariety (e.g., Chandler, Serr)
        - productCaliber (e.g., Jumbo, 30-32)
        - quantity (numeric)
        - quantityUnit (kg or lb)
        - containerCount (numeric)
        - price (numeric)
        - priceUnit (kg or lb)
        - notes (any payment terms or extra info)
        
        If a field is not found, leave it null or empty string. Return ONLY the JSON object.`;

        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: {
                parts: [
                    { inlineData: { mimeType: file.type, data: base64 } },
                    { text: prompt }
                ]
            },
            config: {
                responseMimeType: "application/json"
            }
        });

        if (response.text) {
            const data = JSON.parse(response.text);
            
            // Fuzzy match logic (simplified)
            let foundPackerId = '';
            let foundBuyerId = '';

            if (data.packerName) {
                const match = contacts.find(c => c.type === 'packer' && c.name.toLowerCase().includes(data.packerName.toLowerCase()));
                if (match) foundPackerId = match.id;
            }
            if (data.buyerName) {
                 const match = contacts.find(c => c.type === 'buyer' && c.name.toLowerCase().includes(data.buyerName.toLowerCase()));
                 if (match) foundBuyerId = match.id;
            }

            setFormData(prev => ({
                ...prev,
                date: data.date || prev.date,
                contractNo: data.contractNo || prev.contractNo,
                packerId: foundPackerId || prev.packerId, // Keep existing if not found to avoid reset
                buyerId: foundBuyerId || prev.buyerId,
                product: {
                    name: data.productName || prev.product.name,
                    variety: data.productVariety || prev.product.variety,
                    caliber: data.productCaliber || prev.product.caliber
                },
                quantity: data.quantity || prev.quantity,
                quantityUnit: (data.quantityUnit?.toLowerCase().includes('lb') ? 'lb' : 'kg') as Unit,
                containerCount: data.containerCount || prev.containerCount,
                price: data.price || prev.price,
                priceUnit: (data.priceUnit?.toLowerCase().includes('lb') ? 'lb' : 'kg') as Unit,
                notes: data.notes || prev.notes
            }));
        }

    } catch (err) {
        console.error("Scan failed", err);
        alert("Tarama sırasında bir hata oluştu veya net bir görüntü alınamadı.");
    } finally {
        setIsScanning(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Selection Logic
  const toggleSelection = (id: string) => {
      const newSet = new Set(selectedIds);
      if (newSet.has(id)) {
          newSet.delete(id);
      } else {
          newSet.add(id);
      }
      setSelectedIds(newSet);
  };

  const clearSelection = () => {
      setSelectedIds(new Set());
  };

  const handleBulkPayment = () => {
      if (selectedIds.size === 0) return;
      
      const dealsToUpdate = deals
        .filter(d => selectedIds.has(d.id))
        .map(d => ({
            ...d,
            brokerage: { ...d.brokerage, isPaid: true }
        }));
      
      onBulkUpdateDeals(dealsToUpdate);
      clearSelection();
  };

  // Helper for realtime calculation in form
  const previewFinancials = useMemo(() => {
    // Create a temporary deal object to calc
    const tempDeal = { ...formData, id: 'temp', createdAt: 0 } as Deal;
    return calculateDealFinancials(tempDeal);
  }, [formData]);

  const packers = contacts.filter(c => c.type === 'packer');
  const buyers = contacts.filter(c => c.type === 'buyer');

  return (
    <div className="space-y-6 pb-20">
      {/* Controls */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center bg-white p-4 rounded-lg shadow-sm">
        <div className="flex flex-1 gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:max-w-xs">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={18} />
            <input 
              type="text"
              placeholder="Ara: Kontrat No, Ürün..."
              className="pl-10 pr-4 py-2 border rounded-md w-full focus:ring-2 focus:ring-brand-500 outline-none"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
          <select 
            className="border rounded-md px-3 py-2 bg-white"
            value={filterPacker}
            onChange={e => setFilterPacker(e.target.value)}
          >
            <option value="all">Tüm Tedarikçiler</option>
            {packers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select 
            className="border rounded-md px-3 py-2 bg-white"
            value={filterBuyer}
            onChange={e => setFilterBuyer(e.target.value)}
          >
            <option value="all">Tüm Alıcılar</option>
            {buyers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        
        <button 
          onClick={() => openModal()} 
          className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-md flex items-center gap-2 font-medium w-full md:w-auto justify-center shadow-sm transition-colors"
        >
          <Plus size={20} />
          Yeni Kontrat
        </button>
      </div>

      {/* List View */}
      <div className="grid grid-cols-1 gap-4">
        {filteredDeals.length === 0 ? (
          <div className="text-center py-12 text-slate-500 bg-white rounded-lg border border-dashed border-slate-300">
            Kayıt bulunamadı. Yeni bir işlem ekleyin veya filtreleri temizleyin.
          </div>
        ) : (
          filteredDeals.map(deal => {
            const financials = calculateDealFinancials(deal);
            const packer = contacts.find(c => c.id === deal.packerId)?.name || 'Unknown';
            const buyer = contacts.find(c => c.id === deal.buyerId)?.name || 'Unknown';
            const effectivePercent = calculateEffectivePercentage(financials);
            const isSelected = selectedIds.has(deal.id);

            return (
              <div 
                key={deal.id} 
                className={`bg-white rounded-lg shadow-sm border p-4 transition-all ${
                    isSelected ? 'border-brand-500 bg-brand-50/30' : 'border-slate-200 hover:border-brand-300'
                }`}
              >
                <div className="flex gap-4">
                  {/* Checkbox Column */}
                  <div className="pt-1">
                      <button 
                        onClick={(e) => { e.stopPropagation(); toggleSelection(deal.id); }}
                        className={`p-1 rounded hover:bg-slate-100 transition-colors ${isSelected ? 'text-brand-600' : 'text-slate-300'}`}
                      >
                          {isSelected ? <CheckSquare size={24} /> : <Square size={24} />}
                      </button>
                  </div>

                  <div className="flex flex-col md:flex-row justify-between gap-4 flex-1">
                    {/* Left: Basic Info */}
                    <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2 text-sm text-slate-500">
                        <span>{formatDate(deal.date)}</span>
                        {deal.contractNo && (
                            <>
                            <span className="w-1 h-1 bg-slate-400 rounded-full"></span>
                            <span className="font-mono bg-slate-100 px-1 rounded">#{deal.contractNo}</span>
                            </>
                        )}
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-lg font-semibold text-slate-800">
                        <span>{packer}</span>
                        <span className="hidden sm:inline text-slate-300">→</span>
                        <span className="sm:hidden text-slate-400 text-xs">kime</span>
                        <span>{buyer}</span>
                        </div>
                        <div className="text-slate-600">
                        <span className="font-medium text-brand-700">{deal.product.name}</span>
                        {deal.product.variety && <span className="text-slate-500"> • {deal.product.variety}</span>}
                        {deal.product.caliber && <span className="text-slate-500"> • {deal.product.caliber}</span>}
                        </div>
                        {deal.notes && (
                        <div className="text-sm text-slate-500 italic bg-slate-50 p-2 rounded border border-slate-100">
                            "{deal.notes}"
                        </div>
                        )}
                        <div className="flex gap-4 text-sm text-slate-600 mt-1">
                        <div className="bg-slate-50 px-2 py-1 rounded border">
                            {deal.containerCount} Konteyner
                        </div>
                        <div className="bg-slate-50 px-2 py-1 rounded border">
                            {formatNumber(deal.quantity)} {deal.quantityUnit}
                        </div>
                        </div>
                    </div>

                    {/* Right: Financials */}
                    <div className="flex flex-col md:items-end justify-center space-y-2 border-t md:border-t-0 md:border-l border-slate-100 pt-3 md:pt-0 md:pl-4 min-w-[200px]">
                        <div className="text-sm text-slate-500">Komisyon ({deal.brokerage.payer === 'packer' ? 'Tedarikçi' : 'Alıcı'})</div>
                        <div className="flex items-baseline gap-2">
                            <span className={`text-xl font-bold ${deal.brokerage.isPaid ? 'text-green-600' : 'text-orange-600'}`}>
                                {formatCurrency(financials.brokerageAmountUsd)}
                            </span>
                            <span className="text-xs text-slate-400 font-medium">
                                (%{effectivePercent})
                            </span>
                        </div>

                        <div className="flex items-center gap-2 mt-1">
                            <button 
                            onClick={(e) => {
                                e.stopPropagation();
                                onUpdateDeal({
                                    ...deal,
                                    brokerage: { ...deal.brokerage, isPaid: !deal.brokerage.isPaid }
                                });
                            }}
                            className={`text-xs px-2 py-1 rounded-full flex items-center gap-1 border transition-all active:scale-95 ${
                                deal.brokerage.isPaid 
                                ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' 
                                : 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
                            }`}
                            >
                            {deal.brokerage.isPaid ? <CheckCircle size={12} /> : <Calculator size={12} />}
                            {deal.brokerage.isPaid ? 'Tahsil Edildi' : 'Ödeme Bekliyor'}
                            </button>
                        </div>
                        
                        <div className="flex gap-2 mt-2 md:mt-auto">
                            <button 
                                onClick={() => handlePrint(deal)}
                                className="p-2 rounded transition-colors text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                                title="Yazdır / PDF"
                            >
                                <Printer size={16} />
                            </button>
                            <button 
                                onClick={() => handleShare(deal, packer, buyer)} 
                                className={`p-2 rounded transition-colors flex items-center gap-1 ${copiedId === deal.id ? 'bg-green-100 text-green-700' : 'text-slate-400 hover:text-brand-600 hover:bg-brand-50'}`}
                                title="WhatsApp için Kopyala"
                            >
                                {copiedId === deal.id ? <CheckCircle size={16} /> : <Share2 size={16} />}
                            </button>
                            <button onClick={() => openModal(deal)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors">
                                <Edit2 size={16} />
                            </button>
                            <button onClick={() => { if(window.confirm('Bu kaydı silmek istediğinize emin misiniz?')) onDeleteDeal(deal.id); }} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors">
                                <Trash2 size={16} />
                            </button>
                        </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedIds.size > 0 && (
          <div className="fixed bottom-4 left-4 right-4 md:left-1/2 md:-translate-x-1/2 md:w-auto bg-slate-900 text-white p-3 rounded-xl shadow-xl z-50 animate-in slide-in-from-bottom-5 fade-in flex items-center gap-4 justify-between md:justify-start">
             <div className="flex items-center gap-3">
                 <div className="bg-brand-500 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">
                     {selectedIds.size}
                 </div>
                 <span className="font-medium text-sm">Kontrat Seçildi</span>
             </div>
             
             <div className="flex gap-2">
                 <button 
                    onClick={handleBulkPayment}
                    className="bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 shadow-lg transition-colors"
                 >
                     <CheckCircle size={16} />
                     Toplu Tahsilat Yap
                 </button>
                 <button 
                    onClick={clearSelection}
                    className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
                 >
                     <X size={20} />
                 </button>
             </div>
          </div>
      )}

      {/* Printer Modal - Unchanged ... */}
      {printingDeal && (
          <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4">
              <div className="bg-white w-full max-w-3xl rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
                  <div className="p-4 bg-slate-900 text-white flex justify-between items-center no-print">
                      <h3 className="font-bold">Önizleme & Yazdır</h3>
                      <button onClick={() => setPrintingDeal(null)} className="hover:bg-slate-700 p-2 rounded-full"><X size={20} /></button>
                  </div>
                  
                  <div className="overflow-y-auto flex-1 bg-slate-100 p-8">
                      {/* Printable Area */}
                      <div className="print-area bg-white p-8 mx-auto shadow-lg max-w-2xl text-slate-900" id="invoice">
                          {/* Invoice Header */}
                          <div className="flex justify-between items-start mb-8 border-b pb-6">
                              <div>
                                  <h1 className="text-2xl font-bold text-slate-900 mb-1">BROKERAGE STATEMENT</h1>
                                  <p className="text-sm text-slate-500">Resmi İşlem Dökümü</p>
                              </div>
                              <div className="text-right">
                                  <p className="font-mono font-bold text-lg text-slate-800">#{printingDeal.contractNo || 'NO-REF'}</p>
                                  <p className="text-sm text-slate-500">{formatDate(printingDeal.date)}</p>
                              </div>
                          </div>

                          {/* Parties */}
                          <div className="grid grid-cols-2 gap-8 mb-8">
                              <div>
                                  <p className="text-xs font-bold text-slate-400 uppercase mb-1">Tedarikçi (Packer)</p>
                                  <p className="font-semibold text-lg">{contacts.find(c => c.id === printingDeal.packerId)?.name}</p>
                                  <p className="text-sm text-slate-500">{contacts.find(c => c.id === printingDeal.packerId)?.country}</p>
                              </div>
                              <div className="text-right">
                                  <p className="text-xs font-bold text-slate-400 uppercase mb-1">Alıcı (Buyer)</p>
                                  <p className="font-semibold text-lg">{contacts.find(c => c.id === printingDeal.buyerId)?.name}</p>
                                  <p className="text-sm text-slate-500">{contacts.find(c => c.id === printingDeal.buyerId)?.country}</p>
                              </div>
                          </div>

                          {/* Product Details Table */}
                          <table className="w-full mb-8">
                              <thead>
                                  <tr className="border-b-2 border-slate-900">
                                      <th className="text-left py-2 font-bold text-sm">Ürün Detayı</th>
                                      <th className="text-center py-2 font-bold text-sm">Miktar</th>
                                      <th className="text-right py-2 font-bold text-sm">Fiyat</th>
                                      <th className="text-right py-2 font-bold text-sm">Toplam</th>
                                  </tr>
                              </thead>
                              <tbody>
                                  <tr className="border-b border-slate-200">
                                      <td className="py-4">
                                          <p className="font-bold">{printingDeal.product.name}</p>
                                          <p className="text-sm text-slate-500">{printingDeal.product.variety} {printingDeal.product.caliber}</p>
                                          <p className="text-xs text-slate-400 mt-1">{printingDeal.containerCount} Konteyner</p>
                                      </td>
                                      <td className="py-4 text-center">
                                          {formatNumber(printingDeal.quantity)} {printingDeal.quantityUnit}
                                      </td>
                                      <td className="py-4 text-right">
                                          {formatCurrency(printingDeal.price)} / {printingDeal.priceUnit}
                                      </td>
                                      <td className="py-4 text-right font-medium">
                                          {formatCurrency(calculateDealFinancials(printingDeal).totalValueUsd)}
                                      </td>
                                  </tr>
                              </tbody>
                          </table>

                          {/* Brokerage Section */}
                          <div className="bg-slate-50 p-4 rounded-lg border border-slate-100 mb-8">
                              <div className="flex justify-between items-center mb-2">
                                  <span className="font-bold text-slate-700">Brokerage Fee</span>
                                  <span className="text-sm text-slate-500">
                                    {printingDeal.brokerage.payer === 'packer' ? 'Paid by Packer' : 'Paid by Buyer'}
                                  </span>
                              </div>
                              <div className="flex justify-between items-center text-xl font-bold text-slate-900 border-t border-slate-200 pt-2">
                                  <span>Total Due:</span>
                                  <span>{formatCurrency(calculateDealFinancials(printingDeal).brokerageAmountUsd)}</span>
                              </div>
                              {printingDeal.notes && (
                                  <div className="mt-4 pt-4 border-t border-slate-200 text-sm text-slate-500 italic">
                                      Note: {printingDeal.notes}
                                  </div>
                              )}
                          </div>
                          
                          <div className="text-center text-xs text-slate-300 mt-12">
                              Generated by MS Asistanım
                          </div>
                      </div>
                  </div>

                  <div className="p-4 bg-white border-t flex justify-end gap-3 no-print">
                       <button 
                         onClick={() => setPrintingDeal(null)}
                         className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
                       >
                           Kapat
                       </button>
                       <button 
                         onClick={() => window.print()}
                         className="px-6 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold flex items-center gap-2 shadow-lg"
                       >
                           <Printer size={20} />
                           Yazdır / PDF Olarak Kaydet
                       </button>
                  </div>
              </div>
          </div>
      )}

      {/* Responsive Modal - Edit/New Deal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex sm:items-center justify-center sm:p-4 overflow-hidden no-print">
          {/* Mobile: Full Screen, Desktop: Centered Modal */}
          <div className="bg-white w-full h-full sm:h-auto sm:max-h-[90vh] sm:rounded-xl shadow-xl sm:max-w-2xl flex flex-col">
            
            {/* Header - Sticky */}
            <div className="p-4 border-b flex justify-between items-center bg-white z-10 shrink-0">
              <h2 className="text-lg md:text-xl font-bold text-slate-800 flex items-center gap-2">
                  <button onClick={() => setIsModalOpen(false)} className="sm:hidden p-1 -ml-2 text-slate-500">
                      <ChevronLeft size={24} />
                  </button>
                  {editingDeal ? 'Kontrat Düzenle' : 'Yeni Kontrat'}
              </h2>
              
              <div className="flex items-center gap-2">
                 {/* AI Camera Button - Visible ONLY if API Key exists */}
                 {!editingDeal && process.env.API_KEY && (
                    <div className="relative">
                        <input 
                            type="file" 
                            accept="image/*" 
                            capture="environment"
                            ref={fileInputRef}
                            className="hidden"
                            onChange={handleFileChange}
                        />
                        <button 
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isScanning}
                            className="flex items-center gap-1 bg-purple-100 text-purple-700 px-3 py-1.5 rounded-full text-sm font-medium hover:bg-purple-200 transition-colors disabled:opacity-50"
                        >
                            {isScanning ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                            <span className="hidden sm:inline">{isScanning ? 'Taranıyor...' : 'Kontrat Tara'}</span>
                            <span className="sm:hidden">Tara</span>
                            {!isScanning && <Sparkles size={12} />}
                        </button>
                    </div>
                 )}
                 <button onClick={() => setIsModalOpen(false)} className="hidden sm:block p-1 hover:bg-slate-100 rounded-full">
                    <XCircle size={24} className="text-slate-500" />
                 </button>
              </div>
            </div>
            
            {/* Body - Scrollable */}
            <form id="dealForm" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
              
              {/* Section 1: Basic Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Tarih</label>
                    <input type="date" required className="w-full border rounded-lg p-3 md:p-2 bg-slate-50" 
                      value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
                 </div>
                 <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Kontrat No</label>
                    <input type="text" placeholder="Opsiyonel" className="w-full border rounded-lg p-3 md:p-2"
                      value={formData.contractNo} onChange={e => setFormData({...formData, contractNo: e.target.value})} />
                 </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                   <label className="block text-sm font-medium text-slate-700 mb-1">Tedarikçi (Packer)</label>
                   <select required className="w-full border rounded-lg p-3 md:p-2 bg-white"
                     value={formData.packerId} onChange={e => setFormData({...formData, packerId: e.target.value})}>
                       <option value="">Seçiniz</option>
                       {packers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                   </select>
                </div>
                <div>
                   <label className="block text-sm font-medium text-slate-700 mb-1">Alıcı (Buyer)</label>
                   <select required className="w-full border rounded-lg p-3 md:p-2 bg-white"
                     value={formData.buyerId} onChange={e => setFormData({...formData, buyerId: e.target.value})}>
                       <option value="">Seçiniz</option>
                       {buyers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                   </select>
                </div>
              </div>

              {/* Section 2: Product & Quantity */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
                <h3 className="font-semibold text-slate-700">Ürün & Miktar Detayları</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                        <label className="text-xs text-slate-500 font-medium ml-1">Ürün</label>
                        <input type="text" className="w-full border rounded-lg p-3 md:p-2" placeholder="Ceviz"
                          value={formData.product?.name} onChange={e => setFormData({...formData, product: {...formData.product!, name: e.target.value}})} />
                    </div>
                    <div>
                        <label className="text-xs text-slate-500 font-medium ml-1">Cins</label>
                        <input type="text" className="w-full border rounded-lg p-3 md:p-2" placeholder="Chandler"
                          value={formData.product?.variety} onChange={e => setFormData({...formData, product: {...formData.product!, variety: e.target.value}})} />
                    </div>
                    <div>
                        <label className="text-xs text-slate-500 font-medium ml-1">Kalibre</label>
                        <input type="text" className="w-full border rounded-lg p-3 md:p-2" placeholder="Jumbo"
                          value={formData.product?.caliber} onChange={e => setFormData({...formData, product: {...formData.product!, caliber: e.target.value}})} />
                    </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
                    <div className="col-span-2 md:col-span-1">
                        <label className="text-xs text-slate-500 font-medium ml-1">Konteyner Adet</label>
                        <input type="number" min="0" className="w-full border rounded-lg p-3 md:p-2 text-center font-semibold"
                          value={formData.containerCount} onChange={e => setFormData({...formData, containerCount: parseFloat(e.target.value) || 0})} />
                    </div>
                    <div>
                        <label className="text-xs text-slate-500 font-medium ml-1">Miktar</label>
                        <input type="number" min="0" step="0.01" className="w-full border rounded-lg p-3 md:p-2 text-center font-semibold"
                          value={formData.quantity} onChange={e => setFormData({...formData, quantity: parseFloat(e.target.value) || 0})} />
                    </div>
                    <div>
                        <label className="text-xs text-slate-500 font-medium ml-1">Birim</label>
                        <select className="w-full border rounded-lg p-3 md:p-2 bg-white"
                          value={formData.quantityUnit} onChange={e => setFormData({...formData, quantityUnit: e.target.value as Unit})}>
                            <option value="kg">KG</option>
                            <option value="lb">LB</option>
                        </select>
                    </div>
                </div>
              </div>

              {/* Section 3: Pricing & Brokerage */}
              <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 space-y-4">
                 <h3 className="font-semibold text-blue-800">Fiyat & Komisyon</h3>
                 
                 <div className="flex gap-4">
                    <div className="flex-1">
                        <label className="text-xs text-blue-600 font-medium ml-1">Alış Fiyatı (Birim Başı)</label>
                        <div className="flex">
                            <input type="number" step="0.01" className="w-full border rounded-l-lg p-3 md:p-2 text-lg font-bold text-blue-900"
                              value={formData.price} onChange={e => setFormData({...formData, price: parseFloat(e.target.value) || 0})} />
                            <select className="border border-l-0 rounded-r-lg bg-white px-2 text-sm"
                                value={formData.priceUnit} onChange={e => setFormData({...formData, priceUnit: e.target.value as Unit})}>
                                <option value="kg">/ kg</option>
                                <option value="lb">/ lb</option>
                            </select>
                        </div>
                    </div>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-blue-200">
                    <div>
                         <label className="text-xs text-blue-600 font-medium ml-1">Komisyonu Kim Öder?</label>
                         <div className="flex gap-2 mt-1">
                             <button type="button" onClick={() => setFormData({...formData, brokerage: {...formData.brokerage, payer: 'packer'}})}
                               className={`flex-1 py-2 text-sm rounded-lg border transition-colors ${formData.brokerage.payer === 'packer' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600'}`}>
                                Tedarikçi
                             </button>
                             <button type="button" onClick={() => setFormData({...formData, brokerage: {...formData.brokerage, payer: 'buyer'}})}
                               className={`flex-1 py-2 text-sm rounded-lg border transition-colors ${formData.brokerage.payer === 'buyer' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600'}`}>
                                Alıcı
                             </button>
                         </div>
                    </div>
                    <div>
                        <label className="text-xs text-blue-600 font-medium ml-1">Komisyon Tipi</label>
                        <select className="w-full border rounded-lg p-3 md:p-2 mt-1 text-sm bg-white"
                           value={formData.brokerage.feeType} onChange={e => setFormData({...formData, brokerage: {...formData.brokerage, feeType: e.target.value as FeeType}})}>
                             <option value="percent">Yüzde (%)</option>
                             <option value="per_lb">Lb Başına (cent/USD)</option>
                             <option value="per_kg">Kg Başına (cent/USD)</option>
                             <option value="per_ton">Ton Başına (USD)</option>
                             <option value="fixed">Sabit Tutar</option>
                        </select>
                    </div>
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                     <div>
                        <label className="text-xs text-blue-600 font-medium ml-1">Komisyon Değeri</label>
                        <input type="number" step="0.01" className="w-full border rounded-lg p-3 md:p-2 font-semibold"
                          value={formData.brokerage.feeValue} onChange={e => setFormData({...formData, brokerage: {...formData.brokerage, feeValue: parseFloat(e.target.value) || 0}})} />
                     </div>
                     <div>
                        <label className="text-xs text-blue-600 font-medium ml-1">Ekstra (Opsiyonel)</label>
                        <input type="number" step="1" className="w-full border rounded-lg p-3 md:p-2" placeholder="Örn: 50"
                          value={formData.brokerage.extraFee} onChange={e => setFormData({...formData, brokerage: {...formData.brokerage, extraFee: parseFloat(e.target.value) || 0}})} />
                     </div>
                 </div>

                 {/* Live Calculation Preview */}
                 <div className="bg-white p-3 rounded-lg border border-blue-200 mt-2 shadow-sm">
                     <div className="flex justify-between items-center text-sm">
                         <span className="text-slate-500">Tahmini Toplam Hacim:</span>
                         <span className="font-mono">{formatNumber(Math.round(previewFinancials.totalWeightKg))} kg</span>
                     </div>
                     <div className="flex justify-between items-center text-sm mt-1">
                         <span className="text-slate-500">Tahmini Mal Bedeli:</span>
                         <span className="font-mono">{formatCurrency(previewFinancials.totalValueUsd)}</span>
                     </div>
                     <div className="flex justify-between items-center font-bold text-blue-800 mt-2 pt-2 border-t border-slate-100">
                         <span>Hesaplanan Brokerage:</span>
                         <span className="text-lg">{formatCurrency(previewFinancials.brokerageAmountUsd)}</span>
                     </div>
                 </div>
              </div>

              {/* Section 4: Notes */}
              <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Notlar</label>
                  <textarea 
                    className="w-full border rounded-lg p-3 md:p-2 h-20 text-sm" 
                    placeholder="Örn: Ödeme yüklemeden 30 gün sonra. Numune onayı alındı."
                    value={formData.notes || ''}
                    onChange={e => setFormData({...formData, notes: e.target.value})}
                  />
              </div>

              {/* Bottom Spacer for scrolling past sticky footer */}
              <div className="h-16 md:hidden"></div>

            </form>

             {/* Footer - Sticky */}
             <div className="p-4 border-t bg-white shrink-0 flex gap-3 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-10">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-3 md:py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg font-medium text-center">
                    İptal
                </button>
                <button 
                    type="submit" 
                    form="dealForm"
                    className="flex-[2] py-3 md:py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold shadow-md flex items-center justify-center gap-2"
                >
                    <Save size={20} />
                    Kaydet
                </button>
              </div>
          </div>
        </div>
      )}
    </div>
  );
};