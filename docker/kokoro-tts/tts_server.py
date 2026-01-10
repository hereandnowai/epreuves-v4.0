#!/usr/bin/env python3
"""
Kokoro TTS Server - Containerized French ff_siwis Voice
=======================================================
Production-grade TTS server for DELF B1 French exams.

CRITICAL CONFIGURATION:
- Voice: ff_siwis (native French female) - LOCKED, NO FALLBACK
- Language/Phonemizer: fr-fr - FORCED, NO AUTO-DETECTION
- Sample Rate: 24000 Hz (Kokoro native)
- Output: WAV mono

This is a containerized version that reads paths from environment variables.
"""

import os
import uuid
from pathlib import Path
from typing import Tuple

import numpy as np
import soundfile as sf
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ============================================================
# CONFIGURATION - FROM ENVIRONMENT VARIABLES
# ============================================================
MODEL_PATH = Path(os.environ.get("MODEL_PATH", "/app/models/kokoro-v1.0.onnx"))
VOICES_PATH = Path(os.environ.get("VOICES_PATH", "/app/models/voices-v1.0.bin"))
OUTPUT_DIR = Path(os.environ.get("OUTPUT_DIR", "/app/audio_output"))

# LOCKED voice configuration - NO FALLBACKS
LOCKED_VOICE = "ff_siwis"         # French female native speaker
LOCKED_LANG = "fr-fr"             # French phonemizer - CRITICAL for correct pronunciation
LOCKED_SPEED = 0.9                # Slightly slower for exam clarity
SAMPLE_RATE = 24000               # Kokoro native sample rate

# Create output directory
OUTPUT_DIR.mkdir(exist_ok=True)

# ============================================================
# GLOBAL MODEL STATE
# ============================================================
_kokoro_model = None


def preload_model():
    """
    Preload Kokoro model and validate ff_siwis voice.
    Server crashes if validation fails - NO SILENT FALLBACKS.
    """
    global _kokoro_model
    
    print("=" * 70)
    print("  KOKORO TTS SERVER - CONTAINERIZED FRENCH ff_siwis")
    print("=" * 70)
    
    # Validate model files exist
    if not MODEL_PATH.exists():
        raise RuntimeError(f"Model not found: {MODEL_PATH}")
    print(f"✅ Model file: {MODEL_PATH.name} ({MODEL_PATH.stat().st_size / 1e6:.1f} MB)")
    
    if not VOICES_PATH.exists():
        raise RuntimeError(f"Voices not found: {VOICES_PATH}")
    print(f"✅ Voices file: {VOICES_PATH.name} ({VOICES_PATH.stat().st_size / 1e6:.1f} MB)")
    
    # Load model
    from kokoro_onnx import Kokoro
    print("⏳ Loading Kokoro ONNX model...")
    _kokoro_model = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
    print("✅ Model loaded successfully")
    
    # Validate ff_siwis exists
    available_voices = _kokoro_model.get_voices()
    print(f"📋 Voice registry: {len(available_voices)} voices available")
    
    if LOCKED_VOICE not in available_voices:
        raise RuntimeError(f"Voice '{LOCKED_VOICE}' NOT in registry! Available: {available_voices}")
    print(f"✅ Voice '{LOCKED_VOICE}' found in registry")
    
    # Test generation
    print(f"⏳ Testing TTS generation...")
    test_text = "Ministère de l'Éducation nationale."
    samples, sr = _kokoro_model.create(
        text=test_text,
        voice=LOCKED_VOICE,
        speed=LOCKED_SPEED,
        lang=LOCKED_LANG,
    )
    
    if samples is None or len(samples) == 0:
        raise RuntimeError("Test generation returned empty audio")
    
    duration = len(samples) / sr
    print(f"✅ Test generation successful: {duration:.2f}s")
    
    # Save test file
    test_file = OUTPUT_DIR / "startup_test.wav"
    sf.write(str(test_file), samples, sr)
    print(f"✅ Test audio saved: {test_file}")
    
    print("=" * 70)
    print("  🟢 SERVER READY - LOCKED TO ff_siwis + fr-fr")
    print("=" * 70)


def generate_speech(text: str) -> Tuple[np.ndarray, int]:
    """
    Generate French speech using LOCKED ff_siwis voice and fr-fr phonemizer.
    """
    global _kokoro_model
    
    if _kokoro_model is None:
        raise RuntimeError("Kokoro model not loaded")
    
    samples, sample_rate = _kokoro_model.create(
        text=text,
        voice=LOCKED_VOICE,
        speed=LOCKED_SPEED,
        lang=LOCKED_LANG,
    )
    
    return samples, sample_rate


