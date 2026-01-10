#!/bin/bash
# =============================================================================
# Download Ministral 3B Q4_K_M Model
# =============================================================================
# This script downloads the Ministral 3B model in GGUF format (Q4_K_M quantization)
# for use with llama.cpp inside the monolithic container.
#
# Model details:
# - Name: Ministral 3B Instruct
# - Quantization: Q4_K_M (good balance of quality and speed)
# - Size: ~2GB
# - Language: Optimized for French
# =============================================================================

set -e

MODEL_DIR="./models"
MODEL_NAME="ministral-3b-q4_k_m.gguf"
MODEL_PATH="${MODEL_DIR}/${MODEL_NAME}"

# Hugging Face URL for the model
# Using mistralai/Ministral-3b-instruct converted to GGUF
MODEL_URL="https://huggingface.co/bartowski/Ministral-3b-instruct-GGUF/resolve/main/Ministral-3b-instruct-Q4_K_M.gguf"

echo "============================================================================="
echo "  MINISTRAL 3B Q4_K_M MODEL DOWNLOAD"
echo "============================================================================="
echo ""

# Create models directory if it doesn't exist
mkdir -p "${MODEL_DIR}"

# Check if model already exists
if [ -f "${MODEL_PATH}" ]; then
    echo "Model already exists at ${MODEL_PATH}"
    echo "File size: $(du -h "${MODEL_PATH}" | cut -f1)"
    echo ""
    read -p "Do you want to re-download? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Keeping existing model."
        exit 0
    fi
fi

echo "Downloading Ministral 3B Q4_K_M..."
echo "URL: ${MODEL_URL}"
echo "Destination: ${MODEL_PATH}"
echo ""
echo "This may take several minutes depending on your connection speed."
echo ""

# Download with progress
if command -v curl &> /dev/null; then
    curl -L -o "${MODEL_PATH}" --progress-bar "${MODEL_URL}"
elif command -v wget &> /dev/null; then
    wget -O "${MODEL_PATH}" --show-progress "${MODEL_URL}"
else
    echo "ERROR: Neither curl nor wget found. Please install one of them."
    exit 1
fi

echo ""
echo "============================================================================="
echo "  DOWNLOAD COMPLETE"
echo "============================================================================="
echo ""
echo "Model saved to: ${MODEL_PATH}"
echo "File size: $(du -h "${MODEL_PATH}" | cut -f1)"
echo ""
echo "You can now run the monolithic container:"
echo "  docker compose -f docker-compose.monolith.yml up --build"
echo ""
