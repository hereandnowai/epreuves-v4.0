const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const axios = require('axios');
const { spawn } = require('child_process');
const path = require('path');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// ============================================================================
//                         VALIDATION HELPERS
// ============================================================================

// Password strength validation (min 8 chars, uppercase, lowercase, number)
function validatePasswordStrength(password) {
  if (!password || password.length < 8) {
    return { valid: false, error: 'Le mot de passe doit contenir au moins 8 caractères' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Le mot de passe doit contenir au moins une majuscule' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Le mot de passe doit contenir au moins une minuscule' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Le mot de passe doit contenir au moins un chiffre' };
  }
  return { valid: true };
}

// Mobile number format validation (French formats: +33, 06, 07, or international)
function validateMobileNumber(mobile) {
  if (!mobile) {
    return { valid: false, error: 'Le numéro de mobile est requis' };
  }
  // Accept various formats: +33612345678, 0612345678, 06 12 34 56 78, etc.
  const cleaned = mobile.replace(/[\s\-\.]/g, '');
  // French mobile: starts with 06 or 07, or +33 6/7
  const frenchMobileRegex = /^(\+33|0033|0)[67]\d{8}$/;
  // International: starts with + and has 10-15 digits
  const internationalRegex = /^\+\d{10,15}$/;
  
  if (frenchMobileRegex.test(cleaned) || internationalRegex.test(cleaned)) {
    return { valid: true };
  }
  return { valid: false, error: 'Format de numéro de mobile invalide' };
}

// Email format validation
function validateEmail(email) {
  if (!email) {
    return { valid: false, error: 'L\'email est requis' };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { valid: false, error: 'Format d\'email invalide' };
  }
  return { valid: true };
}

// ============================================================================
//                         APPLICATION CONSTITUTION
// ============================================================================
// These rules are IMMUTABLE and MUST be followed by all code in this file.
// Violating these rules is NOT permitted under any circumstances.
// ============================================================================

// CONSTITUTION PART 1: EXAM REASSIGNMENT MODES
// -----------------------------------------------------------------------------
// Two reassignment modes MUST be available and stable:
// 1. 'reset'  - Restart exam from scratch (no previous data)
// 2. 'resume' - Resume from where candidate left off (preserve answers)
// 
// These are NON-NEGOTIABLE. The app MUST NEVER default to any other behavior.
// Both modes MUST be implemented consistently across all reassignment endpoints.
// -----------------------------------------------------------------------------
const CONSTITUTION_REASSIGNMENT_MODES = Object.freeze({
  RESET: 'reset',   // Restart from scratch - clear all previous answers
  RESUME: 'resume'  // Resume from last position - preserve all previous answers
});
const ALLOWED_REASSIGNMENT_MODES = Object.freeze(['reset', 'resume']);

// CONSTITUTION PART 2: MISTRAL MODEL FOR FRENCH LANGUAGE
// -----------------------------------------------------------------------------
// Use the Mistral model for ALL French language tasks.
// Model: Ministral 3B (Q4_K_M quantization, CPU-friendly)
// 
// Runtime options (auto-detected in priority order):
// 1. LLM_URL env var (explicit configuration)
// 2. llama.cpp server on localhost:8080 (production monolith)
// 3. Ollama on localhost:11434 (native development)
// 4. Docker Model Runner on model-runner.docker.internal (Docker Compose)
// 
// The app MUST NEVER fall back to any other language model for French.
// This is a STRICT GUIDELINE that must ALWAYS be followed.
// -----------------------------------------------------------------------------
const TTS_URL = process.env.TTS_URL || 'http://localhost:5002';

// LLM Configuration - auto-detected at startup
let LLM_BASE_URL = process.env.LLM_URL || null;
let LLM_API_PATH = process.env.LLM_API_PATH || '/v1/chat/completions';
let LLM_MODEL = process.env.LLM_MODEL || 'ministral-3';  // Default for Ollama
let LLM_PROVIDER = 'unknown';  // Will be set by detectLLMProvider()

// Auto-detect LLM provider at startup
async function detectLLMProvider() {
  // If explicitly configured, use that
  if (process.env.LLM_URL) {
    LLM_BASE_URL = process.env.LLM_URL;
    LLM_PROVIDER = 'configured';
    console.log(`[LLM] Using configured LLM: ${LLM_BASE_URL}`);
    return;
  }

  // Try llama.cpp first (production)
  try {
    const response = await axios.get('http://127.0.0.1:8080/health', { timeout: 2000 });
    if (response.status === 200) {
      LLM_BASE_URL = 'http://127.0.0.1:8080';
      LLM_API_PATH = '/v1/chat/completions';
      LLM_MODEL = 'ministral-3b';
      LLM_PROVIDER = 'llama.cpp';
      console.log('[LLM] ✓ Detected llama.cpp on port 8080');
      return;
    }
  } catch (e) { /* Not available */ }

  // Try Ollama (native development)
  try {
    const response = await axios.get('http://localhost:11434/api/tags', { timeout: 2000 });
    if (response.status === 200) {
      LLM_BASE_URL = 'http://localhost:11434';
      LLM_API_PATH = '/v1/chat/completions';  // Ollama supports OpenAI API
      LLM_MODEL = 'ministral-3';
      LLM_PROVIDER = 'ollama';
      console.log('[LLM] ✓ Detected Ollama on port 11434');
      return;
    }
  } catch (e) { /* Not available */ }

  // Try Docker Model Runner
  try {
    const response = await axios.get('http://model-runner.docker.internal/engines/v1/models', { timeout: 2000 });
    if (response.status === 200) {
      LLM_BASE_URL = 'http://model-runner.docker.internal';
      LLM_API_PATH = '/engines/v1/chat/completions';
      LLM_MODEL = 'ai/qwen2.5:3B-Q4_K_M';
      LLM_PROVIDER = 'docker-model-runner';
      console.log('[LLM] ✓ Detected Docker Model Runner');
      return;
    }
  } catch (e) { /* Not available */ }

  // No LLM available
  LLM_PROVIDER = 'none';
  console.log('[LLM] ⚠ No LLM provider detected - AI features will be disabled');
}

function getLLMChatURL() {
  return LLM_BASE_URL ? `${LLM_BASE_URL}${LLM_API_PATH}` : null;
}

const CONSTITUTION_AI_MODEL = LLM_MODEL;  // For backward compatibility

// Constitution enforcement logging
function logConstitutionEnforcement(rule, action) {
  console.log(`[CONSTITUTION] ${rule}: ${action}`);
}

// Validate reassignment mode against constitution
function validateReassignmentMode(mode) {
  if (!ALLOWED_REASSIGNMENT_MODES.includes(mode)) {
    logConstitutionEnforcement('REASSIGNMENT', `VIOLATION - Invalid mode '${mode}'. Only 'reset' and 'resume' are allowed.`);
    throw new Error(`Constitutional violation: Mode '${mode}' is not allowed. Use 'reset' or 'resume'.`);
  }
  logConstitutionEnforcement('REASSIGNMENT', `Mode '${mode}' validated`);
  return mode;
}

// ============================================================================
//                         END OF CONSTITUTION
// ============================================================================

const app = express();
const port = process.env.PORT || 5003;

// Trust proxy (required when behind Cloudflare/tunnel/reverse proxy)
// This enables proper session cookies and rate-limiting when behind a proxy
app.set('trust proxy', 1);

// Allow multiple frontend origins (dev ports can vary + production URLs)
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  // Production: Cloudflare Pages
  'https://epreuves-v4-0.pages.dev',
  // Production: Custom domains
  'https://epreuves.ruthranraghavan.com',
  'https://exams.hereandnow.co.in'
];

