FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for audio processing
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    wget \
    ffmpeg \
    libsndfile1 \
    espeak-ng \
    && rm -rf /var/lib/apt/lists/*

# Create directories
RUN mkdir -p /app/models /app/audio_output

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy TTS server code
COPY tts_server.py .

# Download Kokoro models at build time
RUN python -c "\
from huggingface_hub import hf_hub_download; \
hf_hub_download('hexgrad/Kokoro-82M', 'kokoro-v1.0.onnx', local_dir='/app/models'); \
hf_hub_download('hexgrad/Kokoro-82M', 'voices-v1.0.bin', local_dir='/app/models'); \
print('Models downloaded successfully')"

# Environment variables
ENV MODEL_PATH=/app/models/kokoro-v1.0.onnx
ENV VOICES_PATH=/app/models/voices-v1.0.bin
ENV OUTPUT_DIR=/app/audio_output

EXPOSE 5002

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --retries=5 \
    CMD curl -f http://localhost:5002/health || exit 1

CMD ["uvicorn", "tts_server:app", "--host", "0.0.0.0", "--port", "5002"]
