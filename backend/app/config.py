import os
from pathlib import Path
from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parent.parent.parent

class Settings(BaseSettings):
    APP_NAME: str = "AI Project Intelligence & Risk Advisor"
    ENVIRONMENT: str = "development"
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    DEBUG: bool = True

    # Storage paths relative to project root
    STORAGE_DIR: str = str(BASE_DIR / "data")
    UPLOAD_DIR: str = str(BASE_DIR / "data" / "uploads")
    METADATA_DIR: str = str(BASE_DIR / "data" / "metadata")
    CHROMA_PERSIST_DIR: str = str(BASE_DIR / "data" / "chroma_db")
    AGENT_RESULTS_DIR: str = str(BASE_DIR / "data" / "agent_results")
    PROJECTS_DIR: str = str(BASE_DIR / "data" / "projects")
    DOCUMENTATION_DIR: str = str(BASE_DIR / "data" / "documentation")
    HEALTH_DIR: str = str(BASE_DIR / "data" / "health")
    CONVERSATIONS_DIR: str = str(BASE_DIR / "data" / "conversations")
    AGENT_LOGS_DIR: str = str(BASE_DIR / "data" / "agent_logs")
    MAX_FILE_SIZE_MB: int = 25
    ALLOWED_EXTENSIONS: List[str] = [
        ".pdf", ".docx", ".doc", ".csv", ".txt", ".xlsx", ".xls", ".md", ".markdown", ".json", ".log"
    ]

    @field_validator(
        "STORAGE_DIR", "UPLOAD_DIR", "METADATA_DIR", "CHROMA_PERSIST_DIR",
        "AGENT_RESULTS_DIR", "PROJECTS_DIR", "DOCUMENTATION_DIR",
        "HEALTH_DIR", "CONVERSATIONS_DIR", "AGENT_LOGS_DIR",
        mode="after"
    )
    @classmethod
    def resolve_to_absolute_path(cls, v: str) -> str:
        p = Path(v)
        if not p.is_absolute():
            return str((BASE_DIR / p).resolve())
        return str(p.resolve())

    # RAG Settings
    CHUNK_SIZE: int = 800
    CHUNK_OVERLAP: int = 150
    TOP_K_RETRIEVAL: int = 4
    SIMILARITY_THRESHOLD: float = 0.25

    # LLM Settings
    LLM_PROVIDER: str = "local"  # "local", "gemini", "openai", "ollama"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-1.5-flash"
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_API_BASE: str = "https://api.openai.com/v1"
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.2"

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()

# Ensure directories exist
os.makedirs(settings.STORAGE_DIR, exist_ok=True)
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
os.makedirs(settings.METADATA_DIR, exist_ok=True)
os.makedirs(settings.CHROMA_PERSIST_DIR, exist_ok=True)
os.makedirs(settings.AGENT_RESULTS_DIR, exist_ok=True)
os.makedirs(settings.PROJECTS_DIR, exist_ok=True)
os.makedirs(settings.DOCUMENTATION_DIR, exist_ok=True)
os.makedirs(settings.HEALTH_DIR, exist_ok=True)
os.makedirs(settings.CONVERSATIONS_DIR, exist_ok=True)
os.makedirs(settings.AGENT_LOGS_DIR, exist_ok=True)
