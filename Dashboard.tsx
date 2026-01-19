import React, { useMemo } from 'react';
import { Deal, Contact } from '../types';
import { calculateDealFinancials, formatCurrency, formatNumber } from '../utils';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, Scale, Wallet, AlertCircle, ArrowRight, ExternalLink } from 'lucide-react';

interface DashboardProps {
  deals: Deal[];
  contacts: Contact[];
  onJumpToContact: (id: string, type: 'packer' | 'buyer') => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ deals, contacts, onJumpToContact }) => {
  const stats = useMemo(() => {
    let totalBrokerage = 0;
    let totalPending = 0;
    let totalVolumeKg = 0;
    let packerStats: Record<string, number> = {};
    let debtors: Record<string, { id: string, name: string, amount: number, type: 'packer' | 'buyer' }> = {};

    deals.forEach(deal => {
      const fin = calculateDealFinancials(deal);
      totalBrokerage += fin.brokerageAmountUsd;
      totalVolumeKg += fin.totalWeightKg;

      // Volume stats
      const packerName = contacts.find(c => c.id === deal.packerId)?.name || 'Bilinmeyen';
      packerStats[packerName] = (packerStats[packerName] || 0) + fin.totalWeightKg;

      // Debt calculations
      if (!deal.brokerage.isPaid && fin.brokerageAmountUsd > 0) {
        totalPending += fin.brokerageAmountUsd;
        
        const debtorId = deal.brokerage.payer === 'packer' ? deal.packerId : deal.buyerId;
        const debtorType = deal.brokerage.payer;
        const debtorName = contacts.find(c => c.id === debtorId)?.name || 'Bilinmeyen';
        
        if (!debtors[debtorId]) {
            debtors[debtorId] = { id: debtorId, name: debtorName, amount: 0, type: debtorType };
        }
        debtors[debtorId].amount += fin.brokerageAmountUsd;
      }
    });

    const topPackers = Object.entries(packerStats)
      .map(([name, value]) => ({ name, value: Math.round(value / 1000) })) // Convert to tons
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    const topDebtors = Object.values(debtors)
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5); // Show top 5 debtors

    return {
      totalBrokerage,
      totalPending,
      totalVolumeTons: totalVolumeKg / 1000,
      topPackers,
      topDebtors,
      count: deals.length
    };
  }, [deals, contacts]);

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 relative overflow-hidden">
            <div className="flex items-center justify-between z-10 relative">
                <div>
                    <p className="text-sm font-medium text-slate-500">Toplam Kazanç (Tahmini)</p>
                    <h3 className="text-2xl font-bold text-slate-900 mt-1">{formatCurrency(stats.totalBrokerage)}</h3>
                </div>
                <div className="p-3 bg-brand-50 rounded-full text-brand-600">
                    <TrendingUp size={24} />
                </div>
            </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm font-medium text-slate-500">Bekleyen Ödeme</p>
                    <h3 className="text-2xl font-bold text-orange-600 mt-1">{formatCurrency(stats.totalPending)}</h3>
                </div>
                <div className="p-3 bg-orange-50 rounded-full text-orange-600">
                    <Wallet size={24} />
                </div>
            </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm font-medium text-slate-500">Toplam Hacim (Ton)</p>
                    <h3 className="text-2xl font-bold text-slate-900 mt-1">{formatNumber(stats.totalVolumeTons)} Ton</h3>
                </div>
                <div className="p-3 bg-blue-50 rounded-full text-blue-600">
                    <Scale size={24} />
                </div>
            </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm font-medium text-slate-500">Toplam İşlem</p>
                    <h3 className="text-2xl font-bold text-slate-900 mt-1">{stats.count} Adet</h3>
                </div>
                <div className="p-3 bg-purple-50 rounded-full text-purple-600">
                    <AlertCircle size={24} />
                </div>
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left: Pending Payments List */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 lg:col-span-1">
             <h4 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
                <Wallet size={20} className="text-orange-500" />
                Tahsilat Bekleyenler
             </h4>
             <div className="space-y-4">
                {stats.topDebtors.length === 0 ? (
                    <p className="text-slate-400 text-sm italic py-4">Harika! Bekleyen tahsilatınız yok.</p>
                ) : (
                    stats.topDebtors.map(debtor => (
                        <div 
                            key={debtor.id} 
                            onClick={() => onJumpToContact(debtor.id, debtor.type)}
                            className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100 hover:border-brand-300 hover:bg-white hover:shadow-sm cursor-pointer transition-all group"
                        >
                            <div>
                                <div className="flex items-center gap-2">
                                    <p className="font-semibold text-slate-800">{debtor.name}</p>
                                    <ExternalLink size={12} className="text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                                <span className={`text-xs px-2 py-0.5 rounded-full ${debtor.type === 'packer' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                                    {debtor.type === 'packer' ? 'Tedarikçi' : 'Alıcı'}
                                </span>
                            </div>
                            <div className="text-right">
                                <p className="font-bold text-orange-600">{formatCurrency(debtor.amount)}</p>
                                <p className="text-xs text-slate-400">Borç</p>
                            </div>
                        </div>
                    ))
                )}
                {stats.topDebtors.length > 0 && (
                    <div className="text-center pt-2">
                        <span className="text-xs text-slate-400">Detay için isme tıklayın</span>
                    </div>
                )}
             </div>
        </div>

        {/* Middle/Right: Charts */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
                <h4 className="text-lg font-semibold text-slate-800 mb-4">En Çok Çalışılanlar (Ton)</h4>
                <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stats.topPackers} layout="vertical" margin={{ left: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                            <XAxis type="number" />
                            <YAxis dataKey="name" type="category" width={90} tick={{fontSize: 12}} />
                            <Tooltip formatter={(value) => [`${value} Ton`, 'Hacim']} />
                            <Bar dataKey="value" fill="#16a34a" radius={[0, 4, 4, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="flex flex-col items-center justify-center">
                <h4 className="text-lg font-semibold text-slate-800 mb-4">Tahsilat Durumu</h4>
                <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                                data={[
                                    { name: 'Tahsil Edilen', value: stats.totalBrokerage - stats.totalPending },
                                    { name: 'Bekleyen', value: stats.totalPending }
                                ]}
                                cx="50%"
                                cy="50%"
                                innerRadius={50}
                                outerRadius={70}
                                paddingAngle={5}
                                dataKey="value"
                            >
                                <Cell key="paid" fill="#16a34a" />
                                <Cell key="pending" fill="#ea580c" />
                            </Pie>
                            <Tooltip formatter={(value: number) => formatCurrency(value)} />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
                <div className="flex gap-4 mt-2">
                    <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-green-600"></div>
                        <span className="text-sm text-slate-600">Alınan</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-orange-600"></div>
                        <span className="text-sm text-slate-600">Bekleyen</span>
                    </div>
                </div>
            </div>
        </div>

      </div>
    </div>
  );
};