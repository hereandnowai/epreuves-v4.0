#!/usr/bin/env python3
"""
TTS Service using Kokoro-82M
Generates high-quality French speech from text.
"""

import os
import sys
import json
import uuid
import soundfile as sf
from kokoro_onnx import Kokoro

# Ensure the output directory exists
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), 'audio_output')
os.makedirs(OUTPUT_DIR, exist_ok=True)

# Initialize Kokoro model (will download automatically on first run)
kokoro = None

def get_kokoro():
    global kokoro
    if kokoro is None:
        print("[TTS] Loading Kokoro-82M v1.0 model...", file=sys.stderr)
        model_path = os.path.join(os.path.dirname(__file__), "kokoro-v1.0.onnx")
        voices_path = os.path.join(os.path.dirname(__file__), "voices-v1.0.bin")
        kokoro = Kokoro(model_path, voices_path)
        print("[TTS] Model loaded successfully!", file=sys.stderr)
    return kokoro

def generate_speech(text, voice="ff_siwis", speed=1.0):
    """
    Generate speech from text.
    
    Args:
        text: The text to convert to speech
        voice: The voice ID to use (ff_siwis = French female)
        speed: Speech speed multiplier
    
    Returns:
        Path to the generated audio file
    """
    model = get_kokoro()
    
    # Generate audio
    samples, sample_rate = model.create(text, voice=voice, speed=speed)
    
    # Save to file
    filename = f"{uuid.uuid4().hex}.wav"
    filepath = os.path.join(OUTPUT_DIR, filename)
    sf.write(filepath, samples, sample_rate)
    
    return filepath

if __name__ == "__main__":
    # Read input from stdin (JSON format)
    input_data = json.loads(sys.stdin.read())
    text = input_data.get("text", "")
    voice = input_data.get("voice", "ff_siwis")
    speed = input_data.get("speed", 1.0)
    
    if not text:
        print(json.dumps({"error": "No text provided"}))
        sys.exit(1)
    
    try:
        filepath = generate_speech(text, voice, speed)
        print(json.dumps({"audio_path": filepath}))
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)
