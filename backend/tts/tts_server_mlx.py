#!/usr/bin/env python3
"""
High-Performance French TTS Server using Kokoro-MLX
Optimized for Apple Silicon M4 Pro Max with MLX framework.
Provides natural-sounding French voice synthesis for DELF B1 examiner.

HARDENED VERSION with:
- Startup model validation
- Full error logging
- Input validation
- Health checks with voice listing

================================================================================
                            TTS CONSTITUTION (IMMUTABLE)
================================================================================
This TTS server MUST ALWAYS use French language settings. Defaulting to any
other language (especially English) is NOT ALLOWED under any circumstances.

NON-NEGOTIABLE REQUIREMENTS:
1. Language code MUST be 'f' (French) - NEVER 'a' (American) or 'b' (British)
2. Voice MUST be 'ff_siwis' (French female) - NEVER any 'af_*' or 'am_*' voice
3. All phoneme generation MUST use French G2P (grapheme-to-phoneme)
4. NO FALLBACK to English phonetics is permitted
5. If French TTS fails, the system should return an error, NOT fall back to English

Violating these rules will cause exam audio to have incorrect pronunciation,
which directly impacts candidate assessment quality.
================================================================================
"""

import os
import sys
import uuid
import subprocess
import traceback
from pathlib import Path
from datetime import datetime
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List

# Set MPS fallback before importing MLX
os.environ["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"

# ==============================================================
# TTS CONSTITUTION - FRENCH ONLY (IMMUTABLE)
# ==============================================================
# These settings are IMMUTABLE and MUST NOT be changed.
# Changing these values violates the TTS constitution.
# ==============================================================
FRENCH_ONLY_CONSTITUTION = True  # NEVER set to False
ALLOWED_LANGUAGE_CODES = ["f"]   # ONLY French - 'a' and 'b' are FORBIDDEN
FORBIDDEN_LANGUAGE_CODES = ["a", "b"]  # American and British English
FORBIDDEN_VOICE_PREFIXES = ["af_", "am_", "bf_", "bm_"]  # English voices

# ==============================================================
# CONFIGURATION (French-only enforced)
# ==============================================================
MODEL_PATH = "prince-canuma/Kokoro-82M"
ALLOWED_VOICES = ["ff_siwis"]  # ONLY French female voice allowed
DEFAULT_VOICE = "ff_siwis"  # ff = French Female
DEFAULT_SPEED = 0.9
LANG_CODE = "f"  # French - IMMUTABLE (Constitution requirement)
SAMPLE_RATE = 24000
MAX_TEXT_LENGTH = 5000  # Max characters per request

# Output directory
OUTPUT_DIR = Path(__file__).parent / "audio_output"
OUTPUT_DIR.mkdir(exist_ok=True)

# ==============================================================
# LOGGING UTILITIES
# ==============================================================
def log_info(message: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] [TTS INFO] {message}")

def log_error(message: str, exc: Optional[Exception] = None):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] [TTS ERROR] {message}")
    if exc:
        print(f"[{timestamp}] [TTS ERROR] Exception: {type(exc).__name__}: {exc}")
        traceback.print_exc()

def log_warning(message: str):
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] [TTS WARN] {message}")

def log_constitution_violation(violation: str):
    """Log a TTS constitution violation - these are CRITICAL errors."""
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] [TTS CONSTITUTION VIOLATION] ⚠️  {violation}")
    print(f"[{timestamp}] [TTS CONSTITUTION VIOLATION] This TTS MUST use French. English is FORBIDDEN.")

