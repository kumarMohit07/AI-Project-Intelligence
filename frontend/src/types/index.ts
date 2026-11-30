export type DocumentType = 'pdf' | 'docx' | 'csv' | 'txt' | 'xlsx' | 'xls';

export type ProcessingStatus = 'pending' | 'extracting' | 'chunking' | 'indexing' | 'completed' | 'failed';

export interface DocumentMetadata {
  id: string;
  filename: string;
  stored_path: string;
  file_type: DocumentType;
  file_size_bytes: number;
  file_size_readable: string;
  upload_timestamp: string;
  status: ProcessingStatus;
  error_message?: string | null;
  page_count?: number | null;
  word_count: number;
  chunk_count: number;
  file_hash: string;
  extracted_summary_preview?: string | null;
}

export interface DocumentChunk {
  id: string;
  document_id: string;
  document_name: string;
  source_type: DocumentType;
  page_number?: number | null;
  chunk_index: number;
  content: string;
  character_count: number;
  word_count: number;
  created_at: string;
  metadata: Record<string, any>;
}

export interface DocumentDetailResponse {
  metadata: DocumentMetadata;
  chunks: DocumentChunk[];
}

export interface DocumentUploadResponse {
  successful: DocumentMetadata[];
  failed: Array<{ filename: string; error: string }>;
  total_processed: number;
  message: string;
}

export interface RetrievedChunk {
  chunk_id: string;
  document_id: string;
  document_name: string;
  source_type: string;
  page_number?: number | null;
  chunk_index: number;
  content: string;
  similarity_score: number;
  distance: number;
}

export interface QueryRequest {
  question: string;
  top_k?: number;
  document_ids?: string[] | null;
  similarity_threshold?: number;
}

export interface QueryResponse {
  question: string;
  answer: string;
  retrieved_chunks: RetrievedChunk[];
  has_relevant_context: boolean;
  source_documents: string[];
  model_used: string;
  latency_ms: number;
  confidence_assessment: string;
}

export interface KnowledgeBaseStats {
  total_documents: number;
  total_chunks: number;
  completed_documents: number;
  failed_documents: number;
  document_types_breakdown: Record<string, number>;
  total_words_indexed: number;
  storage_size_bytes: number;
  vector_dimension: number;
  embedding_model: string;
}

export interface AgentSpecification {
  agent_id: string;
  name: string;
  role: string;
  version: string;
  status: string;
  description: string;
  responsibilities: string[];
  input_artifacts: string[];
  output_schema: Record<string, any>;
  rag_retrieval_strategy: {
    query_patterns: string[];
    top_k: number;
    filter_types: string[];
  };
  prompt_blueprint: string;
  interactions: string[];
}

export interface SystemHealth {
  status: string;
  service: string;
  environment: string;
  vector_store: {
    status: string;
    total_vectors: number;
    collection: string;
    model: string;
  };
  storage: {
    upload_dir: string;
    total_disk_gb: number;
    free_disk_gb: number;
  };
  llm_configuration: {
    configured_provider: string;
    gemini_enabled: boolean;
    openai_enabled: boolean;
    ollama_enabled: boolean;
  };
}

export interface PublicConfig {
  app_name: string;
  allowed_extensions: string[];
  max_file_size_mb: number;
  chunk_size: number;
  chunk_overlap: number;
  top_k_retrieval: number;
  similarity_threshold: number;
  llm_provider: string;
}

// Milestone 2 Agent Schemas

export interface ScopeDetails {
  included: string[];
  excluded: string[];
  unclear: string[];
}

export interface MilestoneItem {
  name: string;
  description: string;
  deadline: string;
  status: string;
  source?: string | null;
}

export interface TimelineItem {
  phase_or_event: string;
  start_date: string;
  end_date: string;
  critical_deadline: string;
  notes?: string | null;
}

export interface ResponsibilityItem {
  person_or_role: string;
  assigned_responsibilities: string[];
  unassigned_items: string[];
  source?: string | null;
}

export interface DeliverableItem {
  name: string;
  category: string;
  description: string;
  target_milestone?: string | null;
  source?: string | null;
}

export interface ScopeOutput {
  project_name: string;
  project_summary: string;
  goals: string[];
  scope: ScopeDetails;
  milestones: MilestoneItem[];
  timelines: TimelineItem[];
  responsibilities: ResponsibilityItem[];
  deliverables: DeliverableItem[];
  missing_information: string[];
  sources: string[];
}

export interface RiskItem {
  risk_id: string;
  title: string;
  description: string;
  category: string;
  probability: string;
  impact: string;
  severity: string;
  risk_score: number;
  evidence: string[];
  related_tasks: string[];
  mitigation: string;
  sources: string[];
}

export interface RiskOutput {
  overall_risk_level: string;
  overall_risk_score: number;
  identified_risks: RiskItem[];
  dependency_gaps: string[];
  delivery_challenges: string[];
  recommendations: string[];
  missing_information: string[];
}

export interface BlockerItem {
  blocker_id: string;
  title: string;
  description: string;
  severity: string;
  related_task: string;
  evidence: string[];
  sources: string[];
}

export interface ActionItem {
  action_id: string;
  task: string;
  assigned_to: string;
  deadline: string;
  status: string;
  priority: string;
  source: string;
}

export interface BlockerOutput {
  pending_decisions: string[];
  unresolved_issues: string[];
  blockers: BlockerItem[];
  action_items: ActionItem[];
  unassigned_tasks: string[];
  recommendations: string[];
}

export interface CombinedAnalysisResponse {
  project_id: string;
  timestamp: string;
  status: string;
  execution_time_ms: number;
  scope?: ScopeOutput | null;
  risk?: RiskOutput | null;
  blockers?: BlockerOutput | null;
  errors: Record<string, string>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sources?: string[];
  confidence?: string;
  latency_ms?: number;
}

export interface AnalysisRequest {
  project_id?: string;
  document_ids?: string[] | null;
  force_refresh?: boolean;
}
