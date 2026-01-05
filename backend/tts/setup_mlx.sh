#!/bin/bash
# Setup script for MLX-optimized Kokoro TTS on Apple Silicon
# Requires: macOS 14.0+, Python 3.11+, Apple Silicon (M1/M2/M3/M4)

set -e

echo "🚀 Setting up MLX-Audio for Kokoro TTS..."

# Check for Apple Silicon
if [[ $(uname -m) != "arm64" ]]; then
    echo "❌ Error: This script requires Apple Silicon (M1/M2/M3/M4)"
    exit 1
fi

# Navigate to TTS directory
cd "$(dirname "$0")"

# Create virtual environment with Python 3.11+ (required for MLX)
echo "📦 Creating virtual environment..."
python3.11 -m venv venv_mlx 2>/dev/null || python3.12 -m venv venv_mlx 2>/dev/null || python3.13 -m venv venv_mlx

# Activate environment
source venv_mlx/bin/activate

# Upgrade pip
echo "📦 Upgrading pip..."
pip install --upgrade pip

# Install MLX-Audio
echo "📦 Installing mlx-audio..."
pip install mlx-audio

# Install FastAPI and uvicorn for server
echo "📦 Installing FastAPI dependencies..."
pip install fastapi uvicorn soundfile

# Set environment variable for MPS fallback
export PYTORCH_ENABLE_MPS_FALLBACK=1

echo ""
echo "✅ Setup complete!"
echo ""
echo "📝 To run the MLX TTS server:"
echo "   cd $(pwd)"
echo "   source venv_mlx/bin/activate"
echo "   export PYTORCH_ENABLE_MPS_FALLBACK=1"
echo "   python tts_server_mlx.py"
echo ""
echo "🔥 The first run will download the Kokoro-82M model (~325MB)"
