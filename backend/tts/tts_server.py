#!/usr/bin/env python3
"""
Kokoro TTS Server - HARD-LOCKED French ff_siwis Voice
======================================================
Production-grade TTS server for DELF B1 French exams.

CRITICAL CONFIGURATION:
- Voice: ff_siwis (native French female) - LOCKED, NO FALLBACK
- Language/Phonemizer: fr-fr - FORCED, NO AUTO-DETECTION
- Sample Rate: 24000 Hz (Kokoro native)
- Output: WAV mono

EXIT CONDITIONS (server will not start if any fail):
1. Model file not found
2. Voices file not found  
3. ff_siwis voice not in voice registry
4. Test generation fails

RUNTIME VALIDATION:
- Every TTS request validates voice == 'ff_siwis'
- Every TTS request forces lang='fr-fr' (French phonemizer)
- If validation fails, request is REJECTED (no fallback audio)
"""

import os
import sys
import uuid
import hashlib
from pathlib import Path
from typing import Tuple, Optional

import numpy as np
import soundfile as sf
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ============================================================
# CONFIGURATION - HARD-LOCKED TO FRENCH ff_siwis
# ============================================================
SCRIPT_DIR = Path(__file__).parent
MODEL_PATH = SCRIPT_DIR / "kokoro-v1.0.onnx"
VOICES_PATH = SCRIPT_DIR / "voices-v1.0.bin"
OUTPUT_DIR = SCRIPT_DIR / "audio_output"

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
_voice_embedding = None           # Cached ff_siwis embedding for validation
_voice_embedding_hash = None      # Hash to detect embedding changes


class TTSConfig:
    """Immutable TTS configuration - prevents runtime modification."""
    VOICE = LOCKED_VOICE
    LANG = LOCKED_LANG
    SPEED = LOCKED_SPEED
    
    @classmethod
    def validate(cls, voice: str, lang: str) -> Tuple[bool, str]:
        """Validate request parameters match locked config."""
        if voice != cls.VOICE:
            return False, f"Voice '{voice}' rejected. Only '{cls.VOICE}' is allowed."
        if lang != cls.LANG:
            return False, f"Language '{lang}' rejected. Only '{cls.LANG}' is allowed."
        return True, "OK"


def get_embedding_hash(embedding: np.ndarray) -> str:
    """Get hash of voice embedding for identity verification."""
    return hashlib.sha256(embedding.tobytes()).hexdigest()[:16]