# ============================================================
# FASTAPI APPLICATION
# ============================================================
app = FastAPI(
    title="Kokoro French TTS (Containerized)",
    version="6.0.0",
    description="Production TTS - French ff_siwis only, no fallbacks"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TTSRequest(BaseModel):
    text: str
    voice: str = LOCKED_VOICE  # Ignored - always uses ff_siwis
    speed: float = LOCKED_SPEED  # Ignored - always uses 0.9


class TTSResponse(BaseModel):
    audio_url: str


@app.on_event("startup")
async def startup_event():
    """Preload and validate on startup."""
    preload_model()


@app.post("/tts", response_model=TTSResponse)
async def tts_endpoint(request: TTSRequest):
    """
    Generate French speech.
    
    LOCKED PARAMETERS (user values ignored):
    - voice: ff_siwis
    - lang: fr-fr
    - speed: 0.9
    """
    text = request.text.strip()
    
    if not text:
        raise HTTPException(status_code=400, detail="Text cannot be empty")
    
    # Log if user tried to use different voice (it will be ignored)
    if request.voice != LOCKED_VOICE:
        print(f"⚠️  [TTS] Voice '{request.voice}' requested but LOCKED to '{LOCKED_VOICE}'")
    
    print(f"[TTS] Generating: \"{text[:60]}{'...' if len(text) > 60 else ''}\"")
    
    try:
        samples, sample_rate = generate_speech(text)
        
        if samples is None or len(samples) == 0:
            raise HTTPException(status_code=500, detail="TTS generation failed: empty audio")
        
        if not isinstance(samples, np.ndarray):
            samples = np.array(samples, dtype=np.float32)
        
        # Save audio
        filename = f"{uuid.uuid4().hex}.wav"
        filepath = OUTPUT_DIR / filename
        sf.write(str(filepath), samples, sample_rate)
        
        duration = len(samples) / sample_rate
        print(f"✅ [TTS] Generated: {filename} ({duration:.2f}s)")
        
        return TTSResponse(audio_url=f"/audio/{filename}")
        
    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ [TTS] Exception: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"TTS generation failed: {str(e)}")


@app.get("/audio/{filename}")
async def get_audio(filename: str):
    """Serve generated audio files."""
    safe_filename = Path(filename).name
    filepath = OUTPUT_DIR / safe_filename
    
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="Audio file not found")
    
    return FileResponse(str(filepath), media_type="audio/wav")


@app.get("/health")
async def health_check():
    """Health check with locked configuration."""
    global _kokoro_model
    
    return {
        "status": "ok" if _kokoro_model else "error",
        "locked_config": {
            "voice": LOCKED_VOICE,
            "lang": LOCKED_LANG,
            "speed": LOCKED_SPEED,
            "sample_rate": SAMPLE_RATE,
        },
        "fallbacks_enabled": False,
        "version": "6.0.0-container"
    }


@app.get("/test")
async def test_endpoint():
    """
    Hardcoded test using official French government phrase.
    Validates ff_siwis + fr-fr phonemizer is working correctly.
    """
    test_text = "Ministère de l'Éducation nationale."
    
    print(f"[TEST] Running hardcoded validation...")
    
    try:
        samples, sample_rate = generate_speech(test_text)
        
        if samples is None or len(samples) == 0:
            return {
                "status": "FAIL",
                "error": "No audio generated",
                "locked_voice": LOCKED_VOICE,
                "locked_lang": LOCKED_LANG,
            }
        
        filename = "test_ministere.wav"
        filepath = OUTPUT_DIR / filename
        sf.write(str(filepath), samples, sample_rate)
        
        duration = len(samples) / sample_rate
        
        return {
            "status": "PASS",
            "text": test_text,
            "locked_voice": LOCKED_VOICE,
            "locked_lang": LOCKED_LANG,
            "duration_sec": round(duration, 2),
            "sample_rate": sample_rate,
            "audio_url": f"/audio/{filename}",
        }
        
    except Exception as e:
        return {
            "status": "FAIL",
            "error": str(e),
            "locked_voice": LOCKED_VOICE,
            "locked_lang": LOCKED_LANG,
        }


# ============================================================
# MAIN
# ============================================================
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=5002)