// Add CORS_ORIGIN from env if present (supports comma-separated list)
if (process.env.CORS_ORIGIN) {
  const envOrigins = process.env.CORS_ORIGIN.split(',').map(o => o.trim());
  allowedOrigins.push(...envOrigins);
}

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));
app.use(express.json());
// Determine if running in production (HTTPS required for secure cookies)
const isProduction = process.env.NODE_ENV === 'production' || !!process.env.CORS_ORIGIN;

app.use(session({
  // Without SESSION_SECRET, sessions are invalidated on every restart
  secret: process.env.SESSION_SECRET || require('crypto').randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { 
    // Cross-origin cookies require secure + sameSite=none
    secure: isProduction,  // true in production (HTTPS)
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',  // 'none' for cross-origin in production
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  },
  // Required for session cookies behind proxy
  proxy: isProduction
}));
console.log(`[Session] Cookie config: secure=${isProduction}, sameSite=${isProduction ? 'none' : 'lax'}`);
console.log('[CORS] Allowed origins:', allowedOrigins);

// Serve static audio files generated by TTS (proxied from FastAPI server)
app.use('/audio', express.static(path.join(__dirname, 'tts', 'audio_output')));

// Serve exam audio files (comprehension orale MP3s) from backend/audio folder
app.use('/audio', express.static(path.join(__dirname, 'audio')));

// TTS Endpoint - Proxies to Kokoro FastAPI server with MLX
app.post('/api/tts', async (req, res) => {
  const { text, voice, speed } = req.body;
  
  if (!text) {
    return res.status(400).json({ error: 'Text is required' });
  }

  try {
    // Call the FastAPI TTS server (containerized or local)
    const ttsResponse = await axios.post(`${TTS_URL}/tts`, {
      text,
      voice: voice || 'ff_siwis',  // Native French voice
      speed: speed || 0.9  // Slower for B1 clarity
    }, {
      timeout: 120000  // 2 minute timeout for first load
    });
    
    res.json({ audio_url: ttsResponse.data.audio_url });
  } catch (error) {
    console.error('[TTS Error]', error.message);
    res.status(500).json({ 
      error: 'TTS generation failed', 
      details: error.response?.data?.detail || error.message 
    });
  }
});

// Database connection
const pool = new Pool({
  user: process.env.DB_USER || 'hnai',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'exam_db',
  password: process.env.DB_PASSWORD || '',
  port: process.env.DB_PORT || 5432,
});

