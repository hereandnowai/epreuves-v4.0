# 🇫🇷 DELF B1 Exam Portal

A full-stack French language examination platform for DELF B1 certification practice. Built with React (Vite) frontend, Node.js/Express backend, PostgreSQL database, and MLX-optimized Text-to-Speech powered by Kokoro for natural French speech synthesis on Apple Silicon.

---

## 📑 Table of Contents

- [Features](#-features)
- [Architecture](#-architecture)
- [Prerequisites](#-prerequisites)
- [Quick Start](#-quick-start)
- [Detailed Setup Guide](#-detailed-setup-guide)
- [Running the Application](#-running-the-application)
- [Troubleshooting](#-troubleshooting)
- [API Reference](#-api-reference)
- [Project Structure](#-project-structure)

---

## ✨ Features

- **Complete DELF B1 Exam Simulation** - All 4 parts of the official exam

  - 🎧 **Compréhension de l'oral** (Listening Comprehension)
  - 📖 **Compréhension des écrits** (Reading Comprehension)
  - ✍️ **Production écrite** (Written Production) with AI evaluation
  - 🎙️ **Production orale** (Oral Production) with AI examiner interview

- **AI-Powered Features**

  - Real-time written production evaluation using Ollama LLM
  - Interactive oral exam with AI examiner (Sophie Martin)
  - Natural French TTS voice synthesis

- **Modern Tech Stack**
  - React 19 + Vite for blazing-fast frontend
  - TailwindCSS for styling
  - MLX-optimized Kokoro TTS for Apple Silicon
  - PostgreSQL for exam data storage

---

## 🏗️ Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │────▶│   Backend       │────▶│   PostgreSQL    │
│   (React/Vite)  │     │   (Express.js)  │     │   Database      │
│   Port: 5173    │     │   Port: 5003    │     │   Port: 5432    │
└─────────────────┘     └────────┬────────┘     └─────────────────┘
                                 │
                    ┌────────────┼────────────┐
                    ▼                         ▼
          ┌─────────────────┐       ┌─────────────────┐
          │   TTS Server    │       │   Ollama LLM    │
          │   (FastAPI)     │       │ (ministral-3:3b)│
          │   Port: 5002    │       │   Port: 11434   │
          └─────────────────┘       └─────────────────┘
```

---

## 📋 Prerequisites

Before you begin, ensure you have the following installed:

| Requirement    | Version | Notes                                 |
| -------------- | ------- | ------------------------------------- |
| **Node.js**    | v18+    | Recommended: v22+                     |
| **npm**        | v9+     | Comes with Node.js                    |
| **Python**     | 3.11+   | Required for MLX TTS                  |
| **PostgreSQL** | 15+     | Or use Docker                         |
| **Ollama**     | Latest  | For AI chat and evaluation            |
| **macOS**      | 14.0+   | Required for MLX (Apple Silicon only) |

### Installing Ollama

```bash
# Install Ollama (macOS)
brew install ollama

# Pull the required Mistral model for French language (CONSTITUTIONAL REQUIREMENT)
# NOTE: This model is MANDATORY - the app will NOT fall back to any other model
ollama pull ministral:3b
```

---

## 🚀 Quick Start

For experienced developers who want to get up and running quickly:

```bash
# 1. Clone and navigate to project
cd /path/to/epreuves-v4.0

# 2. Start PostgreSQL (using Docker)
docker compose up -d

# 3. Start Ollama (in a separate terminal)
ollama serve

# 4. Setup and start TTS server (in a separate terminal)
cd backend/tts
./setup_mlx.sh  # First time only
source venv_mlx/bin/activate
export PYTORCH_ENABLE_MPS_FALLBACK=1
python tts_server_mlx.py

# 5. Start Backend (in a separate terminal)
cd backend
npm install  # First time only
node seed.js # First time only - seeds the database
npm run dev

# 6. Start Frontend (in a separate terminal)
cd frontend
npm install  # First time only
npm run dev
```

Open your browser at **http://localhost:5173**

---

## 📖 Detailed Setup Guide

### Step 1: Database Setup

**Option A: Using Docker (Recommended)**

```bash
cd /path/to/epreuves-v4.0
docker compose up -d
```

This starts PostgreSQL with:

- **Username:** `user`
- **Password:** `***REMOVED***`
- **Database:** `exam_db`
- **Port:** `5432`

**Option B: Using Local PostgreSQL**

```bash
# Create database
createdb exam_db

# Or via psql
psql -U postgres -c "CREATE DATABASE exam_db;"
```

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

### Step 5: Start Ollama

In a separate terminal:

```bash
# Start the Ollama server
ollama serve

# In another terminal, ensure the Mistral model is available (CONSTITUTIONAL REQUIREMENT)
ollama pull ministral:3b
```

---

## 🎯 Running the Application

### Recommended: Use Multiple Terminal Windows

| Terminal | Directory     | Command                                                    |
| -------- | ------------- | ---------------------------------------------------------- |
| 1        | Project root  | `docker compose up`                                        |
| 2        | -             | `ollama serve`                                             |
| 3        | `backend/tts` | `source venv_mlx/bin/activate && python tts_server_mlx.py` |
| 4        | `backend`     | `npm run dev`                                              |
| 5        | `frontend`    | `npm run dev`                                              |

### Checking Services

| Service  | Health Check URL                       | Expected Response  |
| -------- | -------------------------------------- | ------------------ |
| Frontend | http://localhost:5173                  | React app          |
| Backend  | http://localhost:5003/api/exam/delf-b1 | JSON exam data     |
| TTS      | http://localhost:5002/health           | `{"status": "ok"}` |
| Ollama   | http://localhost:11434/api/tags        | List of models     |

---

## 🔧 Troubleshooting

### Port Already in Use (EADDRINUSE)

This error occurs when another process is using port 5003:

```bash
# Find the process using port 5003
lsof -i :5003

# Kill the process (replace PID with actual process ID)
kill -9 <PID>

# Or kill all node processes
pkill -f node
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

### Ollama Model Not Found

```bash
# List available models
ollama list

# Pull the required Mistral model (CONSTITUTIONAL REQUIREMENT - French language)
# This is the ONLY model that should be used for French tasks
ollama pull ministral:3b

# Check Ollama is running
curl http://localhost:11434/api/tags
```

---

## 📡 API Reference

### Backend Endpoints (Port 5003)

| Method | Endpoint            | Description                             |
| ------ | ------------------- | --------------------------------------- |
| GET    | `/api/exam/delf-b1` | Get all exam questions                  |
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
├── docker-compose.yml      # PostgreSQL container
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

This project is proprietary software. All rights reserved.
