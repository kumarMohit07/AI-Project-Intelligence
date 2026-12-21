import {
  DocumentMetadata,
  DocumentDetailResponse,
  DocumentUploadResponse,
  QueryRequest,
  QueryResponse,
  KnowledgeBaseStats,
  RetrievedChunk,
  AgentSpecification,
  SystemHealth,
  PublicConfig,
  ProjectWorkspaceSummary,
  DocumentationBundle,
  DocumentationSummary,
  UserStoryRecord,
  RiskRegisterRecord,
  ActionItemRecord,
  ProjectHealthScore,
  HealthHistoryEntry,
  HealthWeights,
  PortfolioHealthSummary,
  AssistantChatResponse,
  AssistantMessageRecord,
  AgentMonitorStatus,
  PipelineStatusSummary
} from '../types';

export const getApiBase = (): string => {
  if (typeof window !== 'undefined') {
    // 1. Explicit query parameter override ?api_base=http://localhost:8000/api
    const urlParams = new URLSearchParams(window.location.search);
    const apiParam = urlParams.get('api_base');
    if (apiParam) return apiParam.replace(/\/$/, '');

    // 2. Explicit localStorage or global window override
    const customUrl = (window as any).__API_BASE_URL__ || localStorage.getItem('api_base_url');
    if (customUrl) return customUrl.replace(/\/$/, '');

    // 3. Bundled env variable
    const metaEnv = (import.meta as any)?.env;
    if (metaEnv?.VITE_API_BASE_URL) {
      return (metaEnv.VITE_API_BASE_URL as string).replace(/\/$/, '');
    }

    const { hostname, port, protocol } = window.location;

    // 4. If loaded via file:// protocol
    if (protocol === 'file:') {
      return 'http://localhost:8000/api';
    }

    // 5. If running on frontend dev port (5173), Live Server (5500, etc.), or any non-8000 port:
    // Connect directly to the backend to avoid dev server proxy errors
    if (port && port !== '8000') {
      const host = (hostname === 'localhost' || hostname === '127.0.0.1') ? 'localhost' : hostname;
      return `http://${host}:8000/api`;
    }

    // 6. Running directly on backend (port 8000 or production reverse proxy)
    return '/api';
  }
  return 'http://localhost:8000/api';
};

export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const base = getApiBase();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${base}${normalizedPath}`;

  const host = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'localhost'
    : (typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1');
  const directBackendUrl = `http://${host}:8000/api${normalizedPath}`;

  try {
    const res = await fetch(url, options);
    // If request failed (e.g. 500 from proxy, 404, 502) and we did not use direct backend yet, retry direct
    if (!res.ok && (res.status >= 500 || res.status === 404) && url !== directBackendUrl && typeof window !== 'undefined') {
      console.warn(`[apiClient] Fetch to ${url} returned ${res.status}. Falling back to direct backend: ${directBackendUrl}`);
      try {
        const fallbackRes = await fetch(directBackendUrl, options);
        if (fallbackRes.ok || fallbackRes.status < 500) {
          return fallbackRes;
        }
      } catch (fbErr) {
        console.warn(`[apiClient] Direct fallback failed:`, fbErr);
      }
    }
    return res;
  } catch (err) {
    if (url !== directBackendUrl && typeof window !== 'undefined') {
      console.warn(`[apiClient] Fetch error on ${url}. Retrying direct backend: ${directBackendUrl}`);
      return await fetch(directBackendUrl, options);
    }
    throw err;
  }
}

