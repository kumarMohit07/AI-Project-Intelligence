import os
import shutil
from fastapi import APIRouter
from app.config import settings
from app.services.vector_store import vector_store

router = APIRouter(prefix="/system", tags=["System"])

@router.get("/health")
def health_check():
    """System health check and diagnostic inspection."""
    disk_usage = shutil.disk_usage(settings.STORAGE_DIR)
    vs_stats = vector_store.get_stats()

    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "vector_store": {
            "status": "connected",
            "total_vectors": vs_stats.get("total_vectors", 0),
            "collection": vs_stats.get("collection_name"),
            "model": vs_stats.get("model_name")
        },
        "storage": {
            "upload_dir": settings.UPLOAD_DIR,
            "total_disk_gb": round(disk_usage.total / (1024**3), 2),
            "free_disk_gb": round(disk_usage.free / (1024**3), 2)
        },
        "llm_configuration": {
            "configured_provider": settings.LLM_PROVIDER,
            "gemini_enabled": bool(settings.GEMINI_API_KEY),
            "openai_enabled": bool(settings.OPENAI_API_KEY),
            "ollama_enabled": bool(settings.OLLAMA_BASE_URL and settings.LLM_PROVIDER == "ollama")
        }
    }

@router.get("/config")
def get_public_config():
    """Retrieve operational configuration parameters (excluding secrets)."""
    return {
        "app_name": settings.APP_NAME,
        "allowed_extensions": settings.ALLOWED_EXTENSIONS,
        "max_file_size_mb": settings.MAX_FILE_SIZE_MB,
        "chunk_size": settings.CHUNK_SIZE,
        "chunk_overlap": settings.CHUNK_OVERLAP,
        "top_k_retrieval": settings.TOP_K_RETRIEVAL,
        "similarity_threshold": settings.SIMILARITY_THRESHOLD,
        "llm_provider": settings.LLM_PROVIDER
    }
