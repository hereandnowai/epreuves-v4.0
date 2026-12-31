# 🇫🇷 DELF B1 Exam Portal

A full-stack French language examination platform for DELF B1 certification practice. Built with React (Vite) frontend, Node.js/Express backend, PostgreSQL database, and MLX-optimized Text-to-Speech powered by Kokoro for natural French speech synthesis on Apple Silicon.

---

## 📑 Table of Contents

- [Features](#-features)
- [Quick Start (Development)](#-quick-start-development)
- [Architecture](#-architecture)
- [Development Setup (Manual)](#-development-setup-manual)
- [Production Deployment](#-production-deployment)
- [Troubleshooting](#-troubleshooting)
- [API Reference](#-api-reference)

---

## ✨ Features

- **Complete DELF B1 Exam Simulation** - All 4 parts of the official exam

  - 🎧 **Compréhension de l'oral** (Listening Comprehension)
  - 📖 **Compréhension des écrits** (Reading Comprehension)
  - ✍️ **Production écrite** (Written Production) with AI evaluation
  - 🎙️ **Production orale** (Oral Production) with AI examiner interview

- **AI-Powered Features**

  - Real-time written production evaluation using Ollama (Qwen2.5:3b)
  - Interactive oral exam with AI examiner (Sophie Martin)
  - Natural French TTS voice synthesis

- **Modern Tech Stack**
  - React 19 + Vite for blazing-fast frontend
  - TailwindCSS for styling
  - MLX-optimized Kokoro TTS for Apple Silicon
  - PostgreSQL for exam data storage

---

## 🚀 Quick Start (Development)

**One-command startup** for native development (no Docker required):

### First-time setup

```bash
git clone https://github.com/hereandnowai/epreuves-v4.0.git
cd epreuves-v4.0
cp .env.example backend/.env   # then set DB_USER, DB_PASSWORD, SESSION_SECRET
createdb exam_db
(cd backend && npm ci && node seed.js)   # prints the generated account passwords
(cd frontend && npm ci)
./backend/tts/setup_mlx.sh
```

**Listening audio is not included in this repository.** Obtain the official sample recordings from [France Éducation international](https://www.france-education-international.fr/) and save them in `backend/audio/` under these names:

- `delf-dalf-a1-tp-demo-complet.mp3`
- `delf-a2-tp-coll-exemple2-integral.mp3`
- `delf-b1-tp-coll-exemple1-integral.mp3` (also copy to `frontend/public/audio/`)
- `delf-b2-tp-coll-exemple1-integral.mp3`

### Run

```bash
# Start all services (PostgreSQL, Ollama, TTS, Backend, Frontend)
./dev.sh

# Check status
./dev.sh status

# Stop all services
./dev.sh stop
```

Prerequisites: `brew install postgresql@15 ollama` and have PostgreSQL running.

---

## 🏗️ Architecture

### Development Architecture (Native)

For fast iteration, all services run **natively** on your machine:

```
┌─────────────────────────────────────────────────────────────┐
│                    YOUR MACHINE (Native)                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   ┌─────────────────┐         ┌─────────────────┐           │
│   │   Frontend      │  HTTP   │   Backend       │           │
│   │   (Vite)        │────────▶│   (Node.js)     │           │
│   │   :5173         │         │   :5003         │           │
│   └─────────────────┘         └────────┬────────┘           │
│                                        │                    │
│                    ┌──────────────────┬┼──────────────────┐ │
│                    ▼                  ▼│                  ▼ │
│   ┌─────────────────┐   ┌──────────────┐   ┌──────────────┐ │
│   │   PostgreSQL    │   │   Ollama     │   │   Kokoro TTS │ │
│   │   :5432         │   │   :11434     │   │   :5002      │ │
│   │   (brew)        │   │   (native)   │   │   (Python)   │ │
│   └─────────────────┘   └──────────────┘   └──────────────┘ │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

**Benefits:**
- ⚡ Instant code changes (hot reload)
- 🔧 Easy debugging with native tools
- 💻 No Docker rebuild cycles
- 🎯 Direct access to all services

### Production Architecture (Monolithic Container)

In production, ALL backend services run inside a **single Docker container**:

```
┌─────────────────┐
│   Frontend      │
│   (React/Vite)  │
│   Port: 5173    │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────┐
│           MONOLITHIC BACKEND CONTAINER                  │
│                    Port: 5004                           │
│  ┌─────────────────────────────────────────────────┐   │
│  │                                                 │   │
│  │   ┌───────────────┐    ┌──────────────────┐    │   │
│  │   │  PostgreSQL   │    │   Node.js        │    │   │
│  │   │  localhost:   │◀──▶│   Backend        │    │   │
│  │   │  5432         │    │   :5004          │    │   │
│  │   └───────────────┘    └────────┬─────────┘    │   │
│  │                                 │              │   │
│  │          ┌──────────────────────┼──────┐       │   │
│  │          ▼                      ▼      │       │   │
│  │   ┌───────────────┐    ┌──────────────┐│       │   │
│  │   │  Kokoro TTS   │    │  llama.cpp   ││       │   │
│  │   │  localhost:   │    │  localhost:  ││       │   │
│  │   │  5002         │    │  8080        ││       │   │
│  │   └───────────────┘    └──────────────┘│       │   │
│  │                                        │       │   │
│  └────────────────────────────────────────┘       │   │
│                                                   │   │
└───────────────────────────────────────────────────────┘
```

**Key points:**
- ❌ NO Ollama - uses llama.cpp directly (same engine, no abstraction)
- ❌ NO inter-container networking - all services on localhost
- ❌ NO service splitting - single container, single process space
- ✅ Production == Local development runtime

---

## 🚀 Production Deployment (Monolith)

This is the **recommended** way to run the backend for production or production-like local testing.

### Prerequisites

| Requirement     | Version | Notes                           |
| --------------- | ------- | ------------------------------- |
| **Docker**      | 24+     | Docker Desktop or Docker Engine |
| **~8GB RAM**    | -       | For LLM inference               |
| **~5GB Disk**   | -       | For model + container           |

### Step 1: Download the LLM Model

```bash
# Run the download script
./scripts/download-model.sh

# Or manually download Ministral 3B Q4_K_M (~2GB):
mkdir -p models
curl -L -o models/ministral-3b-q4_k_m.gguf \
  "https://huggingface.co/bartowski/Ministral-3b-instruct-GGUF/resolve/main/Ministral-3b-instruct-Q4_K_M.gguf"
```

### Step 2: Build and Run the Monolithic Container

```bash
# Build and start the container
docker compose -f docker-compose.prod.yml up --build

# Or run in background
docker compose -f docker-compose.prod.yml up --build -d

# View logs
docker compose -f docker-compose.prod.yml logs -f
```

### Step 3: Run the Frontend

```bash
cd frontend
npm install  # First time only
npm run dev
```

### What Happens on Startup

1. **PostgreSQL** initializes and creates the database
2. **llama.cpp server** loads the Ministral 3B model (~60s on first run)
3. **Kokoro TTS** loads the French voice model (~30s)
4. **Node.js backend** starts and seeds the database

Total startup time: ~2-3 minutes (first run), ~30s (subsequent runs)

### Ports Exposed

| Port | Service     | Description               |
| ---- | ----------- | ------------------------- |
| 5004 | Backend API | The ONLY exposed port     |

Internal services (not exposed):
- PostgreSQL: localhost:5432
- llama.cpp: localhost:8080
- Kokoro TTS: localhost:5002

### Health Check

```bash
curl http://localhost:5004/api/health
```

Expected response:
```json
{
  "status": "ok",
  "services": {
    "database": "connected",
    "tts": "http://127.0.0.1:5002",
    "llm": "http://127.0.0.1:8080"
  }
}
```

---

## 🛠️ Development Setup (Manual)

If you prefer manual control over each service, follow these steps.

### Prerequisites

| Requirement           | Version | Notes                                 |
| --------------------- | ------- | ------------------------------------- |
| **Node.js**           | v18+    | Recommended: v22+                     |
| **Python**            | 3.11+   | Required for TTS                      |
| **PostgreSQL**        | 15+     | `brew install postgresql@15`          |
| **Ollama**            | Latest  | `brew install ollama`                 |
| **macOS**             | 14.0+   | For MLX TTS (Apple Silicon only)      |

### Option 1: One-Command Start (Recommended)

```bash
./dev.sh        # Start everything
./dev.sh status # Check what's running
./dev.sh stop   # Stop everything
```

### Option 2: Manual Start (5 Terminals)

**Terminal 1 - PostgreSQL:**
```bash
# If using Homebrew PostgreSQL
brew services start postgresql@15

# Create database (first time only)
createdb exam_db
```

**Terminal 2 - LLM (Ollama):**
```bash
# Start Ollama
ollama serve

# Pull a French-capable model (first time only)
ollama pull qwen2.5:3b
```

**Terminal 3 - TTS Server:**
```bash
cd backend/tts
./setup_mlx.sh  # First time only
source venv_mlx/bin/activate
export PYTORCH_ENABLE_MPS_FALLBACK=1
python tts_server_mlx.py
```

**Terminal 4 - Backend:**
```bash
cd backend
npm install   # First time only
node seed.js  # First time only - seeds the database
npm run dev
```

**Terminal 5 - Frontend:**
```bash
cd frontend
npm install  # First time only
npm run dev
```

Open your browser at **http://localhost:5173**

### LLM Auto-Detection

The backend automatically detects available LLM providers in this order:
1. **llama.cpp** on port 8080 (if running)
2. **Ollama** on port 11434 (if running)
3. **Docker Model Runner** (if in Docker environment)

No configuration needed - it just works!

---

## 📖 Database Setup

### Option A: Using Homebrew (Recommended for Mac)

```bash
# Install and start PostgreSQL
brew install postgresql@15
brew services start postgresql@15

# Create database
createdb exam_db
```

### Option B: Using Docker

```bash
cp .env.example .env   # set DB_PASSWORD first
docker compose up -d
```

This starts PostgreSQL with:

- **Username:** `user`
- **Password:** the `DB_PASSWORD` value from `.env`
- **Database:** `exam_db`
- **Port:** `5432`

Update the `.env` file in the backend folder if using custom credentials:

```bash
# backend/.env
DB_USER=your_username
DB_PASSWORD=your_password
DB_HOST=localhost
DB_NAME=exam_db
DB_PORT=5432
```

### Step 2: Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Seed the database with exam questions
node seed.js

# Start the server
npm run dev
```

The backend server will start on **http://localhost:5003**

### Step 3: TTS Server Setup (Apple Silicon Only)

```bash
cd backend/tts

# Run the setup script
chmod +x setup_mlx.sh
./setup_mlx.sh
```

To start the TTS server:

```bash
cd backend/tts
source venv_mlx/bin/activate
export PYTORCH_ENABLE_MPS_FALLBACK=1
python tts_server_mlx.py
```

The TTS server will start on **http://localhost:5002**

> ⚠️ **Note:** The first run will download the Kokoro-82M model (~325MB)

### Step 4: Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

The frontend will be available at **http://localhost:5173**

---

## 🎯 Running Summary

### Development (Fastest - One Command)

```bash
./dev.sh         # Start all services
./dev.sh status  # Check status
./dev.sh stop    # Stop all services
```

### Development (Manual - 5 Terminals)

| Terminal | Directory     | Command                                                    |
| -------- | ------------- | ---------------------------------------------------------- |
| 1        | -             | `brew services start postgresql@15`                        |
| 2        | Project root  | `ollama serve`                                             |
| 3        | `backend/tts` | `source venv_mlx/bin/activate && python tts_server_mlx.py` |
| 4        | `backend`     | `npm run dev`                                              |
| 5        | `frontend`    | `npm run dev`                                              |

### Production (Docker)

```bash
docker compose -f docker-compose.prod.yml up --build
cd frontend && npm run dev
```

### Checking Services

| Service            | Health Check URL                       | Expected Response  |
| ------------------ | -------------------------------------- | ------------------ |
| Frontend           | http://localhost:5173                  | React app          |
| Backend            | http://localhost:5004/api/health       | JSON status        |
| TTS                | http://localhost:5002/health           | `{"status": "ok"}` |
| LLM (llama.cpp)    | http://localhost:8080/health           | `{"status": "ok"}` |

---

## 🔧 Troubleshooting

### Port Already in Use (EADDRINUSE)

```bash
# Find the process using a port
lsof -i :5004

# Kill the process (replace PID with actual process ID)
kill -9 <PID>

# Or kill all node processes
pkill -f node
```

### LLM Server Issues

```bash
# Check if llama.cpp is running
curl http://localhost:8080/health

# View llama.cpp logs (in monolith container)
docker exec epreuves-backend-monolith tail -f /var/log/llama-server.log

# Test inference
curl http://localhost:8080/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model": "ministral-3b", "messages": [{"role": "user", "content": "Bonjour!"}]}'
```

### TTS Server Issues

```bash
# Ensure you're using the virtual environment
cd backend/tts
source venv_mlx/bin/activate

# Check if espeak-ng is installed
brew install espeak-ng

# Reinstall dependencies if needed
pip install --upgrade mlx-audio fastapi uvicorn
```

### Database Connection Failed

```bash
# Check if PostgreSQL is running
docker ps  # For Docker
pg_isready # For local PostgreSQL

# Restart Docker containers
docker compose down
docker compose up -d
```

### Monolith Container Issues

```bash
# View all logs
docker compose -f docker-compose.prod.yml logs -f

# View specific service logs (inside container)
docker exec epreuves-backend-monolith tail -f /var/log/postgresql.log
docker exec epreuves-backend-monolith tail -f /var/log/llama-server.log
docker exec epreuves-backend-monolith tail -f /var/log/tts-server.log

# Enter the container
docker exec -it epreuves-backend-monolith bash

# Restart the container
docker compose -f docker-compose.prod.yml restart
```

---

## 📡 API Reference

### Backend Endpoints (Port 5004)

| Method | Endpoint            | Description                             |
| ------ | ------------------- | --------------------------------------- |
| GET    | `/api/exam/delf-b1` | Get all exam questions                  |
| GET    | `/api/health`       | Health check for all services           |
| POST   | `/api/ai-chat`      | Chat with AI examiner                   |
| POST   | `/api/ai-evaluate`  | Evaluate written production             |
| POST   | `/api/tts`          | Generate speech (proxied to TTS server) |
| GET    | `/audio/:filename`  | Serve audio files                       |

### TTS Server Endpoints (Port 5002)

| Method | Endpoint           | Description            |
| ------ | ------------------ | ---------------------- |
| POST   | `/tts`             | Generate French speech |
| GET    | `/audio/:filename` | Serve generated audio  |
| GET    | `/health`          | Health check           |

---

## 📁 Project Structure

```
epreuves-v4.0/
├── backend/
│   ├── server.js           # Express.js main server
│   ├── seed.js             # Database seeding script
│   ├── package.json        # Node.js dependencies
│   └── tts/
│       ├── tts_server_mlx.py   # FastAPI TTS server
│       ├── setup_mlx.sh        # TTS setup script
│       └── audio_output/       # Generated audio files
├── frontend/
│   ├── src/                # React source files
│   ├── public/             # Static assets
│   ├── index.html          # Entry HTML
│   ├── package.json        # Frontend dependencies
│   ├── vite.config.js      # Vite configuration
│   └── tailwind.config.js  # TailwindCSS config
├── docker/
│   └── monolith/
│       ├── Dockerfile      # Monolithic container build
│       └── entrypoint.sh   # Service startup script
├── scripts/
│   └── download-model.sh   # LLM model downloader
├── models/                 # LLM models (gitignored)
│   └── ministral-3b-q4_k_m.gguf
├── docker-compose.yml      # PostgreSQL only (development)
├── docker-compose.prod.yml # Monolithic backend (production)
├── branding.json           # Brand configuration
└── README.md               # This file
```

---

## 🏢 Organization

Developed by **HERE AND NOW - The Language Institute**

- 🌐 Website: https://hereandnow.co.in
- 📧 Email: contact@hereandnow.co.in
- 📱 Mobile: +91 98410 520 70

---

## 📄 License

The source code is released under the [MIT License](LICENSE).

The DELF/DALF examination material is **not** covered by that license. See [Third-party notices](THIRD_PARTY_NOTICES.md).