export const apiClient = {
  // Documents
  async uploadDocuments(
    files: File[],
    projectId: string = 'default',
    autoRefresh: boolean = true
  ): Promise<DocumentUploadResponse> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    formData.append('project_id', projectId);
    formData.append('auto_refresh', String(autoRefresh));

    const res = await apiFetch('/documents/upload', {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      let errorMsg = `Upload failed (HTTP ${res.status})`;
      try {
        const err = await res.json();
        if (typeof err.detail === 'string') {
          errorMsg = err.detail;
        } else if (Array.isArray(err.detail)) {
          errorMsg = err.detail.map((e: any) => e.msg || JSON.stringify(e)).join(', ');
        } else if (err.message) {
          errorMsg = err.message;
        }
      } catch {
        errorMsg = `${res.status} ${res.statusText || 'Upload failed'}. Backend server not reachable at http://127.0.0.1:8000.`;
      }
      throw new Error(errorMsg);
    }
    return res.json();
  },

  async retryDocument(docId: string, autoRefresh: boolean = true): Promise<DocumentMetadata> {
    const formData = new FormData();
    formData.append('auto_refresh', String(autoRefresh));
    const res = await apiFetch(`/documents/${encodeURIComponent(docId)}/retry`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Retry failed' }));
      throw new Error(err.detail || 'Retry failed');
    }
    return res.json();
  },

  async listDocuments(projectId?: string, includeArchived: boolean = false): Promise<DocumentMetadata[]> {
    const params = new URLSearchParams();
    if (projectId) params.set('project_id', projectId);
    if (includeArchived) params.set('include_archived', 'true');
    const qs = params.toString();
    const res = await apiFetch(`/documents${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error('Failed to fetch documents list');
    return res.json();
  },

  async getDocumentDetails(docId: string): Promise<DocumentDetailResponse> {
    const res = await apiFetch(`/documents/${docId}`);
    if (!res.ok) throw new Error(`Failed to fetch document ${docId}`);
    return res.json();
  },

  async deleteDocument(docId: string): Promise<{ status: string; message: string }> {
    const res = await apiFetch(`/documents/${docId}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete document');
    return res.json();
  },

  getDownloadUrl(docId: string): string {
    const base = getApiBase();
    return `${base}/documents/${docId}/download`;
  },

  // RAG Pipeline
  async queryRAG(request: QueryRequest): Promise<QueryResponse> {
    const res = await apiFetch('/rag/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Query failed' }));
      throw new Error(err.detail || 'RAG query failed');
    }
    return res.json();
  },

  async getKBStats(projectId?: string): Promise<KnowledgeBaseStats> {
    const query = projectId ? `?project_id=${encodeURIComponent(projectId)}` : '';
    const res = await apiFetch(`/rag/stats${query}`);
    if (!res.ok) throw new Error('Failed to fetch knowledge base stats');
    return res.json();
  },

  async searchChunks(request: QueryRequest): Promise<RetrievedChunk[]> {
    const res = await apiFetch('/rag/search-chunks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) throw new Error('Failed to search chunks');
    return res.json();
  },

  // Agent Specifications
  async getAgentSpecifications(): Promise<AgentSpecification[]> {
    const res = await apiFetch('/agents/specifications');
    if (!res.ok) throw new Error('Failed to fetch agent specifications');
    return res.json();
  },

  // Milestone 2: Agent Execution APIs
  async analyzeScope(request: { project_id?: string; document_ids?: string[] } = {}): Promise<any> {
    const res = await apiFetch('/agents/scope/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Scope analysis failed' }));
      throw new Error(err.detail || 'Scope analysis failed');
    }
    return res.json();
  },

  async analyzeRisk(request: { project_id?: string; document_ids?: string[] } = {}): Promise<any> {
    const res = await apiFetch('/agents/risk/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Risk analysis failed' }));
      throw new Error(err.detail || 'Risk analysis failed');
    }
    return res.json();
  },

  async analyzeBlockers(request: { project_id?: string; document_ids?: string[] } = {}): Promise<any> {
    const res = await apiFetch('/agents/blockers/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Blocker analysis failed' }));
      throw new Error(err.detail || 'Blocker analysis failed');
    }
    return res.json();
  },

  async analyzeAll(request: { project_id?: string; document_ids?: string[]; force_refresh?: boolean } = {}): Promise<any> {
    const res = await apiFetch('/agents/analyze-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Multi-agent orchestration failed' }));
      throw new Error(err.detail || 'Multi-agent orchestration failed');
    }
    return res.json();
  },

  async getAnalysisResults(projectId: string = 'default'): Promise<any> {
    const res = await apiFetch(`/agents/results/${projectId}`);
    if (!res.ok) return null;
    return res.json();
  },

  async getScopeResults(projectId: string = 'default'): Promise<any> {
    const res = await apiFetch(`/agents/scope/results/${projectId}`);
    if (!res.ok) return null;
    return res.json();
  },

  async getRiskResults(projectId: string = 'default'): Promise<any> {
    const res = await apiFetch(`/agents/risk/results/${projectId}`);
    if (!res.ok) return null;
    return res.json();
  },

  async getBlockerResults(projectId: string = 'default'): Promise<any> {
    const res = await apiFetch(`/agents/blockers/results/${projectId}`);
    if (!res.ok) return null;
    return res.json();
  },

  async getDocumentAnalysis(docId: string, projectId: string = 'default'): Promise<any> {
    const res = await apiFetch(`/agents/document/${docId}/results?project_id=${projectId}`);
    if (!res.ok) return null;
    return res.json();
  },

  async getDocumentsBreakdown(projectId: string = 'default'): Promise<Record<string, { document: DocumentMetadata; analysis: any }>> {
    const res = await apiFetch(`/agents/documents/breakdown?project_id=${projectId}`);
    if (!res.ok) return {};
    return res.json();
  },

  async getAnalysisStatus(projectId: string = 'default'): Promise<any> {
    const res = await apiFetch(`/agents/status/${projectId}`);
    if (!res.ok) throw new Error(`Failed to fetch analysis status for project ${projectId}`);
    return res.json();
  },

  // System
  async getSystemHealth(): Promise<SystemHealth> {
    const res = await apiFetch('/system/health');
    if (!res.ok) throw new Error('Failed to fetch system health');
    return res.json();
  },

  async getPublicConfig(): Promise<PublicConfig> {
    const res = await apiFetch('/system/config');
    if (!res.ok) throw new Error('Failed to fetch public configuration');
    return res.json();
  },

  // Milestone 3: Workspaces & Projects
  async listProjects(): Promise<ProjectWorkspaceSummary[]> {
    const res = await apiFetch('/projects');
    if (!res.ok) throw new Error('Failed to fetch project workspaces');
    return res.json();
  },

  async createProject(name: string, description: string = ''): Promise<ProjectWorkspaceSummary> {
    const res = await apiFetch('/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to create workspace' }));
      throw new Error(err.detail || 'Failed to create workspace');
    }
    return res.json();
  },

  async deleteProject(projectId: string): Promise<void> {
    const res = await apiFetch(`/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to delete workspace' }));
      throw new Error(err.detail || 'Failed to delete workspace');
    }
  },

  // Milestone 3: Project Health Scoring
  async getProjectHealth(projectId: string = 'default'): Promise<ProjectHealthScore> {
    const res = await apiFetch(`/projects/${encodeURIComponent(projectId)}/health`);
    if (!res.ok) throw new Error('Failed to load project health score');
    return res.json();
  },

  async recalculateProjectHealth(projectId: string = 'default', weights?: HealthWeights): Promise<ProjectHealthScore> {
    const res = await apiFetch(`/projects/${encodeURIComponent(projectId)}/health/recalculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(weights ? { weights } : {}),
    });
    if (!res.ok) throw new Error('Failed to recalculate project health');
    return res.json();
  },

  async getProjectHealthHistory(projectId: string = 'default'): Promise<HealthHistoryEntry[]> {
    const res = await apiFetch(`/projects/${encodeURIComponent(projectId)}/health/history`);
    if (!res.ok) return [];
    return res.json();
  },

  async getPortfolioHealth(): Promise<PortfolioHealthSummary> {
    const res = await apiFetch('/projects/portfolio/health');
    if (!res.ok) throw new Error('Failed to load portfolio health');
    return res.json();
  },

  // Milestone 3: Documentation Generation & CRUD
  async generateDocumentation(params: {
    project_id?: string;
    doc_types?: Array<'user_stories' | 'risk_register' | 'action_items' | 'all'>;
    overwrite_manual?: boolean;
  } = {}): Promise<DocumentationBundle> {
    const res = await apiFetch('/documentation/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: params.project_id || 'default',
        doc_types: params.doc_types || ['all'],
        overwrite_manual: params.overwrite_manual || false,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Documentation generation failed' }));
      throw new Error(err.detail || 'Documentation generation failed');
    }
    return res.json();
  },

  async getDocumentationBundle(projectId: string = 'default'): Promise<DocumentationBundle | null> {
    const res = await apiFetch(`/documentation/bundle?project_id=${encodeURIComponent(projectId)}`);
    if (!res.ok) return null;
    return res.json();
  },

  async getDocumentationSummary(projectId: string = 'default'): Promise<DocumentationSummary | null> {
    const res = await apiFetch(`/documentation/summary?project_id=${encodeURIComponent(projectId)}`);
    if (!res.ok) return null;
    return res.json();
  },

  async updateUserStory(storyId: string, patch: Partial<UserStoryRecord>, projectId: string = 'default'): Promise<UserStoryRecord> {
    const res = await apiFetch(`/documentation/user-stories/${encodeURIComponent(storyId)}?project_id=${encodeURIComponent(projectId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update user story');
    return res.json();
  },

  async deleteUserStory(storyId: string, projectId: string = 'default'): Promise<void> {
    const res = await apiFetch(`/documentation/user-stories/${encodeURIComponent(storyId)}?project_id=${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete user story');
  },

  async updateRiskRecord(riskId: string, patch: Partial<RiskRegisterRecord>, projectId: string = 'default'): Promise<RiskRegisterRecord> {
    const res = await apiFetch(`/documentation/risk-register/${encodeURIComponent(riskId)}?project_id=${encodeURIComponent(projectId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update risk record');
    return res.json();
  },

  async deleteRiskRecord(riskId: string, projectId: string = 'default'): Promise<void> {
    const res = await apiFetch(`/documentation/risk-register/${encodeURIComponent(riskId)}?project_id=${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete risk record');
  },

  async updateActionItem(actionId: string, patch: Partial<ActionItemRecord>, projectId: string = 'default'): Promise<ActionItemRecord> {
    const res = await apiFetch(`/documentation/action-items/${encodeURIComponent(actionId)}?project_id=${encodeURIComponent(projectId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update action item');
    return res.json();
  },

  async deleteActionItem(actionId: string, projectId: string = 'default'): Promise<void> {
    const res = await apiFetch(`/documentation/action-items/${encodeURIComponent(actionId)}?project_id=${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete action item');
  },

  getExportCsvUrl(projectId: string = 'default', docType: string = 'all'): string {
    return `${getApiBase()}/documentation/export/csv?project_id=${encodeURIComponent(projectId)}&doc_type=${encodeURIComponent(docType)}`;
  },

  getExportPdfUrl(projectId: string = 'default', docType: string = 'all'): string {
    return `${getApiBase()}/documentation/export/pdf?project_id=${encodeURIComponent(projectId)}&doc_type=${encodeURIComponent(docType)}`;
  },

  // Milestone 3: Conversational Assistant
  async assistantChat(params: {
    project_id?: string;
    question: string;
    top_k?: number;
    similarity_threshold?: number;
    document_ids?: string[] | null;
    regenerate?: boolean;
  }): Promise<AssistantChatResponse> {
    const res = await apiFetch('/assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: params.project_id || 'default',
        question: params.question,
        top_k: params.top_k ?? 6,
        similarity_threshold: params.similarity_threshold ?? 0.18,
        document_ids: params.document_ids ?? null,
        regenerate: params.regenerate ?? false,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Assistant request failed' }));
      throw new Error(err.detail || 'Assistant request failed');
    }
    return res.json();
  },

  async getAssistantHistory(projectId: string = 'default'): Promise<AssistantMessageRecord[]> {
    const res = await apiFetch(`/assistant/history?project_id=${encodeURIComponent(projectId)}`);
    if (!res.ok) return [];
    return res.json();
  },

  async clearAssistantHistory(projectId: string = 'default'): Promise<void> {
    const res = await apiFetch(`/assistant/history?project_id=${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to clear assistant history');
  },

  // Milestone 3 & 4: Agent Monitoring & Pipeline Freshness
  async getAgentsMonitorStatus(projectId: string = 'default'): Promise<{ project_id: string; agents: AgentMonitorStatus[] }> {
    const res = await apiFetch(`/agents/status?project_id=${encodeURIComponent(projectId)}`);
    if (!res.ok) throw new Error('Failed to fetch agent monitor status');
    return res.json();
  },

  async getPipelineStatus(projectId: string = 'default'): Promise<PipelineStatusSummary> {
    const res = await apiFetch(`/agents/status/${encodeURIComponent(projectId)}`);
    if (!res.ok) throw new Error('Failed to fetch pipeline status');
    return res.json();
  },

  async runAgentById(agentId: string, projectId: string = 'default'): Promise<any> {
    const res = await apiFetch(`/agents/${encodeURIComponent(agentId)}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: projectId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Agent execution failed' }));
      throw new Error(err.detail || 'Agent execution failed');
    }
    return res.json();
  },
};
