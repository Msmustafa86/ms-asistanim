import React, { useState, useEffect } from 'react';
import { LayoutDashboard, List, Users, Save, Menu, X, Smartphone, Monitor } from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export const Layout: React.FC<LayoutProps> = ({ children, activeTab, onTabChange }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [simulateMobile, setSimulateMobile] = useState(false);
  const [isRealMobile, setIsRealMobile] = useState(false);

  // Detect if the user is actually on a mobile device or small screen
  useEffect(() => {
    const checkMobile = () => {
      const isSmallScreen = window.innerWidth < 768;
      setIsRealMobile(isSmallScreen);
      // If on real mobile, disable simulation mode to use full screen native feel
      if (isSmallScreen) {
        setSimulateMobile(false);
      }
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const navItems = [
    { id: 'dashboard', label: 'Özet Durum', icon: LayoutDashboard },
    { id: 'deals', label: 'Kontratlar', icon: List },
    { id: 'contacts', label: 'Rehber', icon: Users },
    { id: 'settings', label: 'Veri Yönetimi', icon: Save },
  ];

  // If it's a real mobile device, we remove all "simulation" wrappers and use 100% width/height
  const isSimulationActive = simulateMobile && !isRealMobile;

  const wrapperClass = isSimulationActive
    ? "flex justify-center bg-slate-800 min-h-screen py-8 transition-all duration-500" 
    : "min-h-screen bg-slate-50 transition-all duration-500";

  const containerClass = isSimulationActive
    ? "w-[390px] h-[844px] bg-slate-50 shadow-2xl overflow-y-auto relative border-[12px] border-slate-900 rounded-[3rem] scrollbar-hide"
    : "w-full min-h-screen flex flex-col";

  return (
    <div className={wrapperClass}>
       {/* Simulation Toggle - Visible ONLY on Desktop screens */}
       {!isRealMobile && (
         <div className="fixed top-4 right-4 z-[100] hidden md:flex items-center gap-2 bg-white p-2 rounded-lg shadow-lg border border-slate-200">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wide mr-2">Görünüm:</span>
            <button 
              onClick={() => setSimulateMobile(false)}
              className={`p-2 rounded-md transition-colors ${!simulateMobile ? 'bg-brand-600 text-white' : 'text-slate-400 hover:bg-slate-100'}`}
              title="Masaüstü Modu"
            >
              <Monitor size={20} />
            </button>
            <button 
              onClick={() => setSimulateMobile(true)}
              className={`p-2 rounded-md transition-colors ${simulateMobile ? 'bg-brand-600 text-white' : 'text-slate-400 hover:bg-slate-100'}`}
              title="Mobil Test Modu"
            >
              <Smartphone size={20} />
            </button>
         </div>
       )}

      <div className={containerClass}>
        {/* Top Header */}
        <header className="bg-slate-900 text-white shadow-lg sticky top-0 z-50 pt-safe-top">
          <div className={`px-4 h-16 flex items-center justify-between ${isSimulationActive ? '' : 'max-w-7xl mx-auto'}`}>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 bg-brand-500 rounded-lg flex items-center justify-center font-bold text-white tracking-wider text-sm shadow-brand-glow">
                MS
              </div>
              <h1 className="text-xl font-bold tracking-tight">Asistanım</h1>
            </div>

            {/* Desktop Nav - Hidden in Simulation or Real Mobile */}
            {!isSimulationActive && !isRealMobile && (
              <nav className="hidden md:flex gap-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                      activeTab === item.id
                        ? 'bg-brand-600 text-white shadow'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <item.icon size={18} />
                    {item.label}
                  </button>
                ))}
              </nav>
            )}

            {/* Mobile Menu Button - Visible in Simulation or Real Mobile */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className={`${!isSimulationActive && !isRealMobile ? 'md:hidden' : ''} p-2 text-slate-300 hover:text-white active:scale-95 transition-transform`}
            >
              {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>

          {/* Mobile Dropdown Nav */}
          {isMobileMenuOpen && (
            <div className={`${!isSimulationActive && !isRealMobile ? 'md:hidden' : ''} bg-slate-800 border-t border-slate-700 absolute w-full left-0 z-50 shadow-xl animate-in slide-in-from-top-2`}>
              <div className="px-2 pt-2 pb-3 space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      onTabChange(item.id);
                      setIsMobileMenuOpen(false);
                    }}
                    className={`block w-full text-left px-3 py-3 rounded-md text-base font-medium flex items-center gap-3 transition-colors ${
                      activeTab === item.id
                        ? 'bg-brand-600 text-white'
                        : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    <item.icon size={20} />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>

        {/* Main Content */}
        <main className={`flex-1 w-full p-4 pb-24 ${isSimulationActive ? '' : 'max-w-7xl mx-auto md:p-6'}`}>
          {children}
        </main>

        {/* Home Indicator for iPhone Simulation Only */}
        {isSimulationActive && (
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-32 h-1 bg-slate-800 rounded-full opacity-20 pointer-events-none"></div>
        )}
      </div>
    </div>
  );
};