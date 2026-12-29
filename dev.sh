#!/bin/bash
# =============================================================================
# FAST NATIVE DEVELOPMENT STARTUP SCRIPT
# =============================================================================
# Starts ALL services locally for rapid development iteration.
# No Docker needed - direct native execution for instant feedback.
#
# Usage:
#   ./dev.sh           # Start all services
#   ./dev.sh backend   # Start only backend
#   ./dev.sh tts       # Start only TTS
#   ./dev.sh frontend  # Start only frontend
#   ./dev.sh llm       # Start only LLM (Ollama)
#   ./dev.sh stop      # Stop all services
#   ./dev.sh status    # Check service status
# =============================================================================

set -e

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_ROOT"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# PID file locations
PID_DIR="$PROJECT_ROOT/.dev-pids"
mkdir -p "$PID_DIR"

# =============================================================================
# HELPER FUNCTIONS
# =============================================================================

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[✓]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

check_port() {
    local port=$1
    lsof -i ":$port" > /dev/null 2>&1
}

wait_for_port() {
    local port=$1
    local service=$2
    local max_wait=${3:-30}
    local waited=0
    
    while ! check_port "$port" && [ $waited -lt $max_wait ]; do
        sleep 1
        waited=$((waited + 1))
    done
    
    if check_port "$port"; then
        log_success "$service is ready on port $port"
        return 0
    else
        log_error "$service failed to start on port $port after ${max_wait}s"
        return 1
    fi
}

# =============================================================================
# SERVICE FUNCTIONS
# =============================================================================

check_postgres() {
    log_info "Checking PostgreSQL..."
    if pg_isready -h localhost -p 5432 > /dev/null 2>&1; then
        log_success "PostgreSQL is running on port 5432"
        
        # Check if exam_db exists
        if psql -h localhost -d exam_db -c "SELECT 1;" > /dev/null 2>&1; then
            log_success "Database 'exam_db' exists"
        else
            log_warn "Database 'exam_db' not found. Creating..."
            createdb exam_db 2>/dev/null || psql -h localhost -c "CREATE DATABASE exam_db;" 2>/dev/null || true
            log_info "Run 'cd backend && node seed.js' to seed the database"
        fi
        return 0
    else
        log_error "PostgreSQL is NOT running!"
        log_info "Start it with: brew services start postgresql@15"
        log_info "Or use Docker: docker compose up -d"
        return 1
    fi
}

start_llm() {
    log_info "Starting LLM service (Ollama)..."
    
    # Check if Ollama is installed
    if ! command -v ollama &> /dev/null; then
        log_error "Ollama not installed. Install with: brew install ollama"
        return 1
    fi
    
    # Check if Ollama is already running
    if curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
        log_success "Ollama is already running on port 11434"
    else
        log_info "Starting Ollama server..."
        ollama serve > "$PID_DIR/ollama.log" 2>&1 &
        echo $! > "$PID_DIR/ollama.pid"
        sleep 2
        
        if ! curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
            log_error "Failed to start Ollama"
            return 1
        fi
        log_success "Ollama started on port 11434"
    fi
    
    # Check/pull a French-capable model
    if ollama list | grep -q "ministral-3\|qwen2.5:3b"; then
        log_success "A French-capable model is available"
    else
        log_info "Pulling ministral-3 model (this may take a few minutes)..."
        ollama pull ministral-3
        log_success "Model ministral-3 ready"
    fi
    
    return 0
}

start_tts() {
    log_info "Starting TTS server..."
    
    if check_port 5002; then
        log_warn "Port 5002 already in use - TTS may already be running"
        return 0
    fi
    
    local TTS_DIR="$PROJECT_ROOT/backend/tts"
    
    # Check if venv exists
    if [ ! -d "$TTS_DIR/venv_mlx" ]; then
        log_info "TTS virtual environment not found. Running setup..."
        cd "$TTS_DIR"
        ./setup_mlx.sh
        cd "$PROJECT_ROOT"
    fi
    
    # Start TTS server in background using absolute python path
    export PYTORCH_ENABLE_MPS_FALLBACK=1
    
    log_info "Starting TTS server (model is cached after first download)..."
    "$TTS_DIR/venv_mlx/bin/python" "$TTS_DIR/tts_server_mlx.py" > "$PID_DIR/tts.log" 2>&1 &
    echo $! > "$PID_DIR/tts.pid"
    
    # Wait for TTS to be ready (can take 30+ seconds on first run)
    wait_for_port 5002 "TTS" 60
}

start_backend() {
    log_info "Starting Node.js backend..."
    
    if check_port 5006; then
        log_warn "Port 5006 already in use - backend may already be running"
        return 0
    fi
    
    cd "$PROJECT_ROOT/backend"
    
    # Check if node_modules exists
    if [ ! -d "node_modules" ]; then
        log_info "Installing backend dependencies..."
        npm install
    fi
    
    # Start backend with nodemon for hot reload
    npm run dev > "$PID_DIR/backend.log" 2>&1 &
    echo $! > "$PID_DIR/backend.pid"
    
    wait_for_port 5006 "Backend" 15
    cd "$PROJECT_ROOT"
}

