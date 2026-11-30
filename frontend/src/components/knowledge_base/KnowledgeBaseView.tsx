import React, { useState } from 'react';
import { Search, Filter, Layers, FileText, CheckCircle2, Binary, Compass, Database } from 'lucide-react';
import { DocumentMetadata, KnowledgeBaseStats, RetrievedChunk } from '../../types';
import { apiClient } from '../../api/client';

interface KnowledgeBaseViewProps {
  stats: KnowledgeBaseStats | null;
  documents: DocumentMetadata[];
}

export const KnowledgeBaseView: React.FC<KnowledgeBaseViewProps> = ({ stats, documents }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string>('all');
  const [searchResults, setSearchResults] = useState<RetrievedChunk[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setHasSearched(true);
    try {
      const docIds = selectedDocId === 'all' ? undefined : [selectedDocId];
      const results = await apiClient.searchChunks({
        question: searchQuery,
        top_k: 10,
        document_ids: docIds,
      });
      setSearchResults(results);
    } catch (err: any) {
      alert(`Search failed: ${err.message}`);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Vector Knowledge Base Explorer</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Inspect indexed semantic chunks, vector similarity distributions, and metadata relations stored in ChromaDB.
          </p>
        </div>
      </div>

      {/* Vector Store Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Embedding Model</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <Binary className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-lg font-bold text-slate-900 tracking-tight">
              Standard Semantic
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {stats?.vector_dimension || 384}-dimensional dense vectors
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Distance Metric</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
              <Compass className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-lg font-bold text-slate-900 tracking-tight">
              Cosine Similarity
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Normalized angle dot-product
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Indexed Vectors</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <Database className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-lg font-bold text-slate-900 tracking-tight flex items-baseline gap-2">
              <span>{stats?.total_chunks ?? 0}</span>
              <span className="text-xs font-normal text-slate-500">active vectors</span>
            </div>
            <div className="text-xs text-emerald-600 font-medium flex items-center gap-1.5 mt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>In sync with document store</span>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vector space by semantic keyword, requirement, or risk topic..."
              className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:border-transparent transition"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-slate-900 transition"
            >
              <option value="all">All Documents ({documents.length})</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={isSearching || !searchQuery.trim()}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 transition shrink-0"
            >
              {isSearching ? 'Searching...' : 'Explore Vectors'}
            </button>
          </div>
        </form>
      </div>

      {/* Results / Empty state */}
      <div className="space-y-4">
        {hasSearched ? (
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-3 px-1">
              <span>Found {searchResults.length} relevant vector chunk(s)</span>
              <span>Sorted by Cosine Similarity</span>
            </div>

            {searchResults.length === 0 ? (
              <div className="bg-white p-12 text-center rounded-xl border border-slate-200 text-slate-500 text-xs">
                No matching chunks found above threshold for "{searchQuery}".
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {searchResults.map((chunk) => (
                  <div
                    key={chunk.chunk_id}
                    className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2 hover:border-slate-300 transition"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span className="font-semibold text-slate-900">{chunk.document_name}</span>
                        {chunk.page_number && (
                          <span className="text-slate-600 bg-slate-100 px-2 py-0.5 rounded text-xs font-medium">
                            Page {chunk.page_number}
                          </span>
                        )}
                        <span className="font-mono text-slate-500 text-xs">
                          Chunk #{chunk.chunk_index} ({chunk.chunk_id})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 text-xs">Similarity:</span>
                        <span
                          className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                            chunk.similarity_score >= 0.6
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {(chunk.similarity_score * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="text-xs text-slate-700 font-mono bg-slate-50 p-3 rounded-lg border border-slate-100 whitespace-pre-wrap leading-relaxed">
                      {chunk.content}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white p-12 text-center rounded-xl border border-slate-200 space-y-3">
            <Layers className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-medium text-slate-700">Vector Knowledge Base Ready</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Query the vector index to view exact mathematical similarity rankings and inspect chunk boundaries across your documents.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
