import React, { useState, useEffect } from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { DashboardView } from './components/dashboard/DashboardView';
import { DocumentsView } from './components/documents/DocumentsView';
import { ProjectAnalysisView } from './components/analysis/ProjectAnalysisView';
import { SystemArchitectureView } from './components/architecture/SystemArchitectureView';
import { SettingsView } from './components/settings/SettingsView';
import { DocumentMetadata, KnowledgeBaseStats, SystemHealth, PublicConfig } from './types';
import { apiClient } from './api/client';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [stats, setStats] = useState<KnowledgeBaseStats | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const refreshAllData = async () => {
    try {
      const [docsData, statsData, healthData, configData] = await Promise.allSettled([
        apiClient.listDocuments(),
        apiClient.getKBStats(),
        apiClient.getSystemHealth(),
        apiClient.getPublicConfig(),
      ]);

      if (docsData.status === 'fulfilled') setDocuments(docsData.value);
      if (statsData.status === 'fulfilled') setStats(statsData.value);
      if (healthData.status === 'fulfilled') setHealth(healthData.value);
      if (configData.status === 'fulfilled') setConfig(configData.value);
    } catch (err) {
      console.error('Error refreshing platform data:', err);
    } finally {
      // Data loaded
    }
  };

  useEffect(() => {
    refreshAllData();
  }, []);

  const handleSelectDocFromDashboard = (docId: string) => {
    setSelectedDocId(docId);
    setActiveTab('documents');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      <Header
        health={health}
        activeSection={activeTab}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
      />

      <div className="flex flex-1 relative">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          documentCount={documents.length}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 overflow-y-auto max-h-[calc(100vh-4rem)] w-full max-w-full">
          {activeTab === 'dashboard' && (
            <DashboardView
              stats={stats}
              documents={documents}
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectDocument={handleSelectDocFromDashboard}
            />
          )}

          {activeTab === 'documents' && (
            <DocumentsView
              documents={documents}
              onRefresh={refreshAllData}
              selectedDocId={selectedDocId}
              onClearSelectedDoc={() => setSelectedDocId(null)}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'analysis' && (
            <ProjectAnalysisView />
          )}

          {activeTab === 'architecture' && <SystemArchitectureView />}

          {activeTab === 'settings' && <SettingsView health={health} config={config} />}
        </main>
      </div>
    </div>
  );
};

export default App;