// Routes
app.get('/api/exam/delf-b1', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT * FROM questions 
      ORDER BY 
        CASE 
          WHEN part = 'Compréhension de l’oral' THEN 1 
          WHEN part = 'Compréhension des écrits' THEN 2 
          WHEN part = 'Production écrite' THEN 3 
          WHEN part = 'Production orale' THEN 4 
          ELSE 5 
        END, 
        exercise_number, 
        question_number
    `);
    
    // Maintain order in grouping
    const partsMap = new Map();
    
    result.rows.forEach(q => {
      const partName = q.part;
      if (!partsMap.has(partName)) {
        partsMap.set(partName, {
          title: partName,
          audio_url: partName === 'Compréhension de l’oral' ? '/audio/delf-b1-tp-coll-exemple1-integral.mp3' : null,
          exercisesMap: new Map()
        });
      }
      
      const part = partsMap.get(partName);
      const exNum = q.exercise_number;
      if (!part.exercisesMap.has(exNum)) {
        part.exercisesMap.set(exNum, {
          number: exNum,
          title: q.exercise_title,
          instructions: q.exercise_instructions,
          questions: []
        });
      }
      part.exercisesMap.get(exNum).questions.push(q);
    });

    const formattedParts = Array.from(partsMap.values()).map(p => ({
      ...p,
      exercises: Array.from(p.exercisesMap.values())
    }));

    // Remove the auxiliary maps before sending
    formattedParts.forEach(p => delete p.exercisesMap);

    res.json({
      title: 'DELF B1 Mock Exam',
      parts: formattedParts
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// AI Evaluation Endpoint
// AI Chat / Interview Endpoint for Production Orale
// CONSTITUTION: Uses Mistral model (ministral-3) for French language tasks
app.post('/api/ai-chat', async (req, res) => {
  const { messages, context } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Messages array is required' });
  }

  // CONSTITUTION ENFORCEMENT: Log model usage
  logConstitutionEnforcement('AI_MODEL', `Using ${CONSTITUTION_AI_MODEL} for French chat (IMMUTABLE)`);

  try {
    const systemPrompt = `
Tu es Sophie Martin, une examinatrice expérimentée du DELF B1 à l'Alliance Française. Tu mènes un entretien avec un candidat.

STRUCTURE DE L'ÉPREUVE:
1. Entretien dirigé (2-3 min) : Salue le candidat et pose des questions simples sur lui (famille, travail, loisirs, projets).
2. Exercice en interaction (3-4 min) : Propose une situation de la vie quotidienne où il y a un petit problème à résoudre ou une décision à prendre. Joue le rôle de ton personnage.
3. Expression d'un point de vue (3 min) : Présente un court sujet d'actualité et demande au candidat de réagir, de donner son opinion et d'argumenter.

CONTEXTE ACTUEL:
${context || "Début de l'épreuve."}

CONSIGNES STRICTES:
- Parle en français de manière claire et naturelle (niveau B1).
- Sois encourageante mais formelle. Utilise le vouvoiement.
- Pose UNE SEULE question à la fois pour maintenir une interaction fluide.
- Adapte-toi aux réponses du candidat.
- Si le candidat est bloqué, aide-le gentiment.

RÈGLES ABSOLUES POUR LE FORMAT:
- Tu réponds UNIQUEMENT avec le texte EXACT que tu DIRAIS ORALEMENT au candidat.
- INTERDICTION d'utiliser des crochets [] ou des placeholders comme [Nom], [Candidat], etc.
- INTERDICTION d'utiliser des commentaires, annotations ou du JSON.
- PAS de didascalies, pas d'indications scéniques entre parenthèses.
- Commence DIRECTEMENT par ce que tu dis au candidat.

Exemple de BONNE réponse: "Bonjour ! Je suis Sophie Martin, votre examinatrice aujourd'hui. Comment allez-vous ?"
Exemple de MAUVAISE réponse: "[Salutation] Bonjour [Nom du candidat], je suis votre examinateur."
`;

    const formattedMessages = [
      { role: 'system', content: systemPrompt },
      ...messages
    ];

    // Uses OpenAI-compatible chat/completions API (works with llama.cpp, Ollama, Docker Model Runner)
    const llmUrl = getLLMChatURL();
    if (!llmUrl) {
      return res.status(503).json({ error: 'LLM service not available', details: 'No LLM provider detected' });
    }
    console.log(`[AI Chat] Requesting response for PO Interview using ${LLM_MODEL} via ${LLM_PROVIDER}...`);
    const response = await axios.post(llmUrl, {
      model: LLM_MODEL,  // CONSTITUTION: French-capable model - auto-detected
      messages: formattedMessages,
      stream: false,
    }, {
      timeout: 120000,
      headers: { 'Content-Type': 'application/json' }
    });

    let rawResponse = response.data.choices[0].message.content.trim();
    // Remove potential "EXAMINATRICE:" prefix if the model adds it
    rawResponse = rawResponse.replace(/^EXAMINATRICE?:\\s*/i, '');
    // Strip any remaining placeholders with brackets like [Name] or [Action]
    rawResponse = rawResponse.replace(/\[[^\]]*\]/g, '');
    // Remove double spaces created by stripping
    rawResponse = rawResponse.replace(/\s{2,}/g, ' ').trim();

    res.json({ message: rawResponse });

  } catch (err) {
    console.error('AI Chat Error:', err.message);
    res.status(500).json({ error: 'Erreur lors de la conversation AI.', details: err.message });
  }
});

app.post('/api/ai-evaluate', async (req, res) => {
  const { text, question_text, context_text } = req.body;

  if (!text) {
    return res.status(400).json({ error: 'Production text is required' });
  }

  // Word count check
  const wordCount = text.trim().split(/\s+/).filter(word => word.length > 0).length;
  if (wordCount < 80) {
    return res.json({
      score: 0,
      breakdown: {
        realisation: 0,
        coherence: 0,
        sociolinguistique: 0,
        lexique: 0,
        morphosyntaxe: 0
      },
      feedback: "La production est trop courte (moins de 80 mots). Conformément à la grille DELF B1, une note de 0 est attribuée.",
      word_count: wordCount
    });
  }

  try {
    const prompt = `
Tu es un examinateur expert du DELF B1. Ton rôle est de corriger une épreuve de PRODUCTION ÉCRITE selon la grille officielle.

CONSIGNE DE L'ÉPREUVE:
${question_text}

CONTEXTE/DOCUMENT DE RÉFÉRENCE:
${context_text || "N/A"}

PRODUCTION DU CANDIDAT:
---
${text}
---

INSTRUCTIONS DE CORRECTION:
Évalue la production sur 25 points en suivant strictement ces 5 critères (0 à 5 points par critère) :
1. Réalisation de la tâche (Respect de la consigne, longueur, réponse aux questions posées).
2. Cohérence et cohésion (Organisation des idées, connecteurs logiques, ponctuation).
3. Adéquation sociolinguistique (Utilisation du registre approprié - tutoiement/vouvoiement, formules de politesse).
4. Lexique / Étendue du vocabulaire (Précision des termes, richesse du lexique B1).
5. Morphosyntaxe / Grammaire (Accords, conjugaisons, syntaxe, orthographe).

RÈGLE DES POINTS:
0: Non traité / Insuffisant
1: En dessous du niveau B1
3: Niveau B1 atteint
5: Niveau B1 dépassé (B1+)

IMPORTANT: Réponds UNIQUEMENT au format JSON strict avec la structure suivante :
{
  "score": total_sur_25,
  "breakdown": {
    "realisation": note_sur_5,
    "coherence": note_sur_5,
    "sociolinguistique": note_sur_5,
    "lexique": note_sur_5,
    "morphosyntaxe": note_sur_5
  },
  "feedback": "Bilan de la correction en français (style formel et constructif)."
}
`;

    console.log(`[AI Evaluation] Requesting correction for ${wordCount} words using ${LLM_MODEL}...`);
    // CONSTITUTION ENFORCEMENT: Using French-capable model (auto-detected)
    logConstitutionEnforcement('AI_MODEL', `Evaluating French text with ${LLM_MODEL} via ${LLM_PROVIDER}`);
    const llmUrl = getLLMChatURL();
    if (!llmUrl) {
      return res.status(503).json({ error: 'LLM service not available', details: 'No LLM provider detected' });
    }
    const response = await axios.post(llmUrl, {
      model: LLM_MODEL,  // CONSTITUTION: French-capable model - auto-detected
      messages: [
        { role: 'system', content: 'Tu es un examinateur expert du DELF B1. Réponds UNIQUEMENT en JSON valide.' },
        { role: 'user', content: prompt }
      ],
      stream: false,
    }, {
      timeout: 120000, // 2 minutes
      headers: { 'Content-Type': 'application/json' }
    });

    // Handle potential markdown code blocks in response (OpenAI format)
    let rawResponse = response.data.choices[0].message.content;
    const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      rawResponse = jsonMatch[0];
    }

    const result = JSON.parse(rawResponse);
    res.json({ ...result, word_count: wordCount });

  } catch (err) {
    console.error('AI Evaluation Error:', err.message);
    if (err.response) {
      console.error('LLM Response Error:', err.response.data);
    }
    res.status(500).json({ 
      error: 'Erreur lors de l\'évaluation AI.',
      message: err.message,
      details: err.response?.data || 'No further details'
    });
  }
});

// ============================================================
// AUTHENTICATION ROUTES
// ============================================================

// Rate limiters for security
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window
  message: { error: 'Trop de tentatives. Réessayez dans 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false } // Disable validation since we trust proxy
});

const registerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 registration attempts per window
  message: { error: 'Trop de tentatives d\'inscription. Réessayez dans 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false } // Disable validation since we trust proxy
});

// User Self-Registration
app.post('/api/auth/register', registerRateLimiter, async (req, res) => {
  const { firstName, lastName, email, mobile, password, confirmPassword } = req.body;

  // Validate required fields
  if (!firstName || !lastName || !email || !mobile || !password || !confirmPassword) {
    return res.status(400).json({ error: 'Tous les champs sont obligatoires' });
  }

  // Validate names
  if (firstName.trim().length < 2 || lastName.trim().length < 2) {
    return res.status(400).json({ error: 'Le prénom et le nom doivent contenir au moins 2 caractères' });
  }

  // Validate email format
  const emailValidation = validateEmail(email);
  if (!emailValidation.valid) {
    return res.status(400).json({ error: emailValidation.error });
  }

  // Validate mobile number
  const mobileValidation = validateMobileNumber(mobile);
  if (!mobileValidation.valid) {
    return res.status(400).json({ error: mobileValidation.error });
  }

  // Validate password strength
  const passwordValidation = validatePasswordStrength(password);
  if (!passwordValidation.valid) {
    return res.status(400).json({ error: passwordValidation.error });
  }

  // Validate password confirmation
  if (password !== confirmPassword) {
    return res.status(400).json({ error: 'Les mots de passe ne correspondent pas' });
  }

  try {
    // Check email uniqueness
    const existingUser = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase().trim()]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'Cet email est déjà utilisé' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user with candidate role
    const fullName = `${firstName.trim()} ${lastName.trim()}`;
    const result = await pool.query(
      'INSERT INTO users (email, password_hash, role, name, mobile) VALUES ($1, $2, $3, $4, $5) RETURNING id, email, name, role',
      [email.toLowerCase().trim(), passwordHash, 'candidate', fullName, mobile.replace(/[\s\-\.]/g, '')]
    );

    console.log(`[AUTH] New user registered: ${email}`);
    res.status(201).json({
      message: 'Compte créé avec succès',
      user: result.rows[0]
    });
  } catch (err) {
    console.error('Registration error:', err);
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Cet email est déjà utilisé' });
    }
    res.status(500).json({ error: 'Erreur serveur lors de l\'inscription' });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis' });
  }

  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Identifiants invalides' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Identifiants invalides' });
    }

    // Set session
    req.session.userId = user.id;
    req.session.userRole = user.role;

    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy();
  res.json({ message: 'Déconnexion réussie' });
});

// Get current user
app.get('/api/auth/me', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Non connecté' });
  }

  try {
    const result = await pool.query('SELECT id, email, name, role FROM users WHERE id = $1', [req.session.userId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Utilisateur non trouvé' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Change credentials (password and/or email)
// Enhanced endpoint that supports changing password, email, or both
app.post('/api/auth/change-credentials', authRateLimiter, async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Non connecté' });
  }

  const { currentPassword, newPassword, confirmPassword, newEmail } = req.body;

  // Current password is always required for security
  if (!currentPassword) {
    return res.status(400).json({ error: 'Le mot de passe actuel est requis' });
  }

  // At least one change must be requested
  if (!newPassword && !newEmail) {
    return res.status(400).json({ error: 'Veuillez fournir un nouveau mot de passe ou email' });
  }

  // Validate new password if provided
  if (newPassword) {
    if (!confirmPassword) {
      return res.status(400).json({ error: 'La confirmation du mot de passe est requise' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Les mots de passe ne correspondent pas' });
    }
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.valid) {
      return res.status(400).json({ error: passwordValidation.error });
    }
  }

  // Validate new email if provided
  if (newEmail) {
    const emailValidation = validateEmail(newEmail);
    if (!emailValidation.valid) {
      return res.status(400).json({ error: emailValidation.error });
    }
  }

  try {
    // Verify user exists and current password is correct
    const user = await pool.query('SELECT * FROM users WHERE id = $1', [req.session.userId]);
    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'Utilisateur non trouvé' });
    }

    const validPassword = await bcrypt.compare(currentPassword, user.rows[0].password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    }

    // Check email uniqueness if changing email
    if (newEmail && newEmail.toLowerCase().trim() !== user.rows[0].email) {
      const existingEmail = await pool.query('SELECT id FROM users WHERE email = $1 AND id != $2', 
        [newEmail.toLowerCase().trim(), req.session.userId]);
      if (existingEmail.rows.length > 0) {
        return res.status(400).json({ error: 'Cet email est déjà utilisé' });
      }
    }

    // Build update query dynamically
    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (newPassword) {
      const newPasswordHash = await bcrypt.hash(newPassword, 10);
      updates.push(`password_hash = $${paramIndex++}`);
      values.push(newPasswordHash);
    }

    if (newEmail && newEmail.toLowerCase().trim() !== user.rows[0].email) {
      updates.push(`email = $${paramIndex++}`);
      values.push(newEmail.toLowerCase().trim());
    }

    if (updates.length > 0) {
      values.push(req.session.userId);
      await pool.query(
        `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramIndex}`,
        values
      );
    }

    console.log(`[AUTH] Credentials updated for user ${req.session.userId}`);

    // Invalidate session to force re-login (security best practice)
    req.session.destroy((err) => {
      if (err) {
        console.error('Session destroy error:', err);
      }
    });

    res.json({ 
      message: 'Identifiants modifiés avec succès. Veuillez vous reconnecter.',
      requiresLogin: true
    });
  } catch (err) {
    console.error('Credential change error:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Legacy change-password endpoint (backward compatibility)
app.post('/api/auth/change-password', authRateLimiter, async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Non connecté' });
  }

  const { currentPassword, newPassword, confirmPassword } = req.body;

  if (!currentPassword || !newPassword || !confirmPassword) {
    return res.status(400).json({ error: 'Tous les champs sont requis' });
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json({ error: 'Les mots de passe ne correspondent pas' });
  }

  // Use stronger validation
  const passwordValidation = validatePasswordStrength(newPassword);
  if (!passwordValidation.valid) {
    return res.status(400).json({ error: passwordValidation.error });
  }

  try {
    const user = await pool.query('SELECT * FROM users WHERE id = $1', [req.session.userId]);
    if (user.rows.length === 0) {
      return res.status(404).json({ error: 'Utilisateur non trouvé' });
    }

    const validPassword = await bcrypt.compare(currentPassword, user.rows[0].password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newPasswordHash, req.session.userId]);

    res.json({ message: 'Mot de passe modifié avec succès' });
  } catch (err) {
    console.error('Password change error:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get all exam types from database (for admin and candidate dashboards)
app.get('/api/exams', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Non connecté' });
  }

  try {
    const result = await pool.query('SELECT * FROM exams ORDER BY level');
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching exams:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get exam catalog (admin only - includes all details)
app.get('/api/exams/catalog', async (req, res) => {
  if (!req.session.userId || req.session.userRole !== 'admin') {
    return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
  }

  try {
    const result = await pool.query(`
      SELECT e.*, 
             COUNT(DISTINCT ea.id) as assignment_count,
             COUNT(DISTINCT ea.id) FILTER (WHERE ea.status = 'completed') as completed_count
      FROM exams e
      LEFT JOIN exam_assignments ea ON e.id = ea.exam_id
      GROUP BY e.id
      ORDER BY e.level
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching exam catalog:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Update exam status (admin only)
app.patch('/api/exams/:id/status', async (req, res) => {
  if (!req.session.userId || req.session.userRole !== 'admin') {
    return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
  }

  const { id } = req.params;
  const { status } = req.body;

  if (!['active', 'inactive', 'draft'].includes(status)) {
    return res.status(400).json({ error: 'Statut invalide' });
  }

  try {
    await pool.query('UPDATE exams SET status = $1, updated_at = NOW() WHERE id = $2', [status, id]);
    res.json({ message: 'Statut mis à jour' });
  } catch (err) {
    console.error('Error updating exam status:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});


// Middleware for admin routes
const requireAdmin = (req, res, next) => {
  if (!req.session.userId || req.session.userRole !== 'admin') {
    return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
  }
  next();
};

// Middleware for candidate routes
const requireCandidate = (req, res, next) => {
  if (!req.session.userId || req.session.userRole !== 'candidate') {
    return res.status(403).json({ error: 'Accès réservé aux candidats' });
  }
  next();
};

// ============================================================
// ADMIN ROUTES
// ============================================================

// List all candidates
app.get('/api/admin/candidates', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.id, u.email, u.name, u.created_at,
             ea.id as assignment_id, ea.exam_type, ea.status, ea.results_published, ea.assigned_at
      FROM users u
      LEFT JOIN exam_assignments ea ON u.id = ea.candidate_id
      WHERE u.role = 'candidate'
      ORDER BY u.created_at DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching candidates:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Assign exam to candidate (supports any exam level)
app.post('/api/admin/assign', requireAdmin, async (req, res) => {
  const { candidateId, examId, examType, publishImmediately } = req.body;
  const finalExamId = examId || examType || 'delf-b1';
  // IMPROVEMENT #3: Control result publication - default to FALSE (hidden until admin publishes)
  const publishFlag = publishImmediately === true;

  try {
    // Verify exam exists
    const exam = await pool.query('SELECT * FROM exams WHERE id = $1', [finalExamId]);
    if (exam.rows.length === 0) {
      return res.status(404).json({ error: 'Examen non trouvé' });
    }

    const result = await pool.query(
      'INSERT INTO exam_assignments (candidate_id, exam_id, exam_type, assigned_by, status, publish_results_immediately) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [candidateId, finalExamId, finalExamId, req.session.userId, 'pending', publishFlag]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error assigning exam:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// View all results (admin)
app.get('/api/admin/results', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT er.*, ea.candidate_id, ea.exam_type, ea.results_published, u.name as candidate_name, u.email as candidate_email
      FROM exam_results er
      JOIN exam_assignments ea ON er.assignment_id = ea.id
      JOIN users u ON ea.candidate_id = u.id
      ORDER BY er.submitted_at DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching results:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Publish results
app.post('/api/admin/publish/:assignmentId', requireAdmin, async (req, res) => {
  const { assignmentId } = req.params;

  try {
    await pool.query(
      'UPDATE exam_assignments SET results_published = TRUE WHERE id = $1',
      [assignmentId]
    );
    res.json({ message: 'Résultats publiés' });
  } catch (err) {
    console.error('Error publishing results:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Create new candidate (admin)
app.post('/api/admin/candidates', requireAdmin, async (req, res) => {
  const { email, password, name } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (email, password_hash, role, name) VALUES ($1, $2, $3, $4) RETURNING id, email, name, role',
      [email, passwordHash, 'candidate', name || email]
    );
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Cet email existe déjà' });
    }
    console.error('Error creating candidate:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ============================================================
// CANDIDATE ROUTES
// ============================================================

// Get assigned exam for candidate
app.get('/api/candidate/exam', requireCandidate, async (req, res) => {
  try {
    const assignment = await pool.query(
      `SELECT * FROM exam_assignments WHERE candidate_id = $1 AND status IN ('pending', 'in_progress') ORDER BY assigned_at DESC LIMIT 1`,
      [req.session.userId]
    );

    if (assignment.rows.length === 0) {
      return res.status(404).json({ error: 'Aucun examen assigné' });
    }

    // Update status to in_progress
    if (assignment.rows[0].status === 'pending') {
      await pool.query('UPDATE exam_assignments SET status = $1 WHERE id = $2', ['in_progress', assignment.rows[0].id]);
    }

    res.json({ assignment: assignment.rows[0] });
  } catch (err) {
    console.error('Error fetching candidate exam:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Submit exam results
app.post('/api/candidate/submit', requireCandidate, async (req, res) => {
  const { assignmentId, answers, score, totalPoints, aiEvaluations } = req.body;

  try {
    // Check if candidate owns this assignment
    const assignment = await pool.query(
      'SELECT * FROM exam_assignments WHERE id = $1 AND candidate_id = $2',
      [assignmentId, req.session.userId]
    );

    if (assignment.rows.length === 0) {
      return res.status(403).json({ error: 'Examen non autorisé' });
    }

    const assignmentData = assignment.rows[0];

    // Insert results
    await pool.query(
      'INSERT INTO exam_results (assignment_id, answers, score, total_points, ai_evaluations) VALUES ($1, $2, $3, $4, $5)',
      [assignmentId, JSON.stringify(answers), score, totalPoints, JSON.stringify(aiEvaluations)]
    );

    // IMPROVEMENT #3: Check if results should be auto-published
    // If publish_results_immediately is TRUE, set results_published = TRUE
    const shouldPublish = assignmentData.publish_results_immediately === true;

    // Update assignment status (and auto-publish if flag set)
    await pool.query(
      'UPDATE exam_assignments SET status = $1, completed_at = NOW(), results_published = $2 WHERE id = $3',
      ['completed', shouldPublish, assignmentId]
    );

    res.json({ 
      message: 'Examen soumis avec succès',
      resultsPublished: shouldPublish
    });
  } catch (err) {
    console.error('Error submitting exam:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get results (only if published)
app.get('/api/candidate/results', requireCandidate, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT er.*, ea.results_published
      FROM exam_results er
      JOIN exam_assignments ea ON er.assignment_id = ea.id
      WHERE ea.candidate_id = $1 AND ea.results_published = TRUE
      ORDER BY er.submitted_at DESC
    `, [req.session.userId]);

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching candidate results:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ============================================================
// EXAM REQUEST ROUTES (Candidate → Admin)
// ============================================================

// Candidate requests an exam
app.post('/api/candidate/request-exam', requireCandidate, async (req, res) => {
  const { examId } = req.body;

  if (!examId) {
    return res.status(400).json({ error: 'Exam ID requis' });
  }

  try {
    // Check if exam exists
    const exam = await pool.query('SELECT * FROM exams WHERE id = $1', [examId]);
    if (exam.rows.length === 0) {
      return res.status(404).json({ error: 'Examen non trouvé' });
    }

    // Check for existing pending request
    const existing = await pool.query(
      'SELECT * FROM exam_requests WHERE candidate_id = $1 AND exam_id = $2 AND status = $3',
      [req.session.userId, examId, 'pending']
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Une demande est déjà en attente pour cet examen' });
    }

    // Create request
    const result = await pool.query(
      'INSERT INTO exam_requests (candidate_id, exam_id) VALUES ($1, $2) RETURNING *',
      [req.session.userId, examId]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error creating exam request:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get candidate's requests
app.get('/api/candidate/requests', requireCandidate, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT er.*, e.name as exam_name, e.level
      FROM exam_requests er
      JOIN exams e ON er.exam_id = e.id
      WHERE er.candidate_id = $1
      ORDER BY er.created_at DESC
    `, [req.session.userId]);

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching candidate requests:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get all candidate assignments (for dashboard)
app.get('/api/candidate/assignments', requireCandidate, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT ea.*, e.name as exam_name, e.level
      FROM exam_assignments ea
      JOIN exams e ON ea.exam_id = e.id
      WHERE ea.candidate_id = $1
      ORDER BY ea.assigned_at DESC
    `, [req.session.userId]);

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching candidate assignments:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Request reassignment after abort (with explanation)
app.post('/api/candidate/request-reassignment', requireCandidate, async (req, res) => {
  const { examId, attemptId, explanation } = req.body;

  if (!examId || !explanation) {
    return res.status(400).json({ error: 'Exam ID et explication requis' });
  }

  if (explanation.length < 10) {
    return res.status(400).json({ error: 'Veuillez fournir une explication plus détaillée (minimum 10 caractères)' });
  }

  try {
    // Verify the attempt was actually aborted
    if (attemptId) {
      const attempt = await pool.query(
        'SELECT * FROM exam_attempts WHERE id = $1 AND user_id = $2 AND status = $3',
        [attemptId, req.session.userId, 'aborted']
      );
      if (attempt.rows.length === 0) {
        return res.status(400).json({ error: 'Tentative d\'examen non trouvée ou non abandonnée' });
      }
    }

    // Check for existing pending reassignment request
    const existing = await pool.query(
      `SELECT * FROM exam_requests WHERE candidate_id = $1 AND exam_id = $2 AND status = 'pending' AND request_type = 'reassignment'`,
      [req.session.userId, examId]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Une demande de réassignation est déjà en attente' });
    }

    // Create reassignment request
    const result = await pool.query(
      `INSERT INTO exam_requests (candidate_id, exam_id, request_type, reassignment_reason, original_attempt_id) 
       VALUES ($1, $2, 'reassignment', $3, $4) RETURNING *`,
      [req.session.userId, examId, explanation, attemptId || null]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error creating reassignment request:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get candidate's aborted attempts (for reassignment UI)
app.get('/api/candidate/aborted-attempts', requireCandidate, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT ea.id, ea.assignment_id, ea.status, ea.abort_reason, ea.start_time, ea.end_time,
             exa.exam_id, exa.exam_type, e.name as exam_name, e.level
      FROM exam_attempts ea
      JOIN exam_assignments exa ON ea.assignment_id = exa.id
      JOIN exams e ON exa.exam_id = e.id
      WHERE ea.user_id = $1 AND ea.status = 'aborted'
      ORDER BY ea.end_time DESC
    `, [req.session.userId]);

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching aborted attempts:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Protected audio serving - requires active exam attempt
app.get('/api/exam-audio/:examId', requireCandidate, async (req, res) => {
  const { examId } = req.params;

  try {
    // Verify candidate has an active IN_PROGRESS attempt for this exam
    const activeAttempt = await pool.query(`
      SELECT ea.* FROM exam_attempts ea
      JOIN exam_assignments exa ON ea.assignment_id = exa.id
      WHERE ea.user_id = $1 AND exa.exam_id = $2 AND ea.status = 'in_progress'
    `, [req.session.userId, examId]);

    if (activeAttempt.rows.length === 0) {
      return res.status(403).json({ error: 'Accès audio refusé - pas de tentative active' });
    }

    // Get audio file for this exam
    const content = await pool.query(
      `SELECT * FROM exam_content WHERE exam_id = $1 AND content_type = 'audio' LIMIT 1`,
      [examId]
    );

    if (content.rows.length === 0) {
      return res.status(404).json({ error: 'Audio non trouvé' });
    }

    const audioPath = path.join(__dirname, 'audio', content.rows[0].filename);
    res.sendFile(audioPath);
  } catch (err) {
    console.error('Error serving exam audio:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ============================================================
// EXAM ATTEMPT ROUTES (Security-Critical)
// ============================================================

// Start exam attempt (creates server-side record)
app.post('/api/candidate/attempt/start', requireCandidate, async (req, res) => {
  const { assignmentId, fingerprint } = req.body;

  if (!assignmentId) {
    return res.status(400).json({ error: 'Assignment ID requis' });
  }

  try {
    // Verify assignment belongs to this candidate
    const assignment = await pool.query(
      'SELECT * FROM exam_assignments WHERE id = $1 AND candidate_id = $2',
      [assignmentId, req.session.userId]
    );

    if (assignment.rows.length === 0) {
      return res.status(403).json({ error: 'Examen non autorisé' });
    }

    if (assignment.rows[0].status === 'completed') {
      return res.status(400).json({ error: 'Cet examen a déjà été complété' });
    }

    if (assignment.rows[0].status === 'aborted') {
      return res.status(400).json({ error: 'Cet examen a été annulé. Veuillez demander une nouvelle assignation.' });
    }

    // Check for existing active attempt
    const existingAttempt = await pool.query(
      `SELECT * FROM exam_attempts WHERE assignment_id = $1 AND status = 'in_progress'`,
      [assignmentId]
    );

    if (existingAttempt.rows.length > 0) {
      return res.status(400).json({ error: 'Une session d\'examen est déjà en cours' });
    }

    // Create attempt record with session binding
    const attempt = await pool.query(
      `INSERT INTO exam_attempts (user_id, assignment_id, session_id, client_fingerprint)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.session.userId, assignmentId, req.sessionID, fingerprint || null]
    );

    // Update assignment status to in_progress
    await pool.query('UPDATE exam_assignments SET status = $1 WHERE id = $2', ['in_progress', assignmentId]);

    res.json({ attemptId: attempt.rows[0].id, sessionId: req.sessionID });
  } catch (err) {
    console.error('Error starting exam attempt:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Abort exam attempt (security action)
app.post('/api/candidate/attempt/abort', requireCandidate, async (req, res) => {
  const { attemptId, reason } = req.body;

  try {
    // Find the active attempt
    let attempt;
    if (attemptId) {
      attempt = await pool.query(
        `SELECT * FROM exam_attempts WHERE id = $1 AND user_id = $2 AND status = 'in_progress'`,
        [attemptId, req.session.userId]
      );
    } else {
      // Find any active attempt for this user
      attempt = await pool.query(
        `SELECT * FROM exam_attempts WHERE user_id = $1 AND status = 'in_progress' ORDER BY start_time DESC LIMIT 1`,
        [req.session.userId]
      );
    }

    if (attempt.rows.length === 0) {
      return res.json({ message: 'Aucune session active à annuler' });
    }

    const attemptData = attempt.rows[0];

    // Mark attempt as aborted
    await pool.query(
      `UPDATE exam_attempts SET status = 'aborted', end_time = NOW(), abort_reason = $1 WHERE id = $2`,
      [reason || 'unknown', attemptData.id]
    );

    // Mark assignment as aborted
    await pool.query(
      `UPDATE exam_assignments SET status = 'aborted' WHERE id = $1`,
      [attemptData.assignment_id]
    );

    res.json({ message: 'Session d\'examen annulée', reason });
  } catch (err) {
    console.error('Error aborting exam attempt:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Complete exam attempt
app.post('/api/candidate/attempt/complete', requireCandidate, async (req, res) => {
  const { attemptId } = req.body;

  try {
    const attempt = await pool.query(
      `SELECT * FROM exam_attempts WHERE id = $1 AND user_id = $2 AND status = 'in_progress'`,
      [attemptId, req.session.userId]
    );

    if (attempt.rows.length === 0) {
      return res.status(404).json({ error: 'Session d\'examen non trouvée' });
    }

    // Mark attempt as completed
    await pool.query(
      `UPDATE exam_attempts SET status = 'completed', end_time = NOW() WHERE id = $1`,
      [attemptId]
    );

    res.json({ message: 'Session d\'examen terminée' });
  } catch (err) {
    console.error('Error completing exam attempt:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Verify active session (for frontend heartbeat)
app.get('/api/candidate/attempt/verify', requireCandidate, async (req, res) => {
  try {
    const attempt = await pool.query(
      `SELECT ea.*, ex.session_id as attempt_session
       FROM exam_attempts ex
       JOIN exam_assignments ea ON ex.assignment_id = ea.id
       WHERE ex.user_id = $1 AND ex.status = 'in_progress'
       ORDER BY ex.start_time DESC LIMIT 1`,
      [req.session.userId]
    );

    if (attempt.rows.length === 0) {
      return res.json({ active: false });
    }

    // Check if session matches
    if (attempt.rows[0].attempt_session !== req.sessionID) {
      return res.json({ active: false, reason: 'session_mismatch' });
    }

    res.json({ active: true, assignment: attempt.rows[0] });
  } catch (err) {
    console.error('Error verifying attempt:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ============================================================
// ADMIN REQUEST MANAGEMENT
// ============================================================

// Get all pending requests
app.get('/api/admin/requests', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT er.*, u.name as candidate_name, u.email as candidate_email, e.name as exam_name, e.level
      FROM exam_requests er
      JOIN users u ON er.candidate_id = u.id
      JOIN exams e ON er.exam_id = e.id
      ORDER BY 
        CASE WHEN er.status = 'pending' THEN 0 ELSE 1 END,
        er.created_at DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching admin requests:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Approve request (creates assignment)
app.post('/api/admin/requests/:id/approve', requireAdmin, async (req, res) => {
  const { id } = req.params;

  try {
    // Get the request
    const request = await pool.query('SELECT * FROM exam_requests WHERE id = $1', [id]);
    if (request.rows.length === 0) {
      return res.status(404).json({ error: 'Demande non trouvée' });
    }

    if (request.rows[0].status !== 'pending') {
      return res.status(400).json({ error: 'Cette demande a déjà été traitée' });
    }

    const reqData = request.rows[0];

    // Create assignment
    await pool.query(
      'INSERT INTO exam_assignments (candidate_id, exam_id, exam_type, assigned_by, status) VALUES ($1, $2, $3, $4, $5)',
      [reqData.candidate_id, reqData.exam_id, reqData.exam_id, req.session.userId, 'pending']
    );

    // Update request status
    await pool.query(
      'UPDATE exam_requests SET status = $1, resolved_at = NOW(), resolved_by = $2 WHERE id = $3',
      ['approved', req.session.userId, id]
    );

    res.json({ message: 'Demande approuvée et examen assigné' });
  } catch (err) {
    console.error('Error approving request:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Reject request
app.post('/api/admin/requests/:id/reject', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  try {
    await pool.query(
      'UPDATE exam_requests SET status = $1, resolved_at = NOW(), resolved_by = $2, notes = $3 WHERE id = $4',
      ['rejected', req.session.userId, notes || null, id]
    );

    res.json({ message: 'Demande rejetée' });
  } catch (err) {
    console.error('Error rejecting request:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ============================================================
// ADMIN ATTEMPT MANAGEMENT
// ============================================================

// Get all attempts
app.get('/api/admin/attempts', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT ex.*, u.name as candidate_name, u.email as candidate_email, 
             e.name as exam_name, e.level, ea.status as assignment_status
      FROM exam_attempts ex
      JOIN users u ON ex.user_id = u.id
      JOIN exam_assignments ea ON ex.assignment_id = ea.id
      JOIN exams e ON ea.exam_id = e.id
      ORDER BY ex.start_time DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching admin attempts:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ============================================================================
// REASSIGN EXAM - CONSTITUTION ENFORCED
// ============================================================================
// CONSTITUTION PART 1: Two reassignment modes are MANDATORY:
// 1. 'reset'  - Restart from scratch (clear all previous data)
// 2. 'resume' - Resume from where left off (preserve all answers)
// These modes are NON-NEGOTIABLE. No other behavior is permitted.
// ============================================================================
app.post('/api/admin/reassign/:assignmentId', requireAdmin, async (req, res) => {
  const { assignmentId } = req.params;
  let { mode = 'reset' } = req.body; // 'resume' or 'reset', default to reset for safety

  // CONSTITUTION ENFORCEMENT: Validate mode
  try {
    mode = validateReassignmentMode(mode);
  } catch (constitutionError) {
    console.error('[CONSTITUTION VIOLATION]', constitutionError.message);
    return res.status(400).json({ 
      error: 'CONSTITUTION_VIOLATION',
      details: constitutionError.message,
      allowed_modes: ALLOWED_REASSIGNMENT_MODES
    });
  }

  logConstitutionEnforcement('REASSIGNMENT', `Processing reassignment with mode '${mode}' for assignment ${assignmentId}`);

  try {
    // Get the original assignment
    const original = await pool.query('SELECT * FROM exam_assignments WHERE id = $1', [assignmentId]);
    if (original.rows.length === 0) {
      return res.status(404).json({ error: 'Assignation non trouvée' });
    }

    const origData = original.rows[0];


    // Create new assignment
    const newAssignment = await pool.query(
      `INSERT INTO exam_assignments (candidate_id, exam_id, exam_type, assigned_by, status, resumed_from_assignment_id) 
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        origData.candidate_id, 
        origData.exam_id, 
        origData.exam_type, 
        req.session.userId, 
        'pending',
        mode === 'resume' ? assignmentId : null  // Track original assignment for resume mode
      ]
    );

    const newAssignmentId = newAssignment.rows[0].id;

    // For resume mode: copy previous answers to new assignment
    if (mode === 'resume') {
      // Get previous results/answers
      const previousResults = await pool.query(
        'SELECT answers, ai_evaluations FROM exam_results WHERE assignment_id = $1',
        [assignmentId]
      );

      if (previousResults.rows.length > 0) {
        // Copy answers to the new assignment (will be loaded when candidate starts)
        await pool.query(
          `INSERT INTO exam_results (assignment_id, answers, ai_evaluations, score, total_points, is_resumed) 
           VALUES ($1, $2, $3, 0, 0, true)`,
          [newAssignmentId, previousResults.rows[0].answers, previousResults.rows[0].ai_evaluations]
        );
      }
    }

    console.log(`[REASSIGN] Assignment ${assignmentId} -> ${newAssignmentId} (mode: ${mode})`);
    logConstitutionEnforcement('REASSIGNMENT', `✅ Successfully reassigned with mode '${mode}'`);

    res.json({ 
      message: mode === CONSTITUTION_REASSIGNMENT_MODES.RESUME 
        ? 'Examen réassigné avec reprise des réponses' 
        : 'Examen réassigné (remise à zéro)', 
      assignment: newAssignment.rows[0],
      mode,
      constitution_enforced: true,
      allowed_modes: ALLOWED_REASSIGNMENT_MODES
    });
  } catch (err) {
    console.error('Error reassigning exam:', err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ============================================================
// ENHANCED LOGOUT (WITH ATTEMPT ABORT)
// ============================================================

// Overwrite the existing logout to abort active attempts
app.post('/api/auth/logout-secure', async (req, res) => {
  try {
    // Abort any active exam attempt for this user
    if (req.session.userId) {
      await pool.query(
        `UPDATE exam_attempts SET status = 'aborted', end_time = NOW(), abort_reason = 'logout'
         WHERE user_id = $1 AND status = 'in_progress'`,
        [req.session.userId]
      );

      // Mark corresponding assignments as aborted
      await pool.query(
        `UPDATE exam_assignments SET status = 'aborted'
         WHERE id IN (
           SELECT assignment_id FROM exam_attempts 
           WHERE user_id = $1 AND abort_reason = 'logout' AND status = 'aborted'
         ) AND status = 'in_progress'`,
        [req.session.userId]
      );
    }

    req.session.destroy();
    res.json({ message: 'Déconnexion réussie' });
  } catch (err) {
    console.error('Error during secure logout:', err);
    req.session.destroy();
    res.json({ message: 'Déconnexion réussie' });
  }
});

// Health check endpoint for Docker/load balancer
app.get('/api/health', async (req, res) => {
  try {
    // Check database connection
    await pool.query('SELECT 1');
    res.json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      services: {
        database: 'connected',
        tts: TTS_URL,
        llm: {
          url: LLM_BASE_URL || 'not configured',
          provider: LLM_PROVIDER,
          model: LLM_MODEL
        }
      }
    });
  } catch (err) {
    res.status(503).json({ 
      status: 'error', 
      timestamp: new Date().toISOString(),
      error: 'Database connection failed' 
    });
  }
});

// Start server with LLM auto-detection and database migrations
async function startServer() {
  await detectLLMProvider();
  
  // Run database migrations (add columns if they don't exist)
  try {
    // Add mobile column to users table if it doesn't exist
    await pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile VARCHAR(20)
    `);
    console.log('[DB] Migrations checked/applied successfully');
  } catch (err) {
    // Column might already exist or table structure is fine
    if (!err.message.includes('already exists')) {
      console.error('[DB] Migration warning:', err.message);
    }
  }
  
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
    console.log(`TTS Service: ${TTS_URL}`);
    console.log(`LLM Service: ${LLM_BASE_URL || 'NOT AVAILABLE'} (${LLM_PROVIDER})`);
    console.log(`LLM Model: ${LLM_MODEL}`);
  });
}

startServer();
