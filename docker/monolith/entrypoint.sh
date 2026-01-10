#!/bin/bash
# =============================================================================
# MONOLITHIC BACKEND ENTRYPOINT
# =============================================================================
# This script starts ALL services inside a single container:
# 1. PostgreSQL database
# 2. llama.cpp server (LLM inference - replaces Docker Model Runner)
# 3. Kokoro TTS server (French speech synthesis)
# 4. Node.js backend (application server)
#
# All services run on localhost, simulating production exactly.
# =============================================================================

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

echo "============================================================================="
echo "  DELF B1 EXAM PORTAL - MONOLITHIC BACKEND CONTAINER"
echo "============================================================================="
echo ""

# =============================================================================
# 1. START POSTGRESQL
# =============================================================================
log_info "Starting PostgreSQL..."

# PostgreSQL binaries location
PG_BIN="/usr/lib/postgresql/15/bin"

# Ensure proper ownership (volume mounts may have wrong permissions)
chown -R postgres:postgres /var/lib/postgresql /var/run/postgresql 2>/dev/null || true
chmod 700 /var/lib/postgresql/data 2>/dev/null || true

# Clean up stale lock files from previous container runs
if [ -f /var/lib/postgresql/data/postmaster.pid ]; then
    log_warning "Found stale postmaster.pid, removing..."
    rm -f /var/lib/postgresql/data/postmaster.pid
fi
rm -f /var/run/postgresql/.s.PGSQL.5432* 2>/dev/null || true

# Initialize database if not exists
if [ ! -f /var/lib/postgresql/data/PG_VERSION ]; then
    log_info "Initializing PostgreSQL database..."
    su postgres -c "$PG_BIN/initdb -D /var/lib/postgresql/data"
    
    # Configure PostgreSQL for local connections
    echo "host all all 127.0.0.1/32 trust" >> /var/lib/postgresql/data/pg_hba.conf
    echo "local all all trust" >> /var/lib/postgresql/data/pg_hba.conf
fi

# Start PostgreSQL
su postgres -c "$PG_BIN/pg_ctl -D /var/lib/postgresql/data -l /var/log/postgresql.log start"

# Wait for PostgreSQL to be ready
log_info "Waiting for PostgreSQL to be ready..."
for i in {1..30}; do
    if su postgres -c "$PG_BIN/pg_isready -q"; then
        log_success "PostgreSQL is ready"
        break
    fi
    sleep 1
done

# Create database and user if not exists
su postgres -c "$PG_BIN/psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='${DB_USER:-epreuves}'\" | grep -q 1 || $PG_BIN/createuser ${DB_USER:-epreuves}"
su postgres -c "$PG_BIN/psql -tc \"SELECT 1 FROM pg_database WHERE datname='${DB_NAME:-exam_db}'\" | grep -q 1 || $PG_BIN/createdb -O ${DB_USER:-epreuves} ${DB_NAME:-exam_db}"

if [ -n "${DB_PASSWORD}" ]; then
    su postgres -c "$PG_BIN/psql -c \"ALTER USER ${DB_USER:-epreuves} WITH PASSWORD '${DB_PASSWORD}';\""
fi

log_success "PostgreSQL configured: ${DB_USER:-epreuves}@localhost:5432/${DB_NAME:-exam_db}"

# =============================================================================
# 2. START LLAMA.CPP SERVER (LLM)
# =============================================================================
log_info "Starting llama.cpp server (LLM inference)..."

# Check if model exists
MODEL_PATH="/app/models/ministral-3b-q4_k_m.gguf"
if [ ! -f "$MODEL_PATH" ]; then
    log_error "Model not found at $MODEL_PATH"
    log_info "The model should be mounted or downloaded during build"
    exit 1
fi

# Start llama.cpp server in background
# API compatible with OpenAI /v1/chat/completions
/usr/local/bin/llama-server \
    --model "$MODEL_PATH" \
    --host 127.0.0.1 \
    --port 8080 \
    --ctx-size 4096 \
    --threads $(nproc) \
    --parallel 2 \
    > /var/log/llama-server.log 2>&1 &

LLAMA_PID=$!
echo $LLAMA_PID > /var/run/llama-server.pid

# Wait for llama.cpp to be ready
log_info "Waiting for LLM server to load model (this may take a minute)..."
for i in {1..120}; do
    if curl -s http://127.0.0.1:8080/health > /dev/null 2>&1; then
        log_success "LLM server is ready (llama.cpp)"
        break
    fi
    if [ $i -eq 120 ]; then
        log_error "LLM server failed to start. Check /var/log/llama-server.log"
        exit 1
    fi
    sleep 1
done

# =============================================================================
# 3. START TTS SERVER (KOKORO)
# =============================================================================
log_info "Starting Kokoro TTS server..."

cd /app/tts
source /app/tts/venv/bin/activate

# Start TTS server in background
python tts_server.py > /var/log/tts-server.log 2>&1 &
TTS_PID=$!
echo $TTS_PID > /var/run/tts-server.pid

# Wait for TTS to be ready
log_info "Waiting for TTS server to load model..."
for i in {1..120}; do
    if curl -s http://127.0.0.1:5002/health > /dev/null 2>&1; then
        log_success "TTS server is ready (Kokoro)"
        break
    fi
    if [ $i -eq 120 ]; then
        log_error "TTS server failed to start. Check /var/log/tts-server.log"
        exit 1
    fi
    sleep 1
done

deactivate
cd /app/backend

# =============================================================================
# 4. START NODE.JS BACKEND
# =============================================================================
log_info "Starting Node.js backend server..."

# Export environment variables for localhost services
export DB_HOST=127.0.0.1
export DB_PORT=5432
export TTS_URL=http://127.0.0.1:5002
export LLM_URL=http://127.0.0.1:8080

echo ""
echo "============================================================================="
echo "  ALL SERVICES STARTED"
echo "============================================================================="
echo ""
echo "  PostgreSQL:  127.0.0.1:5432"
echo "  LLM Server:  127.0.0.1:8080 (llama.cpp, Ministral 3B Q4_K_M)"
echo "  TTS Server:  127.0.0.1:5002 (Kokoro, French ff_siwis)"
echo "  Backend:     0.0.0.0:${PORT:-5003}"
echo ""
echo "============================================================================="
echo ""

# Run Node.js in foreground (keeps container alive)
exec node server.js
