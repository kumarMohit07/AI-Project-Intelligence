#!/bin/bash
# AI Project Intelligence & Risk Advisor - Local Development Server Launcher

set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_ROOT"

echo "=========================================================="
echo " Starting AI Project Intelligence & Risk Advisor (M1)"
echo "=========================================================="

# Check Python venv
if [ ! -d "backend/venv" ]; then
    echo "Creating Python virtual environment in backend/venv..."
    python3 -m venv backend/venv
    source backend/venv/bin/activate
    pip install fastapi uvicorn python-multipart pydantic pydantic-settings python-dotenv pymupdf python-docx pandas numpy requests chromadb
else
    source backend/venv/bin/activate
fi

# Ensure data directories exist
mkdir -p data/uploads data/metadata data/chroma_db

# Trap to kill background processes on exit
cleanup() {
    echo ""
    echo "Shutting down servers..."
    kill $BACKEND_PID 2>/dev/null || true
    kill $FRONTEND_PID 2>/dev/null || true
    exit 0
}
trap cleanup SIGINT SIGTERM EXIT

# Start Backend FastAPI Server
echo "Starting FastAPI backend server on http://localhost:8000..."
export PYTHONPATH="$PROJECT_ROOT/backend"
cd "$PROJECT_ROOT/backend"
"$PROJECT_ROOT/backend/venv/bin/uvicorn" app.main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

# Start Frontend Vite Server
echo "Starting Vite React frontend server on http://localhost:5173..."
cd "$PROJECT_ROOT/frontend"
npm run dev &
FRONTEND_PID=$!

echo ""
echo "=========================================================="
echo " Services are running:"
echo " - Frontend Web App:     http://localhost:5173"
echo " - Backend API Server:   http://localhost:8000"
echo " - OpenAPI Documentation: http://localhost:8000/docs"
echo " Press Ctrl+C to terminate both servers."
echo "=========================================================="

# Wait for background processes
wait $BACKEND_PID $FRONTEND_PID