# ==============================================================
# FRENCH LANGUAGE ENFORCEMENT (Constitution)
# ==============================================================
def validate_french_only(voice: str, lang_code: str) -> tuple[bool, str]:
    """
    Validates that TTS settings comply with French-only constitution.
    Returns (is_valid, error_message)
    
    CONSTITUTION: This function enforces that French is ALWAYS used.
    """
    # Check constitution is enabled (should NEVER be disabled)
    if not FRENCH_ONLY_CONSTITUTION:
        log_constitution_violation("FRENCH_ONLY_CONSTITUTION was disabled!")
        return False, "TTS constitution has been violated - French-only mode disabled"
    
    # Check language code
    if lang_code in FORBIDDEN_LANGUAGE_CODES:
        log_constitution_violation(f"Attempted to use forbidden language code: {lang_code}")
        return False, f"Language code '{lang_code}' is FORBIDDEN. Only French ('f') is allowed."
    
    if lang_code not in ALLOWED_LANGUAGE_CODES:
        log_constitution_violation(f"Attempted to use non-French language code: {lang_code}")
        return False, f"Language code '{lang_code}' is not French. Only 'f' is allowed."
    
    # Check voice prefix for English voices
    for forbidden_prefix in FORBIDDEN_VOICE_PREFIXES:
        if voice.startswith(forbidden_prefix):
            log_constitution_violation(f"Attempted to use English voice: {voice}")
            return False, f"Voice '{voice}' is an English voice. Only French voices (ff_*) are allowed."
    
    # Check voice is in allowed list
    if voice not in ALLOWED_VOICES:
        log_constitution_violation(f"Attempted to use non-approved voice: {voice}")
        return False, f"Voice '{voice}' is not approved. Only {ALLOWED_VOICES} are allowed."
    
    log_info(f"✅ French-only validation PASSED: voice={voice}, lang={lang_code}")
    return True, ""

def enforce_french_settings():
    """
    Runtime check to ensure French settings haven't been modified.
    Call this periodically or before each TTS generation.
    """
    violations = []
    
    if LANG_CODE != "f":
        violations.append(f"LANG_CODE changed from 'f' to '{LANG_CODE}'")
    
    if DEFAULT_VOICE != "ff_siwis":
        violations.append(f"DEFAULT_VOICE changed from 'ff_siwis' to '{DEFAULT_VOICE}'")
    
    if "ff_siwis" not in ALLOWED_VOICES:
        violations.append("ff_siwis removed from ALLOWED_VOICES")
    
    for voice in ALLOWED_VOICES:
        if voice.startswith("af_") or voice.startswith("am_"):
            violations.append(f"English voice '{voice}' added to ALLOWED_VOICES")
    
    if violations:
        for v in violations:
            log_constitution_violation(v)
        return False
    
    return True

# ==============================================================
# STARTUP VALIDATION
# ==============================================================
MODEL_LOADED = False
MODEL_ERROR = None

def validate_model_on_startup():
    """Validate that Kokoro model can be loaded at startup."""
    global MODEL_LOADED, MODEL_ERROR
    
    log_info("=" * 60)
    log_info("STARTUP: Validating Kokoro TTS Model")
    log_info("=" * 60)
    
    try:
        # Check if mlx_audio is installed
        log_info(f"Python executable: {sys.executable}")
        log_info(f"Checking mlx_audio installation...")
        
        result = subprocess.run(
            [sys.executable, "-c", "import mlx_audio; print('OK')"],
            capture_output=True,
            text=True,
            timeout=30
        )
        
        if result.returncode != 0:
            MODEL_ERROR = f"mlx_audio not installed: {result.stderr}"
            log_error(MODEL_ERROR)
            return False
        
        log_info("✅ mlx_audio module found")
        
        # Test audio generation with a tiny phrase to verify model loads
        log_info(f"Testing model {MODEL_PATH} with voice {DEFAULT_VOICE}...")
        
        test_file = OUTPUT_DIR / "startup_test"
        cmd = [
            sys.executable, "-m", "mlx_audio.tts.generate",
            "--text", "Test",
            "--model", MODEL_PATH,
            "--voice", DEFAULT_VOICE,
            "--speed", str(DEFAULT_SPEED),
            "--lang_code", LANG_CODE,
            "--file_prefix", str(test_file),
            "--audio_format", "wav",
        ]
        
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=120
        )
        
        if result.returncode != 0:
            MODEL_ERROR = f"Model test failed: {result.stderr}"
            log_error(MODEL_ERROR)
            log_error(f"Command output: {result.stdout}")
            return False
        
        # Verify audio was actually created
        test_wav = Path(f"{test_file}.wav")
        if not test_wav.exists():
            # Try alternate patterns
            for f in OUTPUT_DIR.glob("startup_test*.wav"):
                test_wav = f
                break
        
        if test_wav.exists():
            size = test_wav.stat().st_size
            log_info(f"✅ Test audio generated: {test_wav.name} ({size} bytes)")
            test_wav.unlink()  # Clean up test file
            MODEL_LOADED = True
            log_info("✅ MODEL VALIDATION PASSED - Kokoro ff_siwis ready")
            return True
        else:
            MODEL_ERROR = "Model test produced no audio file"
            log_error(MODEL_ERROR)
            return False
            
    except subprocess.TimeoutExpired:
        MODEL_ERROR = "Model load timeout (>120s) - model may need to download"
        log_error(MODEL_ERROR)
        return False
    except Exception as e:
        MODEL_ERROR = f"Startup validation failed: {e}"
        log_error(MODEL_ERROR, e)
        return False

