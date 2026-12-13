import React from 'react';
import { Menu, X } from 'lucide-react';
import { SystemHealth, ProjectWorkspaceSummary } from '../../types';

interface HeaderProps {
  health: SystemHealth | null;
  activeSection: string;
  projects?: ProjectWorkspaceSummary[];
  activeProjectId?: string;
  onSelectProject?: (projectId: string) => void;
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

  const sectionLabels: Record<string, string> = {
    dashboard: 'Executive Overview',
    workspaces: 'Workspaces',
    documents: 'Documents',
    analysis: 'AI Project Analysis',
    documentation: 'AI Project Analysis',
    health: 'Project Health',
    assistant: 'Intelligence Assistant',
    architecture: 'Agent Management',
    settings: 'Settings',
  };
  const activeLabel = sectionLabels[activeSection] || activeSection.replace('-', ' ');

  return (
    <header className="h-16 border-b border-slate-200/90 bg-white/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            className="md:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        )}

        <img
          src="./logo.png"
          alt="AI Project Intelligence Logo"
          className="w-10 h-10 rounded-full object-contain shrink-0"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-none truncate">
              AI Project Intelligence
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1 flex items-center gap-1.5 truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
            Active: <span className="text-slate-700 font-semibold">{activeLabel}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {/* Backend Connection Indicator */}
        <div className="flex items-center gap-2 text-xs px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/80 shadow-2xs">
          <span className={`w-2 h-2 rounded-full shrink-0 ${isHealthy ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
          <span className="font-semibold text-slate-700 hidden sm:inline">
            {isHealthy ? 'Backend & ChromaDB Online' : 'Connecting...'}
          </span>
          <span className="font-semibold text-slate-700 sm:hidden">
            {isHealthy ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>
    </header>
  );
};
