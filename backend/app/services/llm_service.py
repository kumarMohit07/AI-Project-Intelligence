import json
import re
import time
import logging
from typing import Dict, Any, Optional, Type, TypeVar
import requests
from pydantic import BaseModel
from app.config import settings

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

class LLMService:
    """Unified LLM service supporting Gemini, OpenAI, Ollama, and Local Grounded Fallback."""

    def __init__(self):
        self.provider = settings.LLM_PROVIDER.lower().strip()
        self.gemini_key = settings.GEMINI_API_KEY
        self.openai_key = settings.OPENAI_API_KEY
        self.ollama_url = settings.OLLAMA_BASE_URL

    def generate_structured_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema_class: Type[T],
        temperature: float = 0.1,
        max_retries: int = 1
    ) -> Optional[T]:
        """Calls the configured LLM provider and parses the result into the requested Pydantic schema."""
        for attempt in range(max_retries + 1):
            raw_text = None
            try:
                if self.provider == "gemini" and self.gemini_key:
                    raw_text = self._call_gemini(system_prompt, user_prompt, temperature)
                elif self.provider == "openai" and self.openai_key:
                    raw_text = self._call_openai(system_prompt, user_prompt, temperature)
                elif self.provider == "ollama" and self.ollama_url:
                    raw_text = self._call_ollama(system_prompt, user_prompt, temperature)
            except requests.exceptions.ConnectionError as ce:
                logger.warning(f"LLM API host unreachable ({type(ce).__name__}). Falling back immediately to local grounded heuristics.")
                break
            except Exception as e:
                logger.warning(f"LLM API call failed (attempt {attempt+1}/{max_retries+1}): {str(e)}")

            if raw_text:
                parsed = self._extract_and_validate_json(raw_text, schema_class)
                if parsed is not None:
                    return parsed

        return None

    def _extract_and_validate_json(self, text: str, schema_class: Type[T]) -> Optional[T]:
        """Strips markdown code blocks, extracts JSON object, and validates with Pydantic."""
        try:
            cleaned = text.strip()
            # Remove ```json and ``` fences if present
            if "```json" in cleaned:
                cleaned = re.sub(r"```json\s*", "", cleaned)
                cleaned = re.sub(r"```\s*$", "", cleaned)
            elif "```" in cleaned:
                cleaned = re.sub(r"```\s*", "", cleaned)

            # Find outer brackets
            match = re.search(r"(\{.*\})", cleaned, re.DOTALL)
            if match:
                cleaned = match.group(1)

            data = json.loads(cleaned)
            return schema_class.model_validate(data)
        except Exception as e:
            logger.error(f"Failed to parse and validate JSON against {schema_class.__name__}: {str(e)}")
            return None

    def _call_gemini(self, system_prompt: str, user_prompt: str, temperature: float) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent?key={self.gemini_key}"
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": f"SYSTEM INSTRUCTIONS:\n{system_prompt}\n\nUSER PROMPT:\n{user_prompt}\n\nRespond ONLY with a valid JSON object matching the requested schema. No conversational prose or markdown formatting outside JSON."}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json"
            }
        }
        resp = requests.post(url, json=payload, timeout=(3.0, 15.0))
        resp.raise_for_status()
        data = resp.json()
        return data["candidates"][0]["content"]["parts"][0]["text"].strip()

    def _call_openai(self, system_prompt: str, user_prompt: str, temperature: float) -> str:
        url = f"{settings.OPENAI_API_BASE.rstrip('/')}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.openai_key}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": settings.OPENAI_MODEL,
            "messages": [
                {"role": "system", "content": system_prompt + "\nRespond with valid JSON only."},
                {"role": "user", "content": user_prompt}
            ],
            "temperature": temperature,
            "response_format": {"type": "json_object"}
        }
        resp = requests.post(url, json=payload, headers=headers, timeout=(3.0, 15.0))
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"].strip()

    def _call_ollama(self, system_prompt: str, user_prompt: str, temperature: float) -> str:
        url = f"{self.ollama_url.rstrip('/')}/api/generate"
        payload = {
            "model": settings.OLLAMA_MODEL,
            "system": system_prompt,
            "prompt": user_prompt,
            "format": "json",
            "stream": False,
            "options": {"temperature": temperature}
        }
        resp = requests.post(url, json=payload, timeout=30)
        resp.raise_for_status()
        return resp.json().get("response", "").strip()

llm_service = LLMService()
