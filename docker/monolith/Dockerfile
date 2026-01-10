# =============================================================================
# MONOLITHIC BACKEND DOCKERFILE
# =============================================================================
# This Dockerfile creates a SINGLE container that runs ALL backend services:
#
# 1. PostgreSQL 15 - Database
# 2. llama.cpp server - LLM inference (Ministral 3B Q4_K_M)
# 3. Kokoro TTS - French text-to-speech
# 4. Node.js 20 - Backend application
#
# All services communicate via localhost. No inter-container networking.
# This simulates production deployment exactly.
#
# ⚠️  CRITICAL: Ollama is NOT used. llama.cpp provides OpenAI-compatible API.
# =============================================================================

# -----------------------------------------------------------------------------
# STAGE 1: Build llama.cpp from source
# -----------------------------------------------------------------------------
FROM debian:bookworm-slim AS llama-builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    cmake \
    git \
    curl \
    libcurl4-openssl-dev \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Clone and build llama.cpp
WORKDIR /build
RUN git clone --depth 1 https://github.com/ggerganov/llama.cpp.git && \
    cd llama.cpp && \
    cmake -B build -DGGML_NATIVE=OFF -DGGML_CPU=ON && \
    cmake --build build --config Release -j$(nproc) --target llama-server && \
    mkdir -p /llama-dist/bin /llama-dist/lib && \
    cp build/bin/llama-server /llama-dist/bin/ && \
    cp build/src/libllama.so /llama-dist/lib/ 2>/dev/null || true && \
    cp build/ggml/src/libggml*.so* /llama-dist/lib/ 2>/dev/null || true && \
    find build -name "*.so*" -exec cp {} /llama-dist/lib/ \; 2>/dev/null || true && \
    ls -la /llama-dist/bin /llama-dist/lib

# -----------------------------------------------------------------------------
# STAGE 2: Build Node.js backend dependencies
# -----------------------------------------------------------------------------
FROM node:20-bookworm-slim AS node-builder

WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --only=production

# -----------------------------------------------------------------------------
# STAGE 3: Final monolithic image
# -----------------------------------------------------------------------------
FROM debian:bookworm-slim

# Set environment variables
ENV DEBIAN_FRONTEND=noninteractive
ENV NODE_ENV=production
ENV PORT=5003
ENV DB_HOST=127.0.0.1
ENV DB_PORT=5432
ENV DB_USER=epreuves
ENV DB_NAME=exam_db
ENV TTS_URL=http://127.0.0.1:5002
ENV LLM_URL=http://127.0.0.1:8080

# Install runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    # PostgreSQL
    postgresql-15 \
    postgresql-client-15 \
    # Node.js runtime
    nodejs \
    npm \
    # Python for TTS
    python3 \
    python3-pip \
    python3-venv \
    # Audio processing for TTS
    ffmpeg \
    libsndfile1 \
    espeak-ng \
    # Utilities
    curl \
    wget \
    ca-certificates \
    gosu \
    # llama.cpp dependencies
    libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Copy llama.cpp server and libraries from builder
COPY --from=llama-builder /llama-dist/bin/llama-server /usr/local/bin/llama-server
COPY --from=llama-builder /llama-dist/lib/ /usr/local/lib/

# Update library cache
RUN ldconfig

# Create directory structure
RUN mkdir -p /app/backend /app/tts /app/models /var/log /var/run

# -----------------------------------------------------------------------------
# Setup PostgreSQL
# -----------------------------------------------------------------------------
RUN mkdir -p /var/lib/postgresql/data /var/run/postgresql /var/log && \
    touch /var/log/postgresql.log && \
    chown -R postgres:postgres /var/lib/postgresql /var/run/postgresql /var/log/postgresql.log && \
    chmod 700 /var/lib/postgresql/data

# -----------------------------------------------------------------------------
# Setup TTS (Kokoro)
# -----------------------------------------------------------------------------
WORKDIR /app/tts

# Create Python virtual environment
RUN python3 -m venv /app/tts/venv

# Install TTS dependencies
COPY docker/kokoro-tts/requirements.txt /app/tts/
# kokoro-onnx 0.4.5 requires phonemizer-fork==3.3.1, but that version removed
# EspeakWrapper.set_data_path() which kokoro-onnx's tokenizer.py still uses.
# Solution: Install phonemizer-fork 3.3.0 first, then install kokoro-onnx without deps,
# then install kokoro-onnx's other dependencies separately
RUN /app/tts/venv/bin/pip install --no-cache-dir \
    fastapi>=0.100.0 \
    'uvicorn[standard]>=0.23.0' \
    numpy>=1.24.0 \
    soundfile>=0.12.0 \
    pydantic>=2.0.0 \
    huggingface-hub>=0.20.0 \
    phonemizer-fork==3.3.0 \
    espeakng-loader>=0.2.4 \
    onnxruntime>=1.20.1 \
    colorlog>=6.9.0 && \
    /app/tts/venv/bin/pip install --no-cache-dir --no-deps kokoro-onnx==0.4.5

# Copy TTS server code
COPY docker/kokoro-tts/tts_server.py /app/tts/

# Download Kokoro models from GitHub releases
RUN mkdir -p /app/tts/models && \
    curl -L -o /app/tts/models/kokoro-v1.0.onnx \
      "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx" && \
    curl -L -o /app/tts/models/voices-v1.0.bin \
      "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin" && \
    echo "TTS models downloaded successfully"

# Set TTS environment variables  
ENV MODEL_PATH=/app/tts/models/kokoro-v1.0.onnx
ENV VOICES_PATH=/app/tts/models/voices-v1.0.bin
ENV OUTPUT_DIR=/app/tts/audio_output

RUN mkdir -p /app/tts/audio_output

# -----------------------------------------------------------------------------
# Setup Node.js Backend
# -----------------------------------------------------------------------------
WORKDIR /app/backend

# Copy Node.js dependencies from builder
COPY --from=node-builder /app/node_modules /app/backend/node_modules

# Copy backend application code
COPY backend/package*.json /app/backend/
COPY backend/server.js /app/backend/
COPY backend/seed.js /app/backend/

# Create audio directory
RUN mkdir -p /app/backend/audio

# -----------------------------------------------------------------------------
# Download LLM Model (Ministral 3B Q4_K_M)
# -----------------------------------------------------------------------------
# NOTE: This downloads ~2GB model. For production, consider:
# 1. Pre-baking into image (larger image, faster startup)
# 2. Mounting from host volume (smaller image, needs model on host)
# 3. Downloading at runtime (smaller image, slower first startup)

# Option 1: Download at build time (uncomment to enable)
# RUN curl -L -o /app/models/ministral-3b-q4_k_m.gguf \
#     "https://huggingface.co/TheBloke/Ministral-3B-Instruct-GGUF/resolve/main/ministral-3b-instruct.Q4_K_M.gguf"

# Option 2: Expect model to be mounted (default - see docker-compose or run command)
# Model path: /app/models/ministral-3b-q4_k_m.gguf

# -----------------------------------------------------------------------------
# Entrypoint
# -----------------------------------------------------------------------------
COPY docker/monolith/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Expose only the backend port
EXPOSE 5003

# Health check for the Node.js backend
HEALTHCHECK --interval=30s --timeout=10s --start-period=180s --retries=3 \
    CMD curl -f http://localhost:5003/api/health || exit 1

# Start all services
ENTRYPOINT ["/entrypoint.sh"]
