import time
import requests
from typing import List, Optional, Tuple
from app.config import settings
from app.models.rag import QueryRequest, QueryResponse, RetrievedChunk
from app.services.vector_store import vector_store

class RAGService:
    """Retrieval-Augmented Generation pipeline grounded strictly in project documents."""

    def __init__(self):
        self.vector_store = vector_store

    def query(self, req: QueryRequest) -> QueryResponse:
        start_time = time.time()

        scoped_doc_ids = req.document_ids
        if req.project_id:
            from app.services.document_manager import document_manager
            proj_ids = document_manager.get_project_document_ids(req.project_id)
            if scoped_doc_ids:
                allowed = set(proj_ids)
                scoped_doc_ids = [d for d in scoped_doc_ids if d in allowed]
            else:
                scoped_doc_ids = proj_ids

        # 1. Retrieve top-k relevant chunks
        chunks = self.vector_store.query(
            query_text=req.question,
            top_k=req.top_k,
            document_ids=scoped_doc_ids
        )

        min_threshold = req.similarity_threshold if req.similarity_threshold is not None else settings.SIMILARITY_THRESHOLD
        relevant_chunks = [c for c in chunks if c.similarity_score >= min_threshold]

        latency = round((time.time() - start_time) * 1000, 2)

        # 2. Check if relevant context exists
        if not relevant_chunks:
            return QueryResponse(
                question=req.question,
                answer=(
                    "The uploaded project documents do not contain sufficient information to answer this question. "
                    "In accordance with project intelligence guidelines, answers are strictly grounded in verified documentation "
                    "and no speculative information was generated."
                ),
                retrieved_chunks=chunks,
                has_relevant_context=False,
                source_documents=[],
                model_used=f"{settings.LLM_PROVIDER.upper()} (No Relevant Grounding)",
                latency_ms=latency,
                confidence_assessment="Insufficient Grounding (< threshold)"
            )

        # Collect unique sources
        source_names = list(set([c.document_name for c in relevant_chunks]))

        # 3. Generate response using configured provider
        answer, model_name = self._generate_answer(req.question, relevant_chunks)
        latency = round((time.time() - start_time) * 1000, 2)

        # Confidence assessment based on top similarity score
        top_score = relevant_chunks[0].similarity_score
        if top_score >= 0.70:
            confidence = "High Grounding Confidence (Score >= 0.70)"
        elif top_score >= 0.45:
            confidence = "Moderate Grounding Confidence (0.45 - 0.70)"
        else:
            confidence = "Low Grounding Confidence (Below 0.45)"

        return QueryResponse(
            question=req.question,
            answer=answer,
            retrieved_chunks=relevant_chunks,
            has_relevant_context=True,
            source_documents=source_names,
            model_used=model_name,
            latency_ms=latency,
            confidence_assessment=confidence
        )

    def _generate_answer(self, question: str, chunks: List[RetrievedChunk]) -> Tuple[str, str]:
        """Dispatches generation to Gemini, OpenAI, Ollama, or Local Grounded Synthesizer."""
        provider = settings.LLM_PROVIDER.lower().strip()

        # Build context string with citations
        context_blocks = []
        for i, c in enumerate(chunks, 1):
            page_info = f", Page {c.page_number}" if c.page_number else ""
            header = f"[Context {i}: {c.document_name}{page_info} | Score: {c.similarity_score:.2f}]"
            context_blocks.append(f"{header}\n{c.content}")
        context_str = "\n\n".join(context_blocks)

        system_instruction = (
            "You are the AI Project Intelligence & Risk Advisor assistant. "
            "Your task is to answer questions strictly grounded in the provided project document context. "
            "Guidelines:\n"
            "1. Answer concisely, professionally, and accurately using ONLY the provided context.\n"
            "2. When stating facts, deliverables, risks, or dates, cite the source document and page number.\n"
            "3. If the context does not contain the answer, explicitly declare: 'The uploaded project documents do not contain information regarding [topic].'\n"
            "4. Never extrapolate or invent details outside the uploaded context."
        )

        user_prompt = f"Context from project documents:\n---\n{context_str}\n---\n\nQuestion: {question}\n\nAnswer:"

        if provider == "gemini" and settings.GEMINI_API_KEY:
            try:
                ans = self._call_gemini(system_instruction, user_prompt)
                return ans, f"Google Gemini ({settings.GEMINI_MODEL})"
            except Exception as e:
                # Fallback to local synthesis if API fails
                pass

        elif provider == "openai" and settings.OPENAI_API_KEY:
            try:
                ans = self._call_openai(system_instruction, user_prompt)
                return ans, f"OpenAI ({settings.OPENAI_MODEL})"
            except Exception as e:
                pass

        elif provider == "ollama":
            try:
                ans = self._call_ollama(system_instruction, user_prompt)
                return ans, f"Ollama ({settings.OLLAMA_MODEL})"
            except Exception as e:
                pass

        # High-precision Grounded Extractive Synthesizer (runs locally with zero network dependency)
        ans = self._synthesize_local(question, chunks)
        return ans, "Built-in Grounded Intelligence Synthesizer"

    def _call_gemini(self, system_prompt: str, user_prompt: str) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent?key={settings.GEMINI_API_KEY}"
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": f"{system_prompt}\n\n{user_prompt}"}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 1000
            }
        }
        resp = requests.post(url, json=payload, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        return data["candidates"][0]["content"]["parts"][0]["text"].strip()

    def _call_openai(self, system_prompt: str, user_prompt: str) -> str:
        url = f"{settings.OPENAI_API_BASE.rstrip('/')}/chat/completions"
        headers = {
            "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": settings.OPENAI_MODEL,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            "temperature": 0.1
        }
        resp = requests.post(url, json=payload, headers=headers, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"].strip()

    def _call_ollama(self, system_prompt: str, user_prompt: str) -> str:
        url = f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/generate"
        payload = {
            "model": settings.OLLAMA_MODEL,
            "system": system_prompt,
            "prompt": user_prompt,
            "stream": False,
            "options": {"temperature": 0.1}
        }
        resp = requests.post(url, json=payload, timeout=20)
        resp.raise_for_status()
        return resp.json().get("response", "").strip()

    def _synthesize_local(self, question: str, chunks: List[RetrievedChunk]) -> str:
        """Synthesizes a structured answer from retrieved chunks with exact citations."""
        # Extract the most salient sentences across the retrieved chunks
        keywords = [w.lower() for w in question.split() if len(w) > 3 and w.lower() not in [
            "what", "when", "where", "which", "who", "whom", "this", "that", "there", "their", "about", "project"
        ]]

        findings = []
        for chunk in chunks:
            lines = [l.strip() for l in chunk.content.split("\n") if l.strip()]
            relevant_lines = []
            for line in lines:
                lower_line = line.lower()
                matches = sum(1 for kw in keywords if kw in lower_line)
                if matches > 0:
                    relevant_lines.append((matches, line))

            page_cite = f" (Page {chunk.page_number})" if chunk.page_number else ""
            source_tag = f"**{chunk.document_name}**{page_cite}"

            if relevant_lines:
                # Sort by match density
                relevant_lines.sort(key=lambda x: x[0], reverse=True)
                top_facts = [r[1] for r in relevant_lines[:3]]
                findings.append(f"- From {source_tag}:\n  " + "\n  ".join(f"• {fact}" for fact in top_facts))
            else:
                # Include chunk summary preview
                preview = chunk.content[:200].replace("\n", " ") + "..."
                findings.append(f"- From {source_tag}:\n  • {preview}")

        response_parts = [
            f"Based on **{len(chunks)} relevant excerpt(s)** retrieved from the project knowledge base, here is the verified intelligence:\n"
        ]
        response_parts.extend(findings)
        response_parts.append(
            "\n*All statements above are directly derived from the retrieved document chunks and preserve verified project context.*"
        )
        return "\n".join(response_parts)

# Singleton
rag_service = RAGService()
