# DELF B1 Exam Portal - Copilot Instructions

## 🏛️ Architecture Overview
- **Frontend**: React 19 + Vite + TailwindCSS. Located in `/frontend`.
- **Backend API**: Node.js/Express + PostgreSQL. Located in `/backend`.
- **TTS Service**: Python/FastAPI (Kokoro MLX). Located in `/backend/tts`. 
- **LLM Engine**: Ministral 3B via Ollama (11434) or llama.cpp (8080).

## 📜 Repository Constitution (Immutable Rules)
Strict rules defined in `backend/server.js` MUST be followed:
1. **AI Model**: ALWAYS use Mistral-family models for French (Ministral 3B). Use `LLM_MODEL` and `detectLLMProvider()` logic.
2. **Reassignment Modes**: ONLY two modes allowed: `reset` (clean start) and `resume` (preserve answers).
3. **TTS Language**: MUST be French only (`ff_siwis` voice). Browser SpeechSynthesis fallback is FORBIDDEN.

## 🛠️ Critical Workflows
- **One-Command Start**: Use `./dev.sh` to manage all services (DB, Ollama, TTS, Backend, Frontend).
- **TTS Setup**: Run `./backend/tts/setup_mlx.sh` for Apple Silicon MLX environment.
- **Database**: Seed using `node backend/seed.js` after initializing PostgreSQL.

## 🎨 Development Conventions
- **API Communication**: Use Axios with `withCredentials: true`. Backend is on port 5003 (dev) or 5004 (prod).
- **Audio Handling**: Use `resolveAudioUrl` helper in `App.jsx` to map relative paths to backend-hosted assets.
- **Exam Phases**: Logic split between `Collectives` (Phase 1: CO, CE, PE) and `Production Orale` (Phase 2).
- **Security-First**: Exam attempts are locked to sessions. Security hooks in `App.jsx` handle tab-switching and copy-paste prevention.
- **AI Prompts**: Sophie Martin (AI examiner) prompt in `server.js` defines her persona. Do not alter the "Rules for Format" (no brackets, no didascalies).
- **French-First**: The UI and AI interactions are primarily in French. Ensure correct encoding and accent handling.

## 📁 Key Files & Directories
- `backend/server.js`: Central logic, Constitution enforcement, and AI proxying.
- `frontend/src/App.jsx`: Main exam engine, security hooks, and phase management.
- `backend/tts/tts_server_mlx.py`: MLX-optimized speech synthesis.
- `docker/monolith/`: Production container configuration.