# ==============================================================
# FASTAPI APPLICATION
# ==============================================================
app = FastAPI(
    title="Kokoro MLX French TTS Server (Constitution Enforced)",
    version="4.0.0",
    description="""
Production-grade French TTS server with CONSTITUTION enforcement.

CONSTITUTION: This TTS server MUST ALWAYS use French language settings.
Defaulting to any other language (especially English) is NOT ALLOWED.

- Language: French ONLY (lang_code='f')
- Voice: ff_siwis ONLY (French female)
- No English fallback permitted
"""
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
    voice: str = DEFAULT_VOICE
    speed: float = DEFAULT_SPEED

class TTSResponse(BaseModel):
    audio_url: str

class TTSErrorResponse(BaseModel):
    error: str
    details: str

class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model: str
    voices: List[str]
    error: Optional[str] = None

# ==============================================================
# ENDPOINTS
# ==============================================================

@app.get("/tts/health", response_model=HealthResponse)
async def tts_health():
    """
    Health check endpoint for TTS service.
    Returns model status and available voices.
    """
    return HealthResponse(
        status="ok" if MODEL_LOADED else "error",
        model_loaded=MODEL_LOADED,
        model=MODEL_PATH,
        voices=ALLOWED_VOICES,
        error=MODEL_ERROR
    )

@app.get("/health")
async def basic_health():
    """Basic health check - returns status even if model failed."""
    # Verify French constitution is still enforced
    constitution_ok = enforce_french_settings()
    
    return {
        "status": "ok" if MODEL_LOADED and constitution_ok else "degraded",
        "model": "Kokoro-MLX French TTS",
        "version": "4.0.0",
        "backend": "MLX (Apple Silicon optimized)",
        "language": "French (CONSTITUTION ENFORCED)",
        "language_code": LANG_CODE,
        "voice": DEFAULT_VOICE,
        "model_loaded": MODEL_LOADED,
        "constitution_enforced": FRENCH_ONLY_CONSTITUTION,
        "allowed_languages": ALLOWED_LANGUAGE_CODES,
        "forbidden_languages": FORBIDDEN_LANGUAGE_CODES,
        "error": MODEL_ERROR
    }

@app.post("/tts")
async def generate_tts(request: TTSRequest):
    """
    Generate high-quality French speech using Kokoro-MLX.
    
    CONSTITUTION ENFORCED:
    - Language MUST be French ('f')
    - Voice MUST be 'ff_siwis'
    - NO FALLBACK to English is permitted
    
    Validates:
    - French-only constitution compliance
    - Model is loaded
    - Text is non-empty
    - Voice is ff_siwis only
    - Text length is reasonable
    
    Returns structured JSON errors on failure.
    """
    
    # Log incoming request
    log_info(f"POST /tts - text_length={len(request.text)}, voice={request.voice}, speed={request.speed}")
    
    # ========== CONSTITUTION ENFORCEMENT ==========
    
    # 0. Verify French constitution is still enforced
    if not enforce_french_settings():
        log_constitution_violation("Runtime constitution check failed!")
        return JSONResponse(
            status_code=500,
            content={
                "error": "TTS_CONSTITUTION_VIOLATED",
                "details": "French-only constitution has been violated. TTS server must be restarted."
            }
        )
    
    # 0b. Validate request complies with French-only constitution
    is_valid, error_msg = validate_french_only(request.voice, LANG_CODE)
    if not is_valid:
        return JSONResponse(
            status_code=400,
            content={
                "error": "TTS_FRENCH_ONLY_VIOLATION",
                "details": error_msg
            }
        )
    
    # ========== VALIDATION ==========
    
    # 1. Check model is loaded
    if not MODEL_LOADED:
        log_error("Request rejected - model not loaded")
        return JSONResponse(
            status_code=503,
            content={
                "error": "TTS_MODEL_NOT_LOADED",
                "details": MODEL_ERROR or "Model failed to load at startup"
            }
        )
    
    # 2. Validate text is non-empty
    text = request.text.strip()
    if not text:
        log_warning("Request rejected - empty text")
        return JSONResponse(
            status_code=400,
            content={
                "error": "TTS_EMPTY_TEXT",
                "details": "Text cannot be empty"
            }
        )
    
    # 3. Validate text length
    if len(text) > MAX_TEXT_LENGTH:
        log_warning(f"Request rejected - text too long: {len(text)} chars")
        return JSONResponse(
            status_code=400,
            content={
                "error": "TTS_TEXT_TOO_LONG",
                "details": f"Text exceeds maximum length of {MAX_TEXT_LENGTH} characters"
            }
        )
    
    # 4. Validate voice - ONLY ff_siwis allowed
    if request.voice not in ALLOWED_VOICES:
        log_warning(f"Request rejected - invalid voice: {request.voice}")
        return JSONResponse(
            status_code=400,
            content={
                "error": "TTS_INVALID_VOICE",
                "details": f"Voice must be one of: {ALLOWED_VOICES}"
            }
        )
    
    # ========== GENERATION ==========
    
    try:
        filename = f"{uuid.uuid4().hex}"
        filepath = OUTPUT_DIR / filename
        
        cmd = [
            sys.executable, "-m", "mlx_audio.tts.generate",
            "--text", text,
            "--model", MODEL_PATH,
            "--voice", request.voice,
            "--speed", str(request.speed),
            "--lang_code", LANG_CODE,
            "--file_prefix", str(filepath),
            "--audio_format", "wav",
        ]
        
        log_info(f"Generating audio: '{text[:50]}...' (voice={request.voice})")
        
        # Run subprocess with timeout
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=120
        )
        
        # Check subprocess result
        if result.returncode != 0:
            log_error(f"Subprocess failed with code {result.returncode}")
            log_error(f"STDERR: {result.stderr}")
            log_error(f"STDOUT: {result.stdout}")
            return JSONResponse(
                status_code=500,
                content={
                    "error": "TTS_INFERENCE_FAILED",
                    "details": result.stderr[:500] if result.stderr else "Unknown subprocess error"
                }
            )
        
        # Log subprocess output for debugging
        if result.stdout:
            log_info(f"Subprocess stdout: {result.stdout[:200]}")
        
        # Find generated file
        # mlx_audio appends voice name: {prefix}_{voice}.wav
        wav_path = Path(f"{filepath}_{request.voice}.wav")
        
        if not wav_path.exists():
            # Fallback: try without voice suffix
            wav_path = Path(f"{filepath}.wav")
        
        if not wav_path.exists():
            # Last fallback: search for any matching file
            log_info(f"Searching for files matching: {filename}*.wav")
            for f in OUTPUT_DIR.glob(f"{filename}*.wav"):
                wav_path = f
                log_info(f"Found matching file: {f.name}")
                break
        
        # Validate audio was created
        if not wav_path.exists():
            log_error("Audio file was not created after successful subprocess")
            return JSONResponse(
                status_code=500,
                content={
                    "error": "TTS_NO_AUDIO_OUTPUT",
                    "details": "Subprocess completed but no audio file was generated"
                }
            )
        
        # Validate audio has content
        audio_size = wav_path.stat().st_size
        if audio_size == 0:
            log_error("Generated audio file is empty")
            wav_path.unlink()  # Clean up empty file
            return JSONResponse(
                status_code=500,
                content={
                    "error": "TTS_EMPTY_AUDIO",
                    "details": "Generated audio file is empty (0 bytes)"
                }
            )
        
        log_info(f"✅ Generated: {wav_path.name} ({audio_size} bytes)")
        
        return TTSResponse(audio_url=f"/audio/{wav_path.name}")
        
    except subprocess.TimeoutExpired:
        log_error("TTS generation timed out after 120s")
        return JSONResponse(
            status_code=500,
            content={
                "error": "TTS_TIMEOUT",
                "details": "Audio generation timed out after 120 seconds"
            }
        )
    except Exception as e:
        log_error(f"Unexpected error during TTS generation", e)
        return JSONResponse(
            status_code=500,
            content={
                "error": "TTS_UNEXPECTED_ERROR",
                "details": str(e)[:500]
            }
        )