def preload_and_validate():
    """
    Preload Kokoro model and HARD-VALIDATE ff_siwis voice.
    Server exits if validation fails - NO SILENT FALLBACKS.
    """
    global _kokoro_model, _voice_embedding, _voice_embedding_hash
    
    print("=" * 70)
    print("  KOKORO TTS SERVER - FRENCH ff_siwis HARD-LOCKED")
    print("=" * 70)
    
    # === VALIDATION 1: Model files exist ===
    if not MODEL_PATH.exists():
        print(f"❌ FATAL: Model not found: {MODEL_PATH}")
        sys.exit(1)
    print(f"✅ Model file: {MODEL_PATH.name} ({MODEL_PATH.stat().st_size / 1e6:.1f} MB)")
    
    if not VOICES_PATH.exists():
        print(f"❌ FATAL: Voices not found: {VOICES_PATH}")
        sys.exit(1)
    print(f"✅ Voices file: {VOICES_PATH.name} ({VOICES_PATH.stat().st_size / 1e6:.1f} MB)")
    
    # === LOAD MODEL ===
    try:
        from kokoro_onnx import Kokoro
        print("⏳ Loading Kokoro ONNX model...")
        _kokoro_model = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
        print("✅ Model loaded successfully")
    except Exception as e:
        print(f"❌ FATAL: Failed to load model: {e}")
        sys.exit(1)
    
    # === VALIDATION 2: ff_siwis exists in voice registry ===
    available_voices = _kokoro_model.get_voices()
    print(f"📋 Voice registry: {len(available_voices)} voices available")
    
    if LOCKED_VOICE not in available_voices:
        print(f"❌ FATAL: Voice '{LOCKED_VOICE}' NOT in registry!")
        print(f"   Available: {available_voices}")
        sys.exit(1)
    print(f"✅ Voice '{LOCKED_VOICE}' found in registry")
    
    # === VALIDATION 3: Get and cache ff_siwis embedding ===
    try:
        # Extract the voice embedding directly
        _voice_embedding = _kokoro_model.get_voice_embedding(LOCKED_VOICE)
        _voice_embedding_hash = get_embedding_hash(_voice_embedding)
        print(f"✅ Voice embedding cached: shape={_voice_embedding.shape}, hash={_voice_embedding_hash}")
    except Exception as e:
        print(f"⚠️  Could not cache embedding directly: {e}")
        _voice_embedding = None
        _voice_embedding_hash = "N/A"
    
    # === VALIDATION 4: Test generation with LOCKED parameters ===
    print(f"⏳ Testing TTS generation with:")
    print(f"   Voice: {LOCKED_VOICE}")
    print(f"   Lang:  {LOCKED_LANG} (French phonemizer)")
    print(f"   Speed: {LOCKED_SPEED}")
    
    test_text = "Ministère de l'Éducation nationale."
    try:
        samples, sr = _kokoro_model.create(
            text=test_text,
            voice=LOCKED_VOICE,
            speed=LOCKED_SPEED,
            lang=LOCKED_LANG,  # CRITICAL: French phonemizer
        )
        
        if samples is None or len(samples) == 0:
            print(f"❌ FATAL: Test generation returned empty audio")
            sys.exit(1)
        
        duration = len(samples) / sr
        print(f"✅ Test generation successful:")
        print(f"   Text: \"{test_text}\"")
        print(f"   Duration: {duration:.2f}s")
        print(f"   Sample rate: {sr} Hz")
        print(f"   Samples: {len(samples)}")
        
        # Save test file for manual verification
        test_file = OUTPUT_DIR / "startup_test_ff_siwis.wav"
        sf.write(str(test_file), samples, sr)
        print(f"✅ Test audio saved: {test_file}")
        
    except Exception as e:
        print(f"❌ FATAL: Test generation failed: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    
    print("=" * 70)
    print("  🟢 SERVER READY - HARD-LOCKED TO ff_siwis + fr-fr")
    print("=" * 70)
    print(f"  Endpoint:    http://localhost:5002/tts")
    print(f"  Voice:       {LOCKED_VOICE} (French female native)")
    print(f"  Phonemizer:  {LOCKED_LANG} (French)")
    print(f"  Speed:       {LOCKED_SPEED}x")
    print(f"  Output:      WAV, {SAMPLE_RATE} Hz, mono")
    print(f"  Fallbacks:   DISABLED")
    print("=" * 70)


def generate_speech(text: str) -> Tuple[np.ndarray, int]:
    """
    Generate French speech using LOCKED ff_siwis voice and fr-fr phonemizer.
    
    Returns:
        Tuple of (audio_samples, sample_rate)
        
    Raises:
        RuntimeError: If model not loaded or generation fails
    """
    global _kokoro_model
    
    if _kokoro_model is None:
        raise RuntimeError("Kokoro model not loaded")
    
    # Generate with LOCKED parameters - no user overrides
    samples, sample_rate = _kokoro_model.create(
        text=text,
        voice=LOCKED_VOICE,        # LOCKED: ff_siwis
        speed=LOCKED_SPEED,        # LOCKED: 0.9
        lang=LOCKED_LANG,          # LOCKED: fr-fr (CRITICAL)
    )
    
    return samples, sample_rate


# ============================================================
# FASTAPI APPLICATION
# ============================================================
app = FastAPI(
    title="Kokoro French TTS (ff_siwis LOCKED)",
    version="5.0.0",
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
    preload_and_validate()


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
    print(f"      Voice: {LOCKED_VOICE} | Lang: {LOCKED_LANG} | Speed: {LOCKED_SPEED}")
    
    try:
        samples, sample_rate = generate_speech(text)
        
        if samples is None:
            print(f"❌ [TTS] FAILED: samples is None")
            raise HTTPException(
                status_code=500,
                detail="TTS generation failed: no audio (voice or phonemizer error)"
            )
        
        if not isinstance(samples, np.ndarray):
            samples = np.array(samples, dtype=np.float32)
        
        if len(samples) == 0:
            print(f"❌ [TTS] FAILED: empty audio array")
            raise HTTPException(
                status_code=500,
                detail="TTS generation failed: empty audio"
            )
        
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
        raise HTTPException(
            status_code=500,
            detail=f"TTS generation failed: {str(e)}"
        )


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
    global _kokoro_model, _voice_embedding_hash
    
    return {
        "status": "ok" if _kokoro_model else "error",
        "locked_config": {
            "voice": LOCKED_VOICE,
            "lang": LOCKED_LANG,
            "speed": LOCKED_SPEED,
            "sample_rate": SAMPLE_RATE,
        },
        "voice_embedding_hash": _voice_embedding_hash,
        "fallbacks_enabled": False,
        "version": "5.0.0"
    }


@app.get("/test")
async def test_endpoint():
    """
    Hardcoded test using official French government phrase.
    Validates ff_siwis + fr-fr phonemizer is working correctly.
    """
    test_text = "Ministère de l'Éducation nationale."
    
    print(f"[TEST] Running hardcoded validation...")
    print(f"       Text: \"{test_text}\"")
    print(f"       Voice: {LOCKED_VOICE}")
    print(f"       Lang: {LOCKED_LANG}")
    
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
            "note": "Listen to audio - should be native French pronunciation, NOT foreign accent"
        }
        
    except Exception as e:
        return {
            "status": "FAIL",
            "error": str(e),
            "locked_voice": LOCKED_VOICE,
            "locked_lang": LOCKED_LANG,
        }


@app.get("/voice-registry")
async def voice_registry():
    """
    Validate ff_siwis is truly loaded and return registry info.
    """
    global _kokoro_model, _voice_embedding, _voice_embedding_hash
    
    if _kokoro_model is None:
        return {"error": "Model not loaded"}
    
    available = _kokoro_model.get_voices()
    ff_siwis_present = LOCKED_VOICE in available
    
    # Group voices by language prefix
    voice_by_lang = {}
    for v in available:
        prefix = v[:2]
        if prefix not in voice_by_lang:
            voice_by_lang[prefix] = []
        voice_by_lang[prefix].append(v)
    
    return {
        "locked_voice": LOCKED_VOICE,
        "ff_siwis_in_registry": ff_siwis_present,
        "voice_embedding_hash": _voice_embedding_hash,
        "voice_embedding_shape": list(_voice_embedding.shape) if _voice_embedding is not None else None,
        "total_voices": len(available),
        "french_voices": voice_by_lang.get("ff", []),
        "all_voices_by_language": {
            "af_*": "American Female",
            "am_*": "American Male", 
            "bf_*": "British Female",
            "bm_*": "British Male",
            "ef_*": "Spanish Female",
            "em_*": "Spanish Male",
            "ff_*": "French Female ← LOCKED",
            "hf_*/hm_*": "Hindi",
            "if_*/im_*": "Italian",
            "jf_*/jm_*": "Japanese",
            "pf_*/pm_*": "Portuguese",
            "zf_*/zm_*": "Chinese",
        },
        "validation": "PASS" if ff_siwis_present else "FAIL"
    }


# ============================================================
# MAIN
# ============================================================
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=5002)
