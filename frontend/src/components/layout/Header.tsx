import React from 'react';
import { Menu, X } from 'lucide-react';
import { SystemHealth } from '../../types';

interface HeaderProps {
  health: SystemHealth | null;
  activeSection: string;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  health,
  activeSection,
  isMobileMenuOpen,
  onToggleMobileMenu
}) => {
  const isHealthy = health?.status === 'healthy';

  return (
    <header className="h-16 border-b border-slate-200/90 bg-white/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs">
      <div className="flex items-center gap-3">
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            className="md:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        )}

        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-slate-900 flex items-center justify-center text-white font-extrabold text-sm tracking-wide shadow-sm shrink-0">
          PI
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-none truncate max-w-[200px] sm:max-w-none">
              AI Project Intelligence
            </h1>
            <span className="hidden sm:inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60 shadow-2xs">
              Milestone 2 • Multi-Agent
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1 capitalize flex items-center gap-1.5 truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
            Active: <span className="text-slate-700 font-semibold">{activeSection.replace('-', ' ')}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Backend Connection Indicator */}
        <div className="flex items-center gap-2 text-xs px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/80 shadow-2xs">
          <span className={`w-2 h-2 rounded-full shrink-0 ${isHealthy ? 'bg-emerald-500 shadow-sm shadow-emerald-500/50 animate-pulse' : 'bg-rose-500'}`} />
          <span className="font-semibold text-slate-700 hidden sm:inline">
            {isHealthy ? 'Backend & ChromaDB Online' : 'Connecting to API...'}
          </span>
          <span className="font-semibold text-slate-700 sm:hidden">
            {isHealthy ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>
    </header>
  );
};