@app.get("/audio/{filename}")
async def get_audio(filename: str):
    """Serve generated audio files."""
    filepath = OUTPUT_DIR / filename
    if not filepath.exists():
        log_warning(f"Audio file not found: {filename}")
        raise HTTPException(status_code=404, detail="Audio file not found")
    return FileResponse(str(filepath), media_type="audio/wav")

# ==============================================================
# STARTUP
# ==============================================================

@app.on_event("startup")
async def startup_event():
    """Validate model and French constitution on server startup."""
    log_info("FastAPI startup event triggered")
    
    # CONSTITUTION: Verify French-only settings before anything else
    log_info("=" * 60)
    log_info("🇫🇷 TTS CONSTITUTION VERIFICATION")
    log_info("=" * 60)
    
    if not enforce_french_settings():
        log_constitution_violation("Startup constitution check FAILED!")
        log_error("=" * 60)
        log_error("⚠️  CRITICAL: TTS CONSTITUTION VIOLATED AT STARTUP")
        log_error("This TTS MUST use French. Check configuration.")
        log_error("=" * 60)
        return
    
    log_info("✅ TTS Constitution verified: French-only mode ACTIVE")
    log_info(f"   Language code: {LANG_CODE} (French)")
    log_info(f"   Default voice: {DEFAULT_VOICE} (French female)")
    log_info(f"   Allowed voices: {ALLOWED_VOICES}")
    log_info(f"   Forbidden language codes: {FORBIDDEN_LANGUAGE_CODES}")
    log_info("=" * 60)
    
    validate_model_on_startup()
    
    if not MODEL_LOADED:
        log_error("=" * 60)
        log_error("⚠️  CRITICAL: TTS MODEL FAILED TO LOAD")
        log_error(f"Error: {MODEL_ERROR}")
        log_error("Server will start but TTS requests will return 503")
        log_error("=" * 60)
    else:
        log_info("=" * 60)
        log_info("🎙️  TTS Server ready to serve requests")
        log_info("🇫🇷 CONSTITUTION: French-only mode ENFORCED")
        log_info("=" * 60)

