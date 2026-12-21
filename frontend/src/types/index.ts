export type DocumentType = 'pdf' | 'docx' | 'csv' | 'txt' | 'xlsx' | 'xls';

export type ProcessingStatus = 'pending' | 'extracting' | 'chunking' | 'indexing' | 'completed' | 'failed';

export interface DocumentMetadata {
  id: string;
  project_id?: string;
  filename: string;
  stored_path: string;
  file_type: DocumentType;
  file_size_bytes: number;
  file_size_readable: string;
  upload_timestamp: string;
  updated_at?: string | null;
  status: ProcessingStatus;
  processing_stage?: string;
  error_message?: string | null;
  page_count?: number | null;
  word_count: number;
  chunk_count: number;
  file_hash: string;
  extracted_summary_preview?: string | null;
  version?: number;
  is_latest?: boolean;
  supersedes_doc_id?: string | null;
  superseded_by_doc_id?: string | null;
  upload_outcome?: 'new' | 'duplicate_skipped' | 'updated_version' | 'retried' | 'failed' | string;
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
  skipped_duplicates?: DocumentMetadata[];
  updated_versions?: DocumentMetadata[];
  kb_updated?: boolean;
  kb_last_updated_at?: string | null;
  analysis_refresh_status?: string | null;
  refresh_warnings?: string[];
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
  project_id?: string;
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
  last_kb_updated_at?: string | null;
  archived_versions_count?: number;
}

export interface PipelineStatusSummary {
  project_id: string;
  has_analysis: boolean;
  status: string;
  timestamp?: string | null;
  kb_last_updated_at?: string | null;
  is_stale?: boolean;
  execution_time_ms?: number;
  errors?: Record<string, string>;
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
  documentation?: DocumentationBundle | null;
  health?: ProjectHealthScore | null;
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

// Milestone 3 Schemas

export interface ProjectWorkspaceSummary {
  id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
  document_count: number;
  total_chunks: number;
  health_score?: number | null;
  health_status: string;
  has_analysis: boolean;
  has_documentation: boolean;
}

export interface UserStoryRecord {
  story_id: string;
  story_title: string;
  user_role: string;
  user_requirement: string;
  business_value: string;
  description: string;
  acceptance_criteria: string[];
  priority: string;
  related_module: string;
  dependencies: string[];
  source_document: string;
  status: string;
  is_ai_suggested: boolean;
  manually_edited: boolean;
  created_at: string;
  updated_at: string;
}

export interface RiskRegisterRecord {
  risk_id: string;
  risk_title: string;
  risk_description: string;
  risk_category: string;
  probability: string;
  impact: string;
  severity: string;
  risk_owner: string;
  mitigation_strategy: string;
  contingency_plan: string;
  current_status: string;
  related_tasks_or_milestones: string[];
  source_document: string;
  evidence: string[];
  origin_type: 'Documented' | 'AI-Predicted';
  manually_edited: boolean;
  created_at: string;
  updated_at: string;
}

export interface ActionItemRecord {
  action_id: string;
  task_title: string;
  description: string;
  assigned_to: string;
  priority: string;
  due_date: string;
  status: string;
  related_blocker: string;
  dependencies: string[];
  recommended_next_step: string;
  source_document: string;
  manually_edited: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentationBundle {
  project_id: string;
  generated_at: string;
  updated_at: string;
  user_stories: UserStoryRecord[];
  risk_register: RiskRegisterRecord[];
  action_items: ActionItemRecord[];
  missing_documentation: string[];
  sources_used: string[];
  preserved_manual_edits: number;
  generation_warnings: string[];
}

export interface DocumentationSummary {
  project_id: string;
  has_documentation: boolean;
  user_stories_count: number;
  risk_register_count: number;
  action_items_count: number;
  missing_documentation_count: number;
  manual_edits_count: number;
  generated_at?: string | null;
  updated_at?: string | null;
  missing_documentation?: string[];
  sources_used?: string[];
}

export interface HealthWeights {
  scope_clarity: number;
  timeline_health: number;
  blocker_health: number;
}

export interface DimensionScoreDetail {
  dimension: string;
  score?: number | null;
  weight: number;
  weighted_contribution: number;
  explanation: string;
  positive_factors: string[];
  negative_factors: string[];
  missing_data_notes: string[];
}

export interface ProjectHealthScore {
  project_id: string;
  overall_score?: number | null;
  classification: string;
  color: string;
  is_provisional: boolean;
  weights: HealthWeights;
  scope_clarity: DimensionScoreDetail;
  timeline_health: DimensionScoreDetail;
  blocker_health: DimensionScoreDetail;
  positive_factors: string[];
  negative_factors: string[];
  recommendations: string[];
  missing_information: string[];
  metrics_snapshot: Record<string, any>;
  calculated_at: string;
}

export interface HealthHistoryEntry {
  timestamp: string;
  overall_score?: number | null;
  classification: string;
  scope_clarity_score?: number | null;
  timeline_health_score?: number | null;
  blocker_health_score?: number | null;
  is_provisional: boolean;
}

export interface PortfolioHealthSummary {
  aggregation_method: string;
  portfolio_score?: number | null;
  portfolio_classification: string;
  evaluated_projects_count: number;
  unavailable_projects_count: number;
  project_scores: Array<{
    project_id: string;
    project_name: string;
    overall_score?: number | null;
    classification: string;
    color: string;
    is_provisional: boolean;
  }>;
  calculated_at: string;
}

export interface AssistantEvidenceCard {
  chunk_id: string;
  document_name: string;
  page_number?: number | null;
  similarity_score: number;
  excerpt: string;
}

export interface AssistantMessageRecord {
  id: string;
  project_id: string;
  role: 'user' | 'assistant';
  content: string;
  factual_findings?: string | null;
  recommendations?: string | null;
  source_documents: string[];
  evidence_cards: AssistantEvidenceCard[];
  has_relevant_context: boolean;
  confidence_assessment: string;
  model_used: string;
  latency_ms: number;
  timestamp: string;
}

export interface AssistantChatResponse {
  project_id: string;
  user_message: AssistantMessageRecord;
  assistant_message: AssistantChatResponse['user_message'];
}

export interface AgentExecutionLogEntry {
  execution_id: string;
  agent_id: string;
  agent_name: string;
  project_id: string;
  status: 'Idle' | 'Running' | 'Completed' | 'Failed' | 'Waiting';
  started_at: string;
  completed_at?: string | null;
  duration_ms: number;
  processed_documents: number;
  generated_results_count: number;
  warnings: string[];
  error_message?: string | null;
}

export interface AgentMonitorStatus {
  agent_id: string;
  name: string;
  role: string;
  description: string;
  status: 'Idle' | 'Running' | 'Completed' | 'Failed' | 'Waiting';
  last_execution_time?: string | null;
  execution_duration_ms: number;
  processed_documents: number;
  generated_results_count: number;
  warnings: string[];
  error_message?: string | null;
  recent_history: AgentExecutionLogEntry[];
}
