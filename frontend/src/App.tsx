import React, { useState, useEffect } from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { DashboardView } from './components/dashboard/DashboardView';
import { WorkspacesView } from './components/workspaces/WorkspacesView';
import { DocumentsView } from './components/documents/DocumentsView';
import { ProjectAnalysisView } from './components/analysis/ProjectAnalysisView';
import { ProjectHealthView } from './components/health/ProjectHealthView';
import { IntelligenceAssistantView } from './components/assistant/IntelligenceAssistantView';
import { SystemArchitectureView } from './components/architecture/SystemArchitectureView';
import { SettingsView } from './components/settings/SettingsView';
import {
  DocumentMetadata,
  KnowledgeBaseStats,
  SystemHealth,
  PublicConfig,
  ProjectWorkspaceSummary,
  ProjectHealthScore,
  CombinedAnalysisResponse,
  DocumentationBundle,
  DocumentationSummary,
  PortfolioHealthSummary,
  AgentMonitorStatus,
  PipelineStatusSummary
} from './types';
import { apiClient } from './api/client';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [analysisSubTab, setAnalysisSubTab] = useState<'scope' | 'risk' | 'blockers' | 'documentation'>('scope');
  const [activeProjectId, setActiveProjectId] = useState<string>('default');
  const [projects, setProjects] = useState<ProjectWorkspaceSummary[]>([]);
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [stats, setStats] = useState<KnowledgeBaseStats | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [projectHealth, setProjectHealth] = useState<ProjectHealthScore | null>(null);
  const [portfolioHealth, setPortfolioHealth] = useState<PortfolioHealthSummary | null>(null);
  const [analysis, setAnalysis] = useState<CombinedAnalysisResponse | null>(null);
  const [docSummary, setDocSummary] = useState<DocumentationSummary | null>(null);
  const [docBundle, setDocBundle] = useState<DocumentationBundle | null>(null);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatusSummary | null>(null);
  const [agentsStatus, setAgentsStatus] = useState<AgentMonitorStatus[]>([]);
  const [isDashboardLoading, setIsDashboardLoading] = useState<boolean>(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const refreshAllData = async (targetProjectId: string = activeProjectId) => {
    setIsDashboardLoading(true);
    setDashboardError(null);
    try {
      const [
        projectsRes,
        docsRes,
        statsRes,
        healthRes,
        configRes,
        projHealthRes,
        portfolioRes,
        analysisRes,
        docSumRes,
        docBundleRes,
        agentsMonRes,
        pipelineRes,
      ] = await Promise.allSettled([
        apiClient.listProjects(),
        apiClient.listDocuments(targetProjectId),
        apiClient.getKBStats(targetProjectId),
        apiClient.getSystemHealth(),
        apiClient.getPublicConfig(),
        apiClient.getProjectHealth(targetProjectId),
        apiClient.getPortfolioHealth(),
        apiClient.getAnalysisResults(targetProjectId),
        apiClient.getDocumentationSummary(targetProjectId),
        apiClient.getDocumentationBundle(targetProjectId),
        apiClient.getAgentsMonitorStatus(targetProjectId),
        apiClient.getPipelineStatus(targetProjectId),
      ]);

      if (projectsRes.status === 'fulfilled') setProjects(projectsRes.value);
      if (docsRes.status === 'fulfilled') setDocuments(docsRes.value);
      if (statsRes.status === 'fulfilled') setStats(statsRes.value);
      if (healthRes.status === 'fulfilled') setHealth(healthRes.value);
      if (configRes.status === 'fulfilled') setConfig(configRes.value);
      if (projHealthRes.status === 'fulfilled') setProjectHealth(projHealthRes.value);
      if (portfolioRes.status === 'fulfilled') setPortfolioHealth(portfolioRes.value);
      if (analysisRes.status === 'fulfilled') setAnalysis(analysisRes.value);
      if (docSumRes.status === 'fulfilled') setDocSummary(docSumRes.value);
      if (docBundleRes.status === 'fulfilled') setDocBundle(docBundleRes.value);
      if (agentsMonRes.status === 'fulfilled') setAgentsStatus(agentsMonRes.value.agents);
      if (pipelineRes.status === 'fulfilled') setPipelineStatus(pipelineRes.value);

      if (docsRes.status === 'rejected' && healthRes.status === 'rejected') {
        setDashboardError('Unable to reach backend API server. Verify FastAPI is running on port 8000.');
      }
    } catch (err: any) {
      console.error('Error refreshing platform data:', err);
      setDashboardError(err?.message || 'Failed to load workspace intelligence.');
    } finally {
      setIsDashboardLoading(false);
    }
  };

  useEffect(() => {
    refreshAllData(activeProjectId);
  }, [activeProjectId]);

  const handleSelectProject = (projectId: string) => {
    setSelectedDocId(null);
    setActiveProjectId(projectId);
  };

  const navigateTo = (target: string) => {
    if (target.startsWith('analysis:')) {
      const sub = target.split(':')[1] as 'scope' | 'risk' | 'blockers' | 'documentation';
      setAnalysisSubTab(sub || 'scope');
      setActiveTab('analysis');
      return;
    }
    if (target === 'documentation') {
      setAnalysisSubTab('documentation');
      setActiveTab('analysis');
      return;
    }
    if (target === 'analysis') {
      setAnalysisSubTab('scope');
    }
    setActiveTab(target);
  };

  const handleSelectDocFromDashboard = (docId: string) => {
    setSelectedDocId(docId);
    setActiveTab('documents');
  };

  const activeProjectName =
    projects.find((p) => p.id === activeProjectId)?.name || 'Default Project Workspace';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      <Header
        health={health}
        activeSection={activeTab}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={handleSelectProject}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
      />

      <div className="flex flex-1 relative">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={navigateTo}
          documentCount={documents.length}
          healthScore={projectHealth?.overall_score}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 overflow-y-auto max-h-[calc(100vh-4rem)] w-full max-w-full">
          {activeTab === 'dashboard' && (
            <DashboardView
              projectId={activeProjectId}
              projectName={activeProjectName}
              stats={stats}
              documents={documents}
              health={projectHealth}
              analysis={analysis}
              docSummary={docSummary}
              docBundle={docBundle}
              pipelineStatus={pipelineStatus}
              agentsStatus={agentsStatus}
              isLoading={isDashboardLoading}
              error={dashboardError}
              onRefresh={() => refreshAllData(activeProjectId)}
              onNavigate={navigateTo}
              onSelectDocument={handleSelectDocFromDashboard}
            />
          )}

          {activeTab === 'workspaces' && (
            <WorkspacesView
              projects={projects}
              activeProjectId={activeProjectId}
              portfolioHealth={portfolioHealth}
              onSelectProject={handleSelectProject}
              onRefresh={() => refreshAllData(activeProjectId)}
              onNavigate={navigateTo}
            />
          )}

          {activeTab === 'documents' && (
            <DocumentsView
              projectId={activeProjectId}
              documents={documents}
              onRefresh={() => refreshAllData(activeProjectId)}
              selectedDocId={selectedDocId}
              onClearSelectedDoc={() => setSelectedDocId(null)}
              onNavigate={navigateTo}
            />
          )}

          {(activeTab === 'analysis' || activeTab === 'documentation') && (
            <ProjectAnalysisView
              projectId={activeProjectId}
              initialTab={activeTab === 'documentation' ? 'documentation' : analysisSubTab}
              onRefreshParent={() => refreshAllData(activeProjectId)}
            />
          )}

          {activeTab === 'health' && (
            <ProjectHealthView
              projectId={activeProjectId}
              onHealthUpdated={async (h) => {
                setProjectHealth(h);
                try {
                  const [projectsRes, portfolioRes] = await Promise.all([
                    apiClient.listProjects(),
                    apiClient.getPortfolioHealth(),
                  ]);
                  setProjects(projectsRes);
                  setPortfolioHealth(portfolioRes);
                } catch {
                  // Ignore background summary sync failure
                }
              }}
            />
          )}

          {activeTab === 'assistant' && (
            <IntelligenceAssistantView
              projectId={activeProjectId}
              documents={documents}
            />
          )}

          {activeTab === 'architecture' && (
            <SystemArchitectureView
              projectId={activeProjectId}
              onRefreshParent={() => refreshAllData(activeProjectId)}
            />
          )}

          {activeTab === 'settings' && <SettingsView health={health} config={config} />}
        </main>
      </div>
    </div>
  );
};

export default App;