if __name__ == "__main__":
    import uvicorn
    
    print("=" * 60)
    print("🚀 Starting Kokoro MLX French TTS Server (Constitution Enforced)")
    print("=" * 60)
    print()
    print("┌────────────────────────────────────────────────────────┐")
    print("│              TTS CONSTITUTION (IMMUTABLE)              │")
    print("├────────────────────────────────────────────────────────┤")
    print("│ This TTS MUST ALWAYS use French language settings.    │")
    print("│ Defaulting to English is NOT ALLOWED.                 │")
    print("│                                                        │")
    print("│ • Language: French ('f') ONLY                         │")
    print("│ • Voice: ff_siwis (French female) ONLY                │")
    print("│ • No English fallback permitted                       │")
    print("└────────────────────────────────────────────────────────┘")
    print()
    print(f"📍 Endpoint: http://localhost:5002")
    print(f"🇫🇷 Language: French (CONSTITUTION ENFORCED)")
    print(f"🎙️  Voice: {DEFAULT_VOICE}")
    print(f"⚡ Speed: {DEFAULT_SPEED}x")
    print(f"🍎 Backend: MLX (Apple Silicon optimized)")
    print(f"📦 Model: {MODEL_PATH}")
    print("=" * 60)
    
    uvicorn.run(app, host="0.0.0.0", port=5002)
