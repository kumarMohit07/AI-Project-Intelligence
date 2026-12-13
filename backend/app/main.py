import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from app.config import settings
from app.api.endpoints import documents, rag, agents, system, projects, documentation, assistant

app = FastAPI(
    title=settings.APP_NAME,
    description="Project intelligence and risk advisory platform powered by RAG and multi-agent architecture.",
    version="3.0.0"
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_origin_regex=r"^https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Routers
app.include_router(documents.router, prefix="/api")
app.include_router(rag.router, prefix="/api")
app.include_router(agents.router, prefix="/api")
app.include_router(system.router, prefix="/api")
app.include_router(projects.router, prefix="/api")
app.include_router(documentation.router, prefix="/api")
app.include_router(assistant.router, prefix="/api")

# Static frontend assets
FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
ASSETS_DIR = FRONTEND_DIST / "assets"

if ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")

@app.get("/api/info")
def root_info():
    return {
        "project": settings.APP_NAME,
        "version": "1.0.0",
        "docs_url": "/docs",
        "api_prefix": "/api"
    }

@app.get("/{full_path:path}")
def serve_spa(full_path: str):
    target_file = FRONTEND_DIST / full_path
    if full_path and target_file.exists() and target_file.is_file():
        return FileResponse(target_file)
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {
        "project": settings.APP_NAME,
        "version": "1.0.0",
        "docs_url": "/docs",
        "api_prefix": "/api"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