start_frontend() {
    log_info "Starting React frontend..."
    
    if check_port 5173; then
        log_warn "Port 5173 already in use - frontend may already be running"
        return 0
    fi
    
    cd "$PROJECT_ROOT/frontend"
    
    # Check if node_modules exists
    if [ ! -d "node_modules" ]; then
        log_info "Installing frontend dependencies..."
        npm install
    fi
    
    # Start Vite dev server
    npm run dev > "$PID_DIR/frontend.log" 2>&1 &
    echo $! > "$PID_DIR/frontend.pid"
    
    wait_for_port 5173 "Frontend" 15
    cd "$PROJECT_ROOT"
}

stop_services() {
    log_info "Stopping development services..."
    
    for pidfile in "$PID_DIR"/*.pid; do
        if [ -f "$pidfile" ]; then
            service=$(basename "$pidfile" .pid)
            pid=$(cat "$pidfile")
            if kill -0 "$pid" 2>/dev/null; then
                log_info "Stopping $service (PID: $pid)..."
                kill "$pid" 2>/dev/null || true
                rm "$pidfile"
            fi
        fi
    done
    
    # Kill any lingering processes on dev ports
    for port in 5002 5006 5173; do
        pid=$(lsof -ti ":$port" 2>/dev/null || true)
        if [ -n "$pid" ]; then
            log_info "Killing process on port $port (PID: $pid)..."
            kill "$pid" 2>/dev/null || true
        fi
    done
    
    log_success "All services stopped"
}

show_status() {
    echo ""
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║               DELF B1 Exam Portal - Dev Status               ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo ""
    
    # PostgreSQL
    if pg_isready -h localhost -p 5432 > /dev/null 2>&1; then
        echo -e "  PostgreSQL (5432)    ${GREEN}● Running${NC}"
    else
        echo -e "  PostgreSQL (5432)    ${RED}○ Stopped${NC}"
    fi
    
    # LLM (Ollama)
    if curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
        echo -e "  Ollama LLM (11434)   ${GREEN}● Running${NC}"
    else
        echo -e "  Ollama LLM (11434)   ${RED}○ Stopped${NC}"
    fi
    
    # TTS
    if curl -s http://localhost:5002/health > /dev/null 2>&1; then
        echo -e "  TTS Server (5002)    ${GREEN}● Running${NC}"
    else
        echo -e "  TTS Server (5002)    ${RED}○ Stopped${NC}"
    fi
    
    # Backend
    if curl -s http://localhost:5006/api/health > /dev/null 2>&1; then
        echo -e "  Backend API (5006)   ${GREEN}● Running${NC}"
    else
        echo -e "  Backend API (5006)   ${RED}○ Stopped${NC}"
    fi
    
    # Frontend
    if check_port 5173; then
        echo -e "  Frontend (5173)      ${GREEN}● Running${NC}"
    else
        echo -e "  Frontend (5173)      ${RED}○ Stopped${NC}"
    fi
    
    echo ""
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║  App URL: http://localhost:5173                              ║"
    echo "║  API URL: http://localhost:5006/api                          ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo ""
}

start_all() {
    echo ""
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║         🚀 Starting DELF B1 Exam Portal (Native Dev)         ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo ""
    
    check_postgres || exit 1
    start_llm || log_warn "LLM not available - AI features will be limited"
    start_tts || log_warn "TTS not available - audio features will be limited"
    start_backend || exit 1
    start_frontend || exit 1
    
    echo ""
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║                    ✅ All Services Started                   ║"
    echo "╠══════════════════════════════════════════════════════════════╣"
    echo "║  Frontend:    http://localhost:5173                          ║"
    echo "║  Backend:     http://localhost:5006/api                      ║"
    echo "║  TTS:         http://localhost:5002                          ║"
    echo "║  Ollama:      http://localhost:11434                         ║"
    echo "║  PostgreSQL:  localhost:5432                                 ║"
    echo "╠══════════════════════════════════════════════════════════════╣"
    echo "║  Logs: .dev-pids/*.log                                       ║"
    echo "║  Stop: ./dev.sh stop                                         ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo ""
}

# =============================================================================
# MAIN
# =============================================================================

case "${1:-all}" in
    all)
        start_all
        ;;
    backend)
        check_postgres || exit 1
        start_backend
        ;;
    tts)
        start_tts
        ;;
    frontend)
        start_frontend
        ;;
    llm)
        start_llm
        ;;
    stop)
        stop_services
        ;;
    status)
        show_status
        ;;
    *)
        echo "Usage: $0 {all|backend|tts|frontend|llm|stop|status}"
        exit 1
        ;;
esac
