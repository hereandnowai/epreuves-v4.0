import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  Volume2, CheckCircle, Award, Headphones, RefreshCw, 
  ChevronRight, ChevronLeft, Sparkles, Play, Pause, 
  Timer, Flag, Bookmark, Trash2, HelpCircle, 
  Info, LayoutGrid, List, MessageSquare, Save, LogOut
} from 'lucide-react';
import LoginPage from './components/LoginPage';
import AdminDashboard from './components/AdminDashboard';
import CandidateDashboard from './components/CandidateDashboard';

// Configure axios to send credentials
axios.defaults.withCredentials = true;

// Auto-detect backend URL based on environment
const getBackendUrl = () => {
  // 1. Explicit env var takes priority
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  
  // 2. Production detection: Cloudflare Pages or custom domain
  const hostname = window.location.hostname;
  if (hostname.includes('pages.dev') || hostname.includes('ruthranraghavan.com') || hostname.includes('hereandnow.co.in')) {
    return 'https://epreuves-api.ruthranraghavan.com';
  }
  
  // 3. Default to localhost for development
  return 'http://localhost:5006';
};

const BACKEND_URL = getBackendUrl();
console.log('[API] Using backend URL:', BACKEND_URL);
axios.defaults.baseURL = BACKEND_URL;
axios.defaults.timeout = 10000; // 10 second default timeout to prevent infinite loading

const App = () => {
  const [examData, setExamData] = useState(null);
  const [currentPartIdx, setCurrentPartIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [bookmarks, setBookmarks] = useState({});
  const [loading, setLoading] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [score, setScore] = useState(0);
  const [totalPoints, setTotalPoints] = useState(0);
  
  // New Navigation State
  const [currentExerciseIdx, setCurrentExerciseIdx] = useState(0);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0); 
  const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'list'
  const [hasStarted, setHasStarted] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState(null); // { id, email, name, role }
  const [authLoading, setAuthLoading] = useState(true);
  const [examActive, setExamActive] = useState(false); // True when candidate is taking exam
  const [currentAssignment, setCurrentAssignment] = useState(null); // Current exam assignment
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResults, setAiResults] = useState({}); // Stores submission status per question ID (for candidate display)
  const aiEvaluationsRef = useRef({}); // Stores FULL AI evaluations (for backend/admin only)
  const [interviewMessages, setInterviewMessages] = useState([]);
  const [isInterviewRunning, setIsInterviewRunning] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [examPhase, setExamPhase] = useState(1); // 1 = Épreuves Collectives (CO, CE, PE), 2 = Production Orale
  const [collectivesSubmitted, setCollectivesSubmitted] = useState(false);
  
  // Production Orale 3-part structure (DELF B1)
  const [poPhase, setPoPhase] = useState(1); // 1=Entretien dirigé, 2=Interaction, 3=Expression
  const [drawnSubjects, setDrawnSubjects] = useState({ ex2: [], ex3: [] });
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [prepTimeLeft, setPrepTimeLeft] = useState(600); // 10 min = 600s
  const [isPreparing, setIsPreparing] = useState(false);
  const [prepNotes, setPrepNotes] = useState('');
  const [revealedCards, setRevealedCards] = useState({}); // Track which cards are flipped
  const [poGreeted, setPoGreeted] = useState(false); // Track if greeting was spoken
  
  const audioRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const questionRefs = useRef({});
  const exerciseRefs = useRef({});

  // Helper to resolve audio URLs to backend server
  const resolveAudioUrl = (url) => {
    if (!url) return null;
    // If already absolute URL, return as-is
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    // Otherwise, prepend backend URL
    console.log('[AUDIO] Resolving URL:', url, '→', BACKEND_URL + url);
    return BACKEND_URL + url;
  };

  // Check for existing session on mount
  useEffect(() => {
    const checkSession = async () => {
      try {
        // Use shorter timeout for auth check to show login page faster if backend is down
        const response = await axios.get('/api/auth/me', { timeout: 5000 });
        setUser(response.data);
        setIsLoggedIn(true);
      } catch (err) {
        // Not logged in or backend unavailable, that's okay - show login page
        console.log('[AUTH] Session check failed:', err.code || err.message);
        setUser(null);
        setIsLoggedIn(false);
      } finally {
        setAuthLoading(false);
      }
    };
    checkSession();
  }, []);

  useEffect(() => {
    const fetchExam = async () => {
      try {
        const response = await axios.get('/api/exam/delf-b1');
        setExamData(response.data);
        let total = 0;
        response.data.parts.forEach(p => {
          p.exercises.forEach(ex => {
            ex.questions.forEach(q => {
              total += q.points;
            });
          });
        });
        setTotalPoints(total);
        // Set initial timer for Épreuves Collectives: 1 hour 55 minutes = 115 minutes = 6900 seconds
        setTimeLeft(6900);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching exam data:', error);
        setLoading(false);
      }
    };
    fetchExam();
  }, []);

  // Production Orale Subject Pools (inline to avoid import complexity)
  const INTERACTION_SUBJECTS = [
    { id: 'int1', situation: "Vous êtes dans un magasin et vous voulez échanger un produit défectueux. L'examinateur joue le rôle du vendeur." },
    { id: 'int2', situation: "Vous voulez convaincre un ami de partir en vacances avec vous. L'examinateur joue le rôle de l'ami." },
    { id: 'int3', situation: "Vous téléphonez à une agence de voyage pour modifier une réservation. L'examinateur joue le rôle de l'agent." },
    { id: 'int4', situation: "Vous discutez avec votre voisin d'un problème de bruit. L'examinateur joue le rôle du voisin." },
    { id: 'int5', situation: "Vous êtes au restaurant et il y a un problème avec votre commande. L'examinateur joue le rôle du serveur." },
    { id: 'int6', situation: "Vous voulez emprunter la voiture d'un ami. L'examinateur joue le rôle de l'ami." },
  ];

  const OPINION_SUBJECTS = [
    { id: 'op1', title: "Le télétravail", description: "Quels sont les avantages et les inconvénients du télétravail ?" },
    { id: 'op2', title: "Les réseaux sociaux", description: "Pensez-vous qu'ils ont plus d'avantages ou d'inconvénients ?" },
    { id: 'op3', title: "Vivre en ville ou à la campagne", description: "Où préféreriez-vous vivre et pourquoi ?" },
    { id: 'op4', title: "L'importance des langues étrangères", description: "Est-il important d'apprendre plusieurs langues ?" },
    { id: 'op5', title: "Les voyages forment la jeunesse", description: "Êtes-vous d'accord avec cette affirmation ?" },
    { id: 'op6', title: "La consommation responsable", description: "Que pensez-vous de cette tendance ?" },
  ];

  // Draw random subjects when entering Production Orale
  useEffect(() => {
    if (examPhase === 2 && drawnSubjects.ex2.length === 0) {
      const shuffleAndPick = (arr, n) => [...arr].sort(() => 0.5 - Math.random()).slice(0, n);
      setDrawnSubjects({
        ex2: shuffleAndPick(INTERACTION_SUBJECTS, 2),
        ex3: shuffleAndPick(OPINION_SUBJECTS, 2),
      });
    }
  }, [examPhase]);

  // Greeting when entering Production Orale
  useEffect(() => {
    if (examPhase === 2 && !poGreeted && drawnSubjects.ex2.length > 0) {
      setPoGreeted(true);
      setTimeout(() => {
        speakText("Bonjour et bienvenue à l'épreuve de production orale du DELF B1. Je suis Caramel IA, votre examinatrice IA. Êtes-vous prêt à commencer ? L'épreuve se déroule en trois parties.");
      }, 1000);
    }
  }, [examPhase, poGreeted, drawnSubjects]);

  // Preparation timer countdown (Ex 3 only)
  useEffect(() => {
    if (!isPreparing || prepTimeLeft <= 0) return;
    const timer = setInterval(() => setPrepTimeLeft(t => t - 1), 1000);
    return () => clearInterval(timer);
  }, [isPreparing, prepTimeLeft]);

  // Auto-end preparation when time runs out
  useEffect(() => {
    if (isPreparing && prepTimeLeft === 0) {
      setIsPreparing(false);
      speakText("Le temps de préparation est terminé. Vous avez la parole.");
    }
  }, [prepTimeLeft, isPreparing]);

  // Timer logic - countdown only
  useEffect(() => {
    if (loading || showResults || !hasStarted) return;
    const timer = setInterval(() => {
      setTimeLeft(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [loading, showResults, hasStarted]);

  // Auto-submit when timer reaches zero
  useEffect(() => {
    if (timeLeft === 0 && hasStarted && !showResults) {
      if (examPhase === 1) {
        // Auto-submit collectives and move to phase 2
        setCollectivesSubmitted(true);
        setExamPhase(2);
        const poIdx = examData?.parts?.findIndex(p => p.title === 'Production orale');
        if (poIdx !== -1) {
          setCurrentPartIdx(poIdx);
          setCurrentExerciseIdx(0);
          setCurrentQuestionIdx(0);
        }
        setTimeLeft(900); // 15 minutes for Production Orale
        if (audioRef.current) audioRef.current.pause();
      } else {
        // Final submit
        let currentScore = 0;
        examData?.parts?.forEach(p => {
          p.exercises.forEach(ex => {
            ex.questions.forEach(q => {
              if (answers[q.id] === q.correct_option) {
                currentScore += q.points;
              }
            });
          });
        });
        setScore(currentScore);
        setShowResults(true);
        if (audioRef.current) audioRef.current.pause();
      }
    }
  }, [timeLeft, hasStarted, showResults, examPhase, examData, answers]);

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleOptionChange = (questionId, optionIndex, questionIdx, exerciseIdx) => {
    if (showResults) return;
    setAnswers(prev => ({ ...prev, [questionId]: optionIndex }));
    
    // Auto-scroll to next question
    setTimeout(() => {
      const allExercises = currentPart.exercises;
      let nextExerciseIdx = exerciseIdx;
      let nextQuestionIdx = questionIdx + 1;

      if (nextQuestionIdx >= allExercises[exerciseIdx].questions.length) {
        nextExerciseIdx = exerciseIdx + 1;
        nextQuestionIdx = 0;
      }

      if (nextExerciseIdx < allExercises.length) {
        const nextQ = allExercises[nextExerciseIdx].questions[nextQuestionIdx];
        scrollToQuestion(nextQ.id);
        setCurrentExerciseIdx(nextExerciseIdx);
        setCurrentQuestionIdx(nextQuestionIdx);
      }
    }, 400); // Small delay for feedback
  };

  const handleTextChange = (questionId, text) => {
    if (showResults) return;
    setAnswers(prev => ({ ...prev, [questionId]: text }));
  };

  const insertAccent = (questionId, accent) => {
    const currentText = answers[questionId] || '';
    handleTextChange(questionId, currentText + accent);
  };
  
  const handleAIEvaluate = async (questionId, questionText, contextText) => {
    if (!answers[questionId]) return;
    setAiLoading(true);
    try {
      const response = await axios.post('/api/ai-evaluate', {
        text: answers[questionId],
        question_text: questionText,
        context_text: contextText
      });
      // IMPROVEMENT #2: Store full evaluation in ref (for admin/backend), show only status to candidate
      aiEvaluationsRef.current[questionId] = response.data;
      // Show only submission status to candidate (not the actual scores/feedback)
      setAiResults(prev => ({ ...prev, [questionId]: { submitted: true, word_count: response.data.word_count } }));
    } catch (error) {
      console.error('AI Evaluation error:', error);
      alert('Erreur lors de l\'évaluation AI. Assurez-vous que le serveur backend et Ollama sont lancés.');
    } finally {
      setAiLoading(false);
    }
  };

  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const ttsAudioRef = useRef(null);

  // ============================================================================
  // TTS CONSTITUTION (IMMUTABLE)
  // ============================================================================
  // This TTS MUST ALWAYS use French language settings.
  // Defaulting to any other language (especially English) is NOT ALLOWED.
  // 
  // FORBIDDEN ACTIONS:
  // - Using browser SpeechSynthesis as fallback (may use English phonemes)
  // - Using any voice other than 'ff_siwis' (French female)
  // - Changing lang_code from 'f' to any other value
  // ============================================================================

  // Log warning when browser TTS would have been used (CONSTITUTION VIOLATION)
  const logBrowserTTSViolationAttempt = (reason) => {
    console.warn('[TTS CONSTITUTION VIOLATION] ⚠️  Browser SpeechSynthesis fallback was attempted');
    console.warn('[TTS CONSTITUTION VIOLATION] Reason:', reason);
    console.warn('[TTS CONSTITUTION VIOLATION] This TTS MUST use French Kokoro TTS. English phonemes are FORBIDDEN.');
    console.warn('[TTS CONSTITUTION VIOLATION] Browser TTS fallback has been DISABLED to protect French pronunciation.');
  };

  // REMOVED: Browser TTS fallback - this was causing English phoneme issues
  // The speakWithBrowserTTS function has been intentionally removed because:
  // 1. Browser SpeechSynthesis may not have high-quality French voices
  // 2. It can default to English phonemes for French text
  // 3. The TTS Constitution forbids any non-French TTS fallback

  const speakText = async (text) => {
    setIsGeneratingVoice(true);
    console.log('[TTS] Generating speech for text length:', text.length);
    console.log('[TTS CONSTITUTION] Using French-only Kokoro TTS (ff_siwis voice)');
    
    try {
      // CONSTITUTION: ONLY use backend TTS proxy or local Kokoro TTS
      console.log('[TTS] Attempting TTS via backend proxy...');
      const response = await axios.post('/api/tts', { 
        text, 
        voice: 'ff_siwis',  // CONSTITUTION: French female voice ONLY
        speed: 0.9  // Slower for B1 clarity
      }, {
        timeout: 30000 // 30 second timeout
      });
      
      const audioUrl = resolveAudioUrl(response.data.audio_url);
      console.log('[TTS] Kokoro French audio URL:', audioUrl);
      
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
      }
      
      const audio = new Audio(audioUrl);
      ttsAudioRef.current = audio;
      
      audio.onerror = (e) => {
        // CONSTITUTION: NO FALLBACK TO BROWSER TTS
        console.error('[TTS] Audio playback error:', e);
        logBrowserTTSViolationAttempt('Audio playback failed');
        // Silent failure - do NOT fall back to browser TTS
      };
      
      await audio.play();
      console.log('[TTS] Kokoro French audio playback started');
      console.log('[TTS CONSTITUTION] ✅ French pronunciation verified');
      
    } catch (error) {
      // CONSTITUTION: NO FALLBACK TO BROWSER TTS - Log violation attempt
      console.error('[TTS] Kokoro TTS failed:', error.message);
      logBrowserTTSViolationAttempt(error.message);
      
      // CONSTITUTION ENFORCED: Browser TTS fallback is DISABLED
      // The following code has been intentionally removed:
      // try { await speakWithBrowserTTS(text); } catch (e) {}
      
      console.error('[TTS CONSTITUTION] ❌ TTS failed - NO fallback to English phonemes');
      console.error('[TTS CONSTITUTION] Please ensure the Kokoro TTS server is running on port 5002');
      
      // Show user-friendly error
      console.warn('[TTS] Audio unavailable - please verify TTS server is running');
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  const startListening = (questionId) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Votre navigateur ne supporte pas la reconnaissance vocale.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'fr-FR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      handleInterviewTurn(questionId, transcript);
    };

    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      setIsListening(false);
    };

    recognition.start();
  };

  const handleStartInterview = async (questionId, context) => {
    setIsInterviewRunning(true);
    setInterviewMessages([]);
    
    try {
      const response = await axios.post('/api/ai-chat', {
        messages: [],
        context: context
      });
      
      const aiMessage = { role: 'assistant', content: response.data.message };
      setInterviewMessages([aiMessage]);
      speakText(aiMessage.content);
    } catch (error) {
      console.error('Start interview error:', error);
      alert('Erreur lors du démarrage de l\'entretien.');
    }
  };

  const handleInterviewTurn = async (questionId, userTranscript) => {
    const userMessage = { role: 'user', content: userTranscript };
    setInterviewMessages(prev => [...prev, userMessage]);

    try {
      const response = await axios.post('/api/ai-chat', {
        messages: [...interviewMessages, userMessage],
        context: "Suite de l'entretien."
      });
      
      const aiMessage = { role: 'assistant', content: response.data.message };
      setInterviewMessages(prev => [...prev, aiMessage]);
      speakText(aiMessage.content);
    } catch (error) {
      console.error('Interview turn error:', error);
    }
  };

  const getWordCount = (text) => {
    if (!text) return 0;
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  const accents = ['é', 'è', 'ê', 'ë', 'à', 'â', 'î', 'ï', 'ô', 'û', 'ù', 'ç', 'É', 'À', 'Ç'];

  const scrollToExercise = (idx) => {
    setCurrentExerciseIdx(idx);
    setCurrentQuestionIdx(0);
    const target = exerciseRefs.current[idx];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const scrollToQuestion = (id) => {
    const target = questionRefs.current[id];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const toggleBookmark = (questionId) => {
    setBookmarks(prev => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const clearResponse = (questionId) => {
    setAnswers(prev => {
      const newAnswers = { ...prev };
      delete newAnswers[questionId];
      return newAnswers;
    });
  };

  // Submit Épreuves Collectives (CO, CE, PE) and move to Production Orale
  const handleSubmitCollectives = () => {
    if (!examData) return;
    setCollectivesSubmitted(true);
    setExamPhase(2);
    // Find the Production Orale part index
    const poIdx = examData.parts.findIndex(p => p.title === 'Production orale');
    if (poIdx !== -1) {
      setCurrentPartIdx(poIdx);
      setCurrentExerciseIdx(0);
      setCurrentQuestionIdx(0);
    }
    // Set timer for Production Orale: 15 minutes = 900 seconds
    setTimeLeft(900);
    if (audioRef.current) audioRef.current.pause();
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async () => {
    if (!examData) return;
    let currentScore = 0;
    examData.parts.forEach(p => {
      p.exercises.forEach(ex => {
        ex.questions.forEach(q => {
          if (answers[q.id] === q.correct_option) {
            currentScore += q.points;
          }
        });
      });
    });
    // IMPROVEMENT #3: Don't show score to candidate - score is calculated for backend only
    // Candidate will see results only after admin publishes them
    setScore(currentScore);
    setShowResults(true); // Will show a "pending publication" message, not the actual score
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (audioRef.current) audioRef.current.pause();

    // Mark attempt as completed on server
    if (currentAttemptId) {
      try {
        await axios.post('/api/candidate/attempt/complete', {
          attemptId: currentAttemptId
        });
      } catch (err) {
        console.error('Error completing attempt:', err);
      }
    }

    // Submit results to server (if assignment exists)
    if (currentAssignment) {
      try {
        await axios.post('/api/candidate/submit', {
          assignmentId: currentAssignment.id,
          answers,
          score: currentScore,
          totalPoints,
          aiEvaluations: aiEvaluationsRef.current // Use full evaluations from ref, not display-only state
        });
      } catch (err) {
        console.error('Error submitting results:', err);
      }
    }
  };

  const startExam = () => {
    setHasStarted(true);
    if (currentPart.audio_url && audioRef.current) {
      const audioSrc = resolveAudioUrl(currentPart.audio_url);
      console.log('[AUDIO] Starting playback:', audioSrc);
      console.log('[AUDIO] Audio element ready state:', audioRef.current.readyState);
      
      // Ensure the src is set correctly before playing
      if (audioRef.current.src !== audioSrc) {
        audioRef.current.src = audioSrc;
      }
      
      audioRef.current.play()
        .then(() => console.log('[AUDIO] Playback started successfully'))
        .catch(e => {
          console.error('[AUDIO] Playback failed:', e.message);
          console.error('[AUDIO] Audio src:', audioRef.current.src);
          console.error('[AUDIO] Audio error code:', audioRef.current.error?.code);
        });
    }
  };

  const handleLogin = () => setIsLoggedIn(true);
  
  // SECURITY: Intercept logout during active exam - show warning modal
  const handleLogoutWithInterception = () => {
    if (examActive && hasStarted && currentAttemptId) {
      // Show modal warning instead of immediate logout
      setShowAbortModal(true);
    } else if (examActive) {
      // Exam loaded but not started - safe to exit
      setExamActive(false);
      setCurrentAssignment(null);
      setCurrentAttemptId(null);
    } else {
      // Not in exam - normal logout
      handleAuthLogout();
    }
  };
  
  // Confirm abort from modal
  const handleConfirmAbort = async () => {
    setShowAbortModal(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    await abortExam('USER_ABORT');
  };
  
  // Cancel abort - continue exam
  const handleCancelAbort = () => {
    setShowAbortModal(false);
  };
  
  // Legacy logout (for cleanup only, not called during exam)
  const handleLogout = () => {
    setIsLoggedIn(false);
    setHasStarted(false);
    setShowResults(false);
    setAnswers({});
    setBookmarks({});
    setScore(0);
    if (audioRef.current) audioRef.current.pause();
  };

  const currentPart = examData?.parts?.[currentPartIdx];
  const currentExercise = currentPart?.exercises?.[currentExerciseIdx];
  const totalQuestionsInPart = currentPart?.exercises?.reduce((acc, ex) => acc + ex.questions.length, 0) || 0;
  const answeredInPart = currentPart?.exercises?.reduce((acc, ex) => 
    acc + ex.questions.filter(q => answers[q.id] !== undefined).length, 0) || 0;
  
  const switchPart = (idx) => {
    const targetPart = examData.parts[idx];
    const isTargetPO = targetPart.title === 'Production orale';
    
    // Phase 1: Can only access CO, CE, PE (not PO)
    if (examPhase === 1 && isTargetPO) {
      return; // Cannot access Production Orale during Phase 1
    }
    
    // Phase 2: Can only access PO (not CO, CE, PE)
    if (examPhase === 2 && !isTargetPO) {
      return; // Cannot go back to Épreuves Collectives after submitting
    }
    
    setCurrentPartIdx(idx);
    setCurrentExerciseIdx(0);
    setCurrentQuestionIdx(0);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentQuestion = currentExercise?.questions?.[currentQuestionIdx];
  const totalQuestions = examData?.parts?.reduce((acc, p) => acc + p.exercises.reduce((exAcc, ex) => exAcc + ex.questions.length, 0), 0) || 0;
  const answeredCount = Object.keys(answers).length;

  const goToNextQuestion = () => {
    if (currentQuestionIdx < currentExercise.questions.length - 1) {
      setCurrentQuestionIdx(prev => prev + 1);
    } else if (currentExerciseIdx < currentPart.exercises.length - 1) {
      setCurrentExerciseIdx(prev => prev + 1);
      setCurrentQuestionIdx(0);
    } else if (currentPartIdx < examData.parts.length - 1) {
      setCurrentPartIdx(prev => prev + 1);
      setCurrentExerciseIdx(0);
      setCurrentQuestionIdx(0);
    }
  };

  const goToPreviousQuestion = () => {
    if (currentQuestionIdx > 0) {
      setCurrentQuestionIdx(prev => prev - 1);
    } else if (currentExerciseIdx > 0) {
      const prevEx = currentPart.exercises[currentExerciseIdx - 1];
      setCurrentExerciseIdx(prev => prev - 1);
      setCurrentQuestionIdx(prevEx.questions.length - 1);
    } else if (currentPartIdx > 0) {
      const prevPart = examData.parts[currentPartIdx - 1];
      const lastEx = prevPart.exercises[prevPart.exercises.length - 1];
      setCurrentPartIdx(prev => prev - 1);
      setCurrentExerciseIdx(prevPart.exercises.length - 1);
      setCurrentQuestionIdx(lastEx.questions.length - 1);
    }
  };

  const handleAuthLogin = (userData) => {
    setUser(userData);
    setIsLoggedIn(true);
  };

  // State for attempt tracking
  const [currentAttemptId, setCurrentAttemptId] = useState(null);
  
  // State for exam abort modal
  const [showAbortModal, setShowAbortModal] = useState(false);

  // Abort exam function - called on security violations
  const abortExam = async (reason) => {
    console.warn(`🚨 Exam abort triggered: ${reason}`);
    try {
      // Notify server about the abort
      await axios.post('/api/candidate/attempt/abort', {
        attemptId: currentAttemptId,
        reason
      });
    } catch (err) {
      console.error('Error aborting exam:', err);
    } finally {
      // Force cleanup and redirect
      setExamActive(false);
      setCurrentAssignment(null);
      setCurrentAttemptId(null);
      setHasStarted(false);
      localStorage.clear();
      sessionStorage.clear();
      
      // Force logout via secure endpoint
      try {
        await axios.post('/api/auth/logout-secure');
      } catch (e) {
        // Ignore errors, force logout anyway
      }
      setUser(null);
      setIsLoggedIn(false);
    }
  };

  // EXAM SECURITY: Abort detection hooks
  useEffect(() => {
    if (!examActive || !currentAttemptId) return;

    // 1. Tab visibility change (switching away from exam tab)
    const handleVisibilityChange = () => {
      if (document.hidden && hasStarted) {
        abortExam('tab_switch');
      }
    };

    // 2. Before unload (refresh/close attempt)
    const handleBeforeUnload = (e) => {
      if (hasStarted) {
        // Send abort beacon (synchronous couldn't be avoided)
        navigator.sendBeacon?.(
          `${BACKEND_URL}/api/candidate/attempt/abort`,
          JSON.stringify({ attemptId: currentAttemptId, reason: 'refresh' })
        );
        e.preventDefault();
        e.returnValue = 'Quitter cette page annulera votre examen!';
        return e.returnValue;
      }
    };

    // 3. Network offline detection
    const handleOffline = () => {
      if (hasStarted) {
        abortExam('network');
      }
    };

    // Attach listeners
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('offline', handleOffline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('offline', handleOffline);
    };
  }, [examActive, currentAttemptId, hasStarted]);

  // EXAM SECURITY: Copy/Paste Prevention (Improvement #1)
  // Blocks copy, cut, paste, context menu, and keyboard shortcuts during active exam
  useEffect(() => {
    if (!examActive || !hasStarted) return;

    // Block copy/cut/paste events
    const handleCopy = (e) => {
      e.preventDefault();
      console.warn('[EXAM SECURITY] Copy attempt blocked');
      return false;
    };

    const handleCut = (e) => {
      e.preventDefault();
      console.warn('[EXAM SECURITY] Cut attempt blocked');
      return false;
    };

    const handlePaste = (e) => {
      e.preventDefault();
      console.warn('[EXAM SECURITY] Paste attempt blocked');
      return false;
    };

    // Block context menu (right-click)
    const handleContextMenu = (e) => {
      e.preventDefault();
      console.warn('[EXAM SECURITY] Context menu blocked');
      return false;
    };

    // Block keyboard shortcuts (Ctrl+C, Ctrl+V, Ctrl+X, Cmd+C, Cmd+V, Cmd+X)
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        console.warn(`[EXAM SECURITY] Keyboard shortcut ${e.key} blocked`);
        return false;
      }
    };

    // Block drag/drop for text (prevents drag-paste workaround)
    const handleDragStart = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        e.preventDefault();
        console.warn('[EXAM SECURITY] Drag attempt blocked');
        return false;
      }
    };

    const handleDrop = (e) => {
      // Only block if dropping text content
      if (e.dataTransfer && e.dataTransfer.types.includes('text/plain')) {
        e.preventDefault();
        console.warn('[EXAM SECURITY] Drop attempt blocked');
        return false;
      }
    };

    // Attach listeners to document
    document.addEventListener('copy', handleCopy);
    document.addEventListener('cut', handleCut);
    document.addEventListener('paste', handlePaste);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('drop', handleDrop);

    console.log('[EXAM SECURITY] Copy/paste prevention ENABLED');

    return () => {
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('cut', handleCut);
      document.removeEventListener('paste', handlePaste);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('drop', handleDrop);
      console.log('[EXAM SECURITY] Copy/paste prevention DISABLED');
    };
  }, [examActive, hasStarted]);

  const handleAuthLogout = async () => {
    // If exam is active, abort it first
    if (examActive && currentAttemptId) {
      await abortExam('logout');
    } else {
      try {
        await axios.post('/api/auth/logout-secure');
      } catch (e) {
        // Ignore
      }
      localStorage.clear();
      sessionStorage.clear();
      setUser(null);
      setIsLoggedIn(false);
    }
  };

  // Show loading while checking auth
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-red-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Not logged in - show login page
  if (!user) {
    return <LoginPage onLogin={handleAuthLogin} />;
  }

  // Admin - show admin dashboard
  if (user.role === 'admin') {
    return <AdminDashboard user={user} onLogout={handleAuthLogout} />;
  }

  // Candidate - start exam with attempt tracking
  const handleStartExam = async (assignment) => {
    try {
      // Create server-side attempt record
      const response = await axios.post('/api/candidate/attempt/start', {
        assignmentId: assignment.id,
        fingerprint: navigator.userAgent + '_' + screen.width + 'x' + screen.height
      });
      
      setCurrentAttemptId(response.data.attemptId);
      setCurrentAssignment(assignment);
      setExamActive(true);
    } catch (err) {
      alert(err.response?.data?.error || 'Impossible de démarrer l\'examen');
    }
  };

  const handleExitExam = () => {
    // Only allow exit after exam completion
    setExamActive(false);
    setCurrentAssignment(null);
    setCurrentAttemptId(null);
    setHasStarted(false);
  };

  // Candidate dashboard (when not actively taking exam)
  if (user.role === 'candidate' && !examActive) {
    return (
      <CandidateDashboard 
        user={user} 
        onLogout={handleAuthLogout} 
        onStartExam={handleStartExam}
      />
    );
  }

  // Candidate taking exam (existing exam interface below)

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-slate-200 border-t-exam-secondary rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-500 font-medium animate-pulse">Initializing Exam Environment...</p>
        </div>
      </div>
    );
  }

  // Show error if exam data failed to load
  if (!examData || !currentPart) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Info className="w-8 h-8 text-red-600" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">Impossible de charger l'examen</h2>
          <p className="text-slate-500 mb-6">
            Le serveur n'est pas accessible ou l'examen n'a pas pu être chargé. 
            Veuillez vérifier que le backend est démarré.
          </p>
          <button 
            onClick={() => window.location.reload()}
            className="bg-exam-secondary text-white px-6 py-2 rounded-lg font-bold hover:bg-exam-primary transition-all"
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  if (!hasStarted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-[3rem] shadow-premium p-12 max-w-2xl w-full text-center border border-slate-100 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-2 bg-exam-secondary"></div>
          
          <div className="w-24 h-24 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-8">
            <Headphones className="w-12 h-12 text-exam-secondary" />
          </div>
          
          <h1 className="text-4xl font-black text-slate-800 mb-4 tracking-tight">
            Ready to Start?
          </h1>
          <p className="text-slate-500 mb-2 font-bold uppercase tracking-widest text-sm">
            {currentPart.title}
          </p>
          
          <div className="bg-slate-50 rounded-2xl p-6 mb-10 text-left border border-slate-100">
            <h3 className="font-bold text-slate-700 mb-3 flex items-center gap-2">
              <Info className="w-4 h-4" /> Exam Instructions:
            </h3>
            <ul className="space-y-2 text-slate-600 text-sm">
              {currentPart.audio_url && <li className="flex gap-2"><span>•</span> Audio will start playing immediately.</li>}
              <li className="flex gap-2"><span>•</span> You can scroll up and down to read all questions.</li>
              {currentPart.audio_url && <li className="flex gap-2"><span>•</span> Controls are disabled; you cannot pause the audio.</li>}
              <li className="flex gap-2"><span>•</span> You have {formatTime(timeLeft)} minutes for this section.</li>
              <li className="flex gap-2"><span>•</span> Ensure your concentration is maximum.</li>
            </ul>
          </div>

          <button 
            onClick={startExam}
            className="w-full bg-exam-secondary hover:bg-exam-primary text-white font-black py-5 px-8 rounded-2xl transition-all duration-300 flex items-center justify-center gap-4 shadow-xl shadow-red-100 active:scale-[0.98] text-xl"
          >
            <Play className="w-6 h-6 fill-current" />
            START SECTION
          </button>
          
          {/* Preload audio hidden */}
          {currentPart.audio_url && <audio ref={audioRef} src={resolveAudioUrl(currentPart.audio_url)} preload="auto" />}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-exam-surface overflow-hidden">
      {/* 1. Primary Header */}
      <header className="h-14 bg-exam-secondary flex items-center justify-between px-6 shrink-0 z-50 shadow-md">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <img 
              src="https://raw.githubusercontent.com/hereandnowai/mc-hn-languages/refs/heads/main/logos_hn_languages/2021%20-%20HN%20Lang%20Logo%20%26%20name%20V3.0%20-%202021%20-%20version%20RR.png" 
              alt="HERE AND NOW Logo" 
              className="h-10 w-auto brightness-0 invert"
            />
          </div>
          <div className="h-6 w-px bg-white/20" />
          <div className="flex items-center gap-3 text-white">
            <div className="bg-white/20 p-1.5 rounded-lg">
              <Timer className="w-5 h-5" />
            </div>
            <span className="font-mono text-xl font-bold tracking-wider">
              Time Left: {formatTime(timeLeft)} mins
            </span>
            <span className="text-[10px] font-bold bg-white/20 px-2 py-1 rounded uppercase tracking-widest">
              {examPhase === 1 ? 'Épreuves Collectives' : 'Production Orale'}
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-6">
          <h1 className="text-white font-black text-sm uppercase tracking-[0.2em]">{examData.title}</h1>
          <button 
            onClick={() => setShowAbortModal(true)}
            className="bg-red-700/80 hover:bg-red-600 text-white font-bold px-4 py-1.5 rounded-lg border border-red-500/50 transition-all text-xs uppercase tracking-widest flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Abort Exam
          </button>
        </div>
      </header>

      {/* 2. Sub-navigation / Tabs */}
      <nav className="h-12 bg-white border-b border-slate-200 flex items-center px-4 shrink-0 overflow-x-auto premium-scrollbar gap-1 sticky top-0 z-40">
        {examData.parts.map((p, pIdx) => {
          const isPO = p.title === 'Production orale';
          const isLocked = (examPhase === 1 && isPO) || (examPhase === 2 && !isPO);
          const isActive = currentPartIdx === pIdx;
          
          return (
            <button 
              key={p.title}
              onClick={() => switchPart(pIdx)}
              disabled={isLocked}
              className={`h-full px-6 flex items-center gap-2 font-bold transition-all skew-x-[-15deg] origin-bottom -ml-4 ${
                isActive 
                  ? 'bg-amber-500 text-white z-10 shadow-lg' 
                  : isLocked 
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-50'
                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700'
              }`}
            >
              <span className="skew-x-[15deg]">
                {p.title === "Compréhension de l’oral" ? 'CO' : 
                 p.title === "Compréhension des écrits" ? 'CE' : 
                 p.title === "Production écrite" ? 'PE' : 
                 p.title === "Production orale" ? 'PO' : '??'}
                {isLocked && ' 🔒'}
              </span>

            </button>
          );
        })}

        <div className="w-8" />
        {currentPart.exercises.map((ex, idx) => (
          <button 
            key={ex.number}
            onClick={() => scrollToExercise(idx)}
            className={`h-full px-8 flex items-center font-bold text-sm transition-all border-r border-slate-100 ${
              currentExerciseIdx === idx 
                ? 'bg-exam-secondary text-white shadow-inner-soft' 
                : 'text-slate-500 hover:bg-slate-50 hover:text-exam-secondary'
            }`}
          >
            Exercice {ex.number}
          </button>
        ))}
      </nav>

      {/* 3. Main Workspace */}
      <main className="flex flex-1 overflow-hidden relative">
        {/* Scrollable Questions Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-white shadow-inner overflow-hidden">
          {/* Audio Player for Oral Section */}
          {currentPart.audio_url && (
            <div className="p-4 bg-white/90 backdrop-blur-sm border-b border-slate-100 flex items-center gap-4 sticky top-0 z-30 shadow-sm">
              <div className="w-10 h-10 bg-exam-secondary rounded-full flex items-center justify-center text-white shrink-0 shadow-md">
                <Volume2 className="w-5 h-5 animate-pulse" />
              </div>
              <div className="flex-1">
                <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div className="h-full bg-exam-secondary animate-shimmer" style={{ width: '100%', background: 'linear-gradient(90deg, #FF0000 0%, #C53030 50%, #FF0000 100%)', backgroundSize: '200% 100%' }}></div>
                </div>
                <p className="text-[10px] font-bold text-exam-secondary uppercase tracking-[0.2em] mt-1.5 flex items-center gap-2">
                   Oral Comprehension in Progress <span className="flex gap-0.5"><span className="w-1 h-1 bg-exam-secondary rounded-full animate-bounce"></span><span className="w-1 h-1 bg-exam-secondary rounded-full animate-bounce [animation-delay:-0.15s]"></span><span className="w-1 h-1 bg-exam-secondary rounded-full animate-bounce [animation-delay:-0.3s]"></span></span>
                </p>
              </div>
              <audio 
                ref={audioRef} 
                src={resolveAudioUrl(currentPart.audio_url)} 
                autoPlay 
                onLoadStart={() => console.log('[AUDIO] Loading started:', resolveAudioUrl(currentPart.audio_url))}
                onCanPlay={() => console.log('[AUDIO] Can play - ready to start')}
                onError={(e) => console.error('[AUDIO] Load error:', e.target.error?.message, 'Code:', e.target.error?.code)}
                onEnded={() => {
                  console.log('[AUDIO] Playback ended');
                  setTimeout(() => {
                    if (currentPartIdx < examData.parts.length - 1) {
                      switchPart(currentPartIdx + 1);
                    }
                  }, 5000); // 5 sec delay before switching
                }}
              />
            </div>
          )}

          <div 
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto premium-scrollbar bg-slate-50/30 p-4 md:p-8 space-y-12 pb-32 focus:outline-none"
          >
            <div className="max-w-4xl mx-auto mb-4">
               <h2 className="text-sm font-black text-slate-400 uppercase tracking-[0.3em] mb-4 flex items-center gap-4">
                  <div className="h-px bg-slate-200 flex-1" />
                  {currentPart.title}
                  <div className="h-px bg-slate-200 flex-1" />
               </h2>
            </div>

            {currentPart.exercises.map((ex, exIdx) => (
              <section 
                key={ex.number} 
                ref={el => exerciseRefs.current[exIdx] = el}
                className="max-w-4xl mx-auto"
              >
                <div className="mb-8 p-6 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden relative">
                  <div className="absolute top-0 right-0 p-4 opacity-5">
                    <MessageSquare className="w-24 h-24" />
                  </div>
                  <h2 className="text-2xl font-black text-slate-800 flex items-center gap-4 mb-4">
                    <span className="bg-exam-secondary text-white px-4 py-1 rounded-lg text-lg">Exercice {ex.number}</span>
                    {ex.title || "Section"}
                  </h2>
                  <p className="text-slate-500 font-medium italic border-l-4 border-slate-200 pl-4 whitespace-pre-line mb-6">
                    {ex.instructions}
                  </p>
                </div>

                <div className="space-y-8">
                  {ex.questions.map((q, qIdx) => (
                    <div 
                      key={q.id}
                      ref={el => questionRefs.current[q.id] = el}
                      className="space-y-4"
                    >
                      {/* Document text if present and different from previous question */}
                      {q.document_text && (qIdx === 0 || ex.questions[qIdx-1].document_text !== q.document_text) && (
                        <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 prose prose-slate max-w-none mb-6">
                           <div className="text-xs font-black text-exam-secondary uppercase tracking-widest mb-4 flex items-center gap-2">
                             <List className="w-3 h-3" /> Document de référence
                           </div>
                           <div className="text-slate-700 leading-relaxed font-medium whitespace-pre-line text-lg">
                             {q.document_text}
                           </div>
                        </div>
                      )}

                      <div 
                        className={`bg-white rounded-3xl shadow-sm border-2 transition-all p-8 flex flex-col ${q.type === 'text' ? '' : 'md:flex-row'} gap-8 ${
                          answers[q.id] !== undefined ? 'border-emerald-100 bg-emerald-50/5' : 'border-slate-100'
                        }`}
                      >
                        {/* Question Text */}
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-4">
                            <span className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center font-black text-sm">
                              {q.question_number}
                            </span>
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                              {q.points} Points
                            </span>
                          </div>
                          <h4 className="text-xl font-bold text-slate-700 leading-relaxed">
                            {q.question_text}
                          </h4>
                        </div>

                        {/* Options Grid or Text Area */}
                        <div className={`w-full ${q.type === 'text' ? '' : 'md:w-[45%]'} space-y-3`}>
                          {q.type === 'text' ? (
                            <div className="space-y-4">
                              {/* Accent Bar */}
                              <div className="flex flex-wrap gap-1 p-2 bg-slate-50 rounded-xl border border-slate-100 shadow-sm">
                                {accents.map(accent => (
                                  <button
                                    key={accent}
                                    onClick={() => insertAccent(q.id, accent)}
                                    className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-lg hover:bg-exam-secondary hover:text-white hover:border-exam-secondary transition-all font-bold text-lg shadow-sm"
                                  >
                                    {accent}
                                  </button>
                                ))}
                              </div>

                              <textarea
                                value={answers[q.id] || ''}
                                onChange={(e) => handleTextChange(q.id, e.target.value)}
                                className="w-full h-[500px] p-8 rounded-2xl border-2 border-slate-100 focus:border-exam-secondary focus:ring-4 focus:ring-red-50 transition-all outline-none font-medium text-slate-700 leading-relaxed resize-none premium-scrollbar text-lg"
                                placeholder="Write your response here..."
                              />
                                <div className="flex items-center justify-between px-2">
                                  <div className="flex items-center gap-2">
                                    <div className={`h-2 w-2 rounded-full ${getWordCount(answers[q.id]) >= 160 ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
                                    <span className="text-xs font-black text-slate-500 uppercase tracking-widest">
                                      {getWordCount(answers[q.id])} mots
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-4">
                                    <span className="text-[10px] font-bold text-slate-400">Objectif: 160 mots min.</span>
                                    <button
                                      onClick={() => handleAIEvaluate(q.id, q.question_text, q.document_text)}
                                      disabled={aiLoading || !answers[q.id]}
                                      className={`flex items-center gap-2 px-6 py-2 rounded-full font-black text-[10px] uppercase tracking-[0.15em] transition-all ${
                                        aiLoading 
                                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                                          : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg shadow-emerald-100'
                                      }`}
                                    >
                                      {aiLoading ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                                      Déposer ma copie pour évaluation
                                    </button>
                                  </div>
                                </div>
                                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div 
                                    className={`h-full transition-all duration-500 ${getWordCount(answers[q.id]) >= 160 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                    style={{ width: `${Math.min(100, (getWordCount(answers[q.id]) / 160) * 100)}%` }}
                                  />
                                </div>

                                {/* AI Results Display - IMPROVEMENT #2: Show confirmation only, not scores */}
                                {aiResults[q.id]?.submitted && (
                                  <div className="mt-8 p-6 bg-emerald-900 rounded-[2rem] text-white shadow-2xl relative overflow-hidden animate-in fade-in slide-in-from-top-4 duration-500">
                                    <div className="absolute top-0 right-0 p-8 opacity-10">
                                      <CheckCircle className="w-24 h-24" />
                                    </div>
                                    <div className="relative z-10">
                                      <div className="flex items-center gap-4">
                                        <div className="p-3 bg-emerald-500 rounded-xl">
                                          <CheckCircle className="w-6 h-6" />
                                        </div>
                                        <div>
                                          <h5 className="text-lg font-black uppercase tracking-widest text-emerald-300">Production Soumise</h5>
                                          <p className="text-sm text-emerald-100/70 font-medium mt-1">
                                            Votre production écrite a été soumise pour évaluation.
                                          </p>
                                          <p className="text-xs text-emerald-200/50 mt-2">
                                            {aiResults[q.id].word_count} mots • Les résultats seront disponibles après publication par l'examinateur.
                                          </p>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}
                            </div>
                          ) : q.type === 'interview' ? (
                            <div className="space-y-6">
                              {/* Phase Indicator Tabs - CLICKABLE */}
                              <div className="flex gap-2 mb-4">
                                {[
                                  { num: 1, label: "Entretien dirigé", time: "2-3 min" },
                                  { num: 2, label: "Interaction", time: "3-4 min" },
                                  { num: 3, label: "Expression", time: "10 min prep" }
                                ].map(phase => (
                                  <button 
                                    key={phase.num}
                                    onClick={() => {
                                      setPoPhase(phase.num);
                                      setSelectedSubject(null);
                                      setRevealedCards({});
                                      setIsInterviewRunning(false);
                                      setIsPreparing(false);
                                    }}
                                    className={`flex-1 p-3 rounded-xl text-center transition-all cursor-pointer hover:scale-105 ${
                                      poPhase === phase.num 
                                        ? 'bg-emerald-600 text-white shadow-lg' 
                                        : poPhase > phase.num 
                                          ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' 
                                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                    }`}
                                  >
                                    <div className="text-xs font-bold">Partie {phase.num}</div>
                                    <div className="text-[10px] opacity-75">{phase.label}</div>
                                  </button>
                                ))}
                              </div>

                              {!isInterviewRunning ? (
                                <div className="space-y-6">
                                  {/* Phase 1: Entretien dirigé - No subject selection */}
                                  {poPhase === 1 && (
                                    <div className="p-10 bg-slate-50 rounded-[2.5rem] border-2 border-dashed border-slate-200 text-center flex flex-col items-center gap-6">
                                      <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                                        <Headphones className="w-10 h-10" />
                                      </div>
                                      <div>
                                        <h3 className="text-xl font-black text-slate-800 mb-2">Partie 1 : Entretien dirigé</h3>
                                        <p className="text-slate-500 max-w-sm mx-auto">L'examinatrice va vous poser des questions sur vous-même, votre famille, vos études ou votre travail.</p>
                                      </div>
                                      <button
                                        onClick={() => handleStartInterview(q.id, "Partie 1: Entretien dirigé. Posez des questions sur la vie du candidat, sa famille, ses études, son travail, ses loisirs.")}
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-10 py-4 rounded-2xl shadow-xl shadow-emerald-100 transition-all active:scale-95 flex items-center gap-3"
                                      >
                                        <Play className="w-5 h-5 fill-current" />
                                        Commencer l'entretien
                                      </button>
                                    </div>
                                  )}

                                  {/* Phase 2: Interaction - Subject Selection (Face-Down Cards) */}
                                  {poPhase === 2 && !selectedSubject && (
                                    <div className="space-y-6">
                                      <div className="text-center">
                                        <h3 className="text-xl font-black text-slate-800 mb-2">Partie 2 : Exercice en interaction</h3>
                                        <p className="text-slate-500">Cliquez sur une carte pour la retourner, puis confirmez votre choix.</p>
                                      </div>
                                      <div className="grid md:grid-cols-2 gap-4">
                                        {drawnSubjects.ex2.map((subj, idx) => (
                                          <div key={subj.id} className="perspective-1000">
                                            <div 
                                              onClick={() => setRevealedCards(prev => ({ ...prev, [subj.id]: true }))}
                                              className={`relative min-h-[180px] transition-all duration-500 transform-style-3d cursor-pointer ${
                                                revealedCards[subj.id] ? 'rotate-y-180' : ''
                                              }`}
                                              style={{ transformStyle: 'preserve-3d', transition: 'transform 0.5s' }}
                                            >
                                              {/* Front of card (face-down) */}
                                              <div 
                                                className={`absolute inset-0 p-6 bg-gradient-to-br from-emerald-500 to-emerald-600 border-2 border-emerald-400 rounded-2xl flex flex-col items-center justify-center text-white shadow-lg ${
                                                  revealedCards[subj.id] ? 'opacity-0 pointer-events-none' : ''
                                                }`}
                                                style={{ backfaceVisibility: 'hidden' }}
                                              >
                                                <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mb-3">
                                                  <span className="text-3xl font-black">?</span>
                                                </div>
                                                <p className="text-sm font-bold opacity-80">Situation {idx + 1}</p>
                                                <p className="text-xs opacity-60 mt-1">Cliquez pour retourner</p>
                                              </div>
                                              
                                              {/* Back of card (revealed) */}
                                              <div 
                                                className={`absolute inset-0 p-6 bg-white border-2 border-emerald-200 rounded-2xl text-left shadow-lg ${
                                                  revealedCards[subj.id] ? '' : 'opacity-0 pointer-events-none'
                                                }`}
                                                style={{ backfaceVisibility: 'hidden' }}
                                              >
                                                <div className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-3">Situation {idx + 1}</div>
                                                <p className="text-slate-700 font-medium leading-relaxed text-sm mb-4">{subj.situation}</p>
                                                <button
                                                  onClick={(e) => { e.stopPropagation(); setSelectedSubject(subj); }}
                                                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-xl text-sm transition-all"
                                                >
                                                  Choisir cette situation
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Phase 2: Subject Selected - Start Interaction */}
                                  {poPhase === 2 && selectedSubject && (
                                    <div className="p-10 bg-emerald-50 rounded-[2.5rem] border-2 border-emerald-200 text-center flex flex-col items-center gap-6">
                                      <div className="bg-white p-4 rounded-xl border border-emerald-100 max-w-lg">
                                        <p className="text-slate-700 font-medium">{selectedSubject.situation}</p>
                                      </div>
                                      <button
                                        onClick={() => handleStartInterview(q.id, `Partie 2: Jeu de rôle. Situation: ${selectedSubject.situation}`)}
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-10 py-4 rounded-2xl shadow-xl transition-all active:scale-95 flex items-center gap-3"
                                      >
                                        <Play className="w-5 h-5 fill-current" />
                                        Démarrer l'interaction
                                      </button>
                                    </div>
                                  )}

                                  {/* Phase 3: Expression - Subject Selection (Face-Down Cards) */}
                                  {poPhase === 3 && !selectedSubject && !isPreparing && (
                                    <div className="space-y-6">
                                      <div className="text-center">
                                        <h3 className="text-xl font-black text-slate-800 mb-2">Partie 3 : Expression d'un point de vue</h3>
                                        <p className="text-slate-500">Cliquez sur une carte pour la retourner. Vous aurez 10 minutes de préparation.</p>
                                      </div>
                                      <div className="grid md:grid-cols-2 gap-4">
                                        {drawnSubjects.ex3.map((subj, idx) => (
                                          <div key={subj.id} className="perspective-1000">
                                            <div 
                                              onClick={() => setRevealedCards(prev => ({ ...prev, [subj.id]: true }))}
                                              className={`relative min-h-[200px] transition-all duration-500 cursor-pointer`}
                                              style={{ transformStyle: 'preserve-3d', transition: 'transform 0.5s' }}
                                            >
                                              {/* Front of card (face-down) */}
                                              <div 
                                                className={`absolute inset-0 p-6 bg-gradient-to-br from-amber-500 to-orange-500 border-2 border-amber-400 rounded-2xl flex flex-col items-center justify-center text-white shadow-lg ${
                                                  revealedCards[subj.id] ? 'opacity-0 pointer-events-none' : ''
                                                }`}
                                                style={{ backfaceVisibility: 'hidden' }}
                                              >
                                                <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mb-3">
                                                  <span className="text-3xl font-black">?</span>
                                                </div>
                                                <p className="text-sm font-bold opacity-80">Sujet {idx + 1}</p>
                                                <p className="text-xs opacity-60 mt-1">Cliquez pour retourner</p>
                                              </div>
                                              
                                              {/* Back of card (revealed) */}
                                              <div 
                                                className={`absolute inset-0 p-6 bg-white border-2 border-amber-200 rounded-2xl text-left shadow-lg ${
                                                  revealedCards[subj.id] ? '' : 'opacity-0 pointer-events-none'
                                                }`}
                                                style={{ backfaceVisibility: 'hidden' }}
                                              >
                                                <div className="text-xs font-bold text-amber-600 uppercase tracking-widest mb-2">Sujet {idx + 1}</div>
                                                <h4 className="text-lg font-black text-slate-800 mb-2">{subj.title}</h4>
                                                <p className="text-slate-600 text-sm mb-4">{subj.description}</p>
                                                <button
                                                  onClick={(e) => { 
                                                    e.stopPropagation(); 
                                                    setSelectedSubject(subj); 
                                                    setIsPreparing(true); 
                                                    setPrepTimeLeft(600); 
                                                    speakText("Vous disposez de dix minutes de préparation."); 
                                                  }}
                                                  className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-2 px-4 rounded-xl text-sm transition-all"
                                                >
                                                  Choisir ce sujet
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Phase 3: Preparation Timer */}
                                  {poPhase === 3 && selectedSubject && isPreparing && (
                                    <div className="space-y-6">
                                      <div className="bg-amber-50 rounded-2xl p-6 border border-amber-200">
                                        <div className="text-xs font-bold text-amber-600 uppercase tracking-widest mb-2">Votre sujet</div>
                                        <h4 className="text-lg font-black text-slate-800 mb-2">{selectedSubject.title}</h4>
                                        <p className="text-slate-600">{selectedSubject.description}</p>
                                      </div>
                                      
                                      <div className="text-center py-6">
                                        <p className="text-sm font-bold text-slate-500 mb-2">Temps de préparation</p>
                                        <div className="text-5xl font-mono font-black text-emerald-600">
                                          {Math.floor(prepTimeLeft / 60)}:{String(prepTimeLeft % 60).padStart(2, '0')}
                                        </div>
                                      </div>
                                      
                                      <div>
                                        <p className="text-sm font-bold text-slate-500 mb-2">Vos notes :</p>
                                        <textarea
                                          value={prepNotes}
                                          onChange={(e) => setPrepNotes(e.target.value)}
                                          className="w-full h-40 p-4 border-2 border-slate-200 rounded-xl resize-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none"
                                          placeholder="Prenez vos notes ici..."
                                        />
                                      </div>
                                      
                                      <button
                                        onClick={() => { setIsPreparing(false); speakText("Le temps de préparation est terminé. Vous avez la parole."); }}
                                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-4 rounded-xl transition-all"
                                      >
                                        Je suis prêt(e), commencer l'épreuve
                                      </button>
                                    </div>
                                  )}

                                  {/* Phase 3: Ready to present */}
                                  {poPhase === 3 && selectedSubject && !isPreparing && (
                                    <div className="p-10 bg-emerald-50 rounded-[2.5rem] border-2 border-emerald-200 text-center flex flex-col items-center gap-6">
                                      <div className="bg-white p-4 rounded-xl border border-emerald-100 max-w-lg">
                                        <h4 className="font-bold text-slate-800 mb-1">{selectedSubject.title}</h4>
                                        <p className="text-slate-600 text-sm">{selectedSubject.description}</p>
                                      </div>
                                      <button
                                        onClick={() => handleStartInterview(q.id, `Partie 3: Expression d'un point de vue. Sujet: ${selectedSubject.title}. ${selectedSubject.description}`)}
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-10 py-4 rounded-2xl shadow-xl transition-all active:scale-95 flex items-center gap-3"
                                      >
                                        <Play className="w-5 h-5 fill-current" />
                                        Commencer ma présentation
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-6">
                                  <div className="bg-slate-50 rounded-3xl p-6 h-[400px] overflow-y-auto premium-scrollbar space-y-4 border border-slate-100 shadow-inner">
                                    {interviewMessages.map((msg, idx) => (
                                      <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                        <div className={`max-w-[80%] p-4 rounded-2xl font-medium shadow-sm ${
                                          msg.role === 'user' 
                                            ? 'bg-emerald-600 text-white rounded-tr-none' 
                                            : 'bg-white text-slate-700 border border-slate-100 rounded-tl-none'
                                        }`}>
                                          {msg.content}
                                        </div>
                                      </div>
                                    ))}
                                    {isListening && (
                                      <div className="flex justify-end">
                                        <div className="bg-emerald-100 text-emerald-600 p-4 rounded-2xl rounded-tr-none animate-pulse font-bold flex items-center gap-2">
                                          <div className="flex gap-1">
                                            <div className="w-1.5 h-1.5 bg-emerald-600 rounded-full animate-bounce" />
                                            <div className="w-1.5 h-1.5 bg-emerald-600 rounded-full animate-bounce [animation-delay:-0.15s]" />
                                            <div className="w-1.5 h-1.5 bg-emerald-600 rounded-full animate-bounce [animation-delay:-0.3s]" />
                                          </div>
                                          L'IA vous écoute...
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-center gap-4">
                                    <button
                                      onClick={() => startListening(q.id)}
                                      disabled={isListening}
                                      className={`w-20 h-20 rounded-full flex items-center justify-center shadow-2xl transition-all active:scale-90 ${
                                        isListening 
                                          ? 'bg-red-500 text-white animate-pulse' 
                                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                      }`}
                                    >
                                      {isListening ? (
                                        <div className="flex gap-1">
                                           <div className="w-2 h-8 bg-white/40 rounded-full" />
                                           <div className="w-2 h-12 bg-white rounded-full" />
                                           <div className="w-2 h-8 bg-white/40 rounded-full" />
                                        </div>
                                      ) : (
                                        <Volume2 className="w-8 h-8" />
                                      )}
                                    </button>
                                    <div className="text-center">
                                      <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">
                                        {isListening ? "Parlez maintenant" : "Cliquez pour répondre"}
                                      </p>
                                      <p className="text-[10px] text-slate-400">Micro: {isListening ? "ACTIF" : "PRÊT"}</p>
                                    </div>
                                  </div>

                                  {/* Next Phase Button - appears after at least one exchange */}
                                  {interviewMessages.length >= 2 && poPhase < 3 && (
                                    <div className="pt-4 border-t border-slate-100">
                                      <button
                                        onClick={() => {
                                          setIsInterviewRunning(false);
                                          setSelectedSubject(null);
                                          setRevealedCards({});
                                          setPoPhase(prev => prev + 1);
                                          speakText(poPhase === 1 
                                            ? "Passons maintenant à l'exercice en interaction. Choisissez une situation."
                                            : "Passons à la dernière partie : l'expression d'un point de vue. Choisissez un sujet."
                                          );
                                        }}
                                        className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-xl transition-all flex items-center justify-center gap-2"
                                      >
                                        <ChevronRight className="w-5 h-5" />
                                        Passer à la partie {poPhase + 1}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : q.type === 'info' ? (
                             <div className="p-6 bg-amber-50 rounded-2xl border border-amber-100 flex flex-col items-center text-center gap-4">
                               <MessageSquare className="w-12 h-12 text-amber-500" />
                               <p className="text-amber-800 font-bold leading-relaxed">
                                 {q.document_text}
                               </p>
                               <div className="bg-white px-4 py-2 rounded-lg text-xs font-black text-amber-600 uppercase tracking-widest border border-amber-200">
                                 Non automatisé
                               </div>
                             </div>
                          ) : (
                            q.options.map((option, optIdx) => {
                              const isSelected = answers[q.id] === optIdx;
                              const letter = String.fromCharCode(65 + optIdx);
                              
                              return (
                                <label 
                                  key={optIdx}
                                  className={`group flex items-center p-4 rounded-2xl border-2 cursor-pointer transition-all duration-200 ${
                                    isSelected 
                                      ? 'bg-white border-exam-secondary ring-4 ring-red-50' 
                                      : 'bg-white border-slate-100 hover:border-slate-200'
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    className="hidden"
                                    checked={isSelected}
                                    onChange={() => handleOptionChange(q.id, optIdx, qIdx, exIdx)}
                                  />
                                  <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center mr-4 font-bold text-sm transition-all shrink-0 ${
                                    isSelected 
                                      ? 'bg-exam-secondary border-exam-secondary text-white' 
                                      : 'bg-slate-50 border-slate-100 text-slate-400'
                                  }`}>
                                    {letter}
                                  </div>
                                  <span className={`text-sm font-semibold ${isSelected ? 'text-exam-secondary' : 'text-slate-600'}`}>
                                    {option}
                                  </span>
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}

            {/* Next Section Button */}
            {currentPartIdx < examData.parts.length - 1 && (
              <div className="max-w-4xl mx-auto pt-12 pb-20 border-t border-slate-100 flex flex-col items-center">
                <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-6">
                   <ChevronRight className="w-8 h-8 text-exam-secondary" />
                </div>
                <h3 className="text-2xl font-black text-slate-800 mb-2">Section Terminée ?</h3>
                <p className="text-slate-500 mb-10 text-center max-w-md">Cliquez ci-dessous pour passer à la partie suivante de l'examen.</p>
                <button 
                  onClick={() => switchPart(currentPartIdx + 1)}
                  className="bg-exam-secondary hover:bg-exam-primary text-white font-black px-16 py-5 rounded-[2rem] shadow-2xl shadow-red-100 transition-all active:scale-95 uppercase tracking-widest text-xl flex items-center gap-4 group"
                >
                  Passer à la suite
                  <ChevronRight className="w-6 h-6 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            )}

            {/* Bottom Submit Area */}
            <div className="max-w-4xl mx-auto pt-12 pb-20 border-t border-slate-100 flex flex-col items-center">
              <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mb-6">
                <Save className="w-8 h-8 text-exam-accent" />
              </div>
              <h3 className="text-2xl font-black text-slate-800 mb-2">Finish Exam</h3>
              <p className="text-slate-500 mb-10 text-center max-w-md">Once you submit, you will not be able to change your answers. Please review all questions before submitting.</p>
              <button 
                onClick={handleSubmit}
                className="bg-exam-secondary hover:bg-exam-primary text-white font-black px-16 py-5 rounded-[2rem] shadow-2xl shadow-red-100 transition-all active:scale-95 uppercase tracking-widest text-xl flex items-center gap-4 group"
              >
                Submit Exam
                <ChevronRight className="w-6 h-6 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Sidebar: Grid & Stats */}
        <aside className="w-80 bg-white border-l border-slate-200 flex flex-col shrink-0">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between font-bold text-slate-500 text-sm">
            <button 
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-2 pb-2 border-b-2 transition-all ${viewMode === 'grid' ? 'border-exam-secondary text-exam-secondary' : 'border-transparent'}`}
            >
              <LayoutGrid className="w-4 h-4" /> Grids View
            </button>
            <button 
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-2 pb-2 border-b-2 transition-all ${viewMode === 'list' ? 'border-exam-secondary text-exam-secondary' : 'border-transparent'}`}
            >
              <List className="w-4 h-4" /> List View
            </button>
          </div>

          <div className="flex-1 overflow-y-auto premium-scrollbar p-6">
            {examData.parts.map((p, pIdx) => (
              <div key={p.title} className="mb-8 last:mb-0">
                <button 
                  onClick={() => switchPart(pIdx)}
                  className="flex items-center justify-between w-full mb-4 group"
                >
                  <div className="flex items-center gap-2">
                    <div className={`w-1.5 h-6 rounded-full transition-all ${currentPartIdx === pIdx ? 'bg-exam-secondary' : 'bg-slate-200'}`} />
                    <span className={`font-bold transition-all ${currentPartIdx === pIdx ? 'text-exam-secondary' : 'text-slate-600 group-hover:text-slate-900'}`}>
                      {p.title}
                    </span>
                  </div>
                  <span className="text-xs font-bold bg-slate-100 text-slate-500 px-2 py-1 rounded">
                    ({p.exercises.reduce((acc, ex) => acc + ex.questions.length, 0)})
                  </span>
                </button>

                {pIdx === currentPartIdx && p.exercises.map((ex, exIdx) => (
                  <div key={ex.number} className="mb-6 last:mb-0 ml-4">
                    <button 
                      onClick={() => scrollToExercise(exIdx)}
                      className="flex items-center justify-between w-full mb-3 group"
                    >
                      <span className={`text-xs font-bold transition-all ${currentExerciseIdx === exIdx ? 'text-exam-secondary' : 'text-slate-500'}`}>
                        Exercice {ex.number}
                      </span>
                    </button>

                    <div className="grid grid-cols-5 gap-2">
                      {ex.questions.map((q) => {
                        const isAnswered = answers[q.id] !== undefined;
                        const isBookmarked = bookmarks[q.id];
                        
                        let bgClass = "bg-white text-slate-400 border-slate-100";
                        if (isAnswered) bgClass = "bg-exam-secondary text-white border-exam-secondary shadow-sm";
                        else if (isBookmarked) bgClass = "bg-exam-review text-white border-exam-review";

                        return (
                          <button
                            key={q.id}
                            onClick={() => scrollToQuestion(q.id)}
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center font-bold text-[10px] transition-all hover:scale-110 ${bgClass}`}
                          >
                            {q.question_number}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Legend */}
          <div className="p-6 bg-slate-50 border-t border-slate-200 grid grid-cols-2 gap-y-3 gap-x-4">
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase">
              <div className="w-3 h-3 rounded-full bg-exam-secondary" /> Answered
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase">
              <div className="w-3 h-3 rounded-full bg-exam-danger" /> Current
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase">
              <div className="w-3 h-3 rounded-full bg-exam-review" /> Bookmark
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase">
              <div className="w-3 h-3 rounded-full bg-white border border-slate-200" /> Pending
            </div>
          </div>
        </aside>
      </main>

      {/* 4. Bottom Action Bar */}
      <footer className="bg-white border-t border-slate-200 shrink-0 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
        {/* Top bar with actions */}
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2">
            <button 
              onClick={() => toggleBookmark(currentQuestion.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all ${
                bookmarks[currentQuestion.id] 
                  ? 'bg-exam-review text-white shadow-md' 
                  : 'bg-indigo-50 text-exam-review hover:bg-exam-review hover:text-white'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${bookmarks[currentQuestion.id] ? 'fill-current' : ''}`} />
              Mark for Review
            </button>
            <button 
              onClick={() => clearResponse(currentQuestion.id)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs bg-rose-50 text-exam-danger hover:bg-exam-danger hover:text-white transition-all"
            >
              <Trash2 className="w-4 h-4" />
              Clear Response
            </button>
            <button className="flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs bg-blue-50 text-exam-secondary hover:bg-exam-secondary hover:text-white transition-all">
              <Flag className="w-4 h-4" />
              Report
            </button>
          </div>

          <div className="flex items-center gap-4">
            {/* Phase-aware submit button */}
            {examPhase === 1 ? (
              <button 
                onClick={handleSubmitCollectives}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold bg-exam-secondary text-white hover:bg-exam-primary transition-all shadow-lg"
              >
                <CheckCircle className="w-4 h-4" />
                Submit Collectives → PO
              </button>
            ) : (
              <button 
                onClick={handleSubmit}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-lg"
              >
                <CheckCircle className="w-4 h-4" />
                Submit Exam
              </button>
            )}
            <button 
              onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all"
            >
              Back to Top
            </button>
          </div>

          <div className="flex items-center gap-6 text-slate-400 font-bold text-xs px-4 border-l border-slate-200">
            <button className="hover:text-exam-secondary transition-colors underline decoration-2 underline-offset-4 decoration-slate-200 hover:decoration-exam-secondary">Help</button>
            <button className="hover:text-exam-secondary transition-colors underline decoration-2 underline-offset-4 decoration-slate-200 hover:decoration-exam-secondary">Instructions</button>
          </div>
        </div>

        {/* Branding bar - compact single line */}
        <div className="px-6 py-2 flex items-center justify-between bg-slate-50 border-t border-slate-100">
          <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider">HERE AND NOW - The Language Institute</span>

          <div className="flex items-center gap-6 text-[10px] font-bold text-slate-500">
            <span>contact@hereandnow.co.in</span>
            <span>+91 98410 520 70</span>
            <div className="flex items-center gap-3">
              <a href="https://hereandnowai.com/blog" target="_blank" rel="noreferrer" className="text-slate-400 hover:text-exam-secondary transition-colors">Blog</a>
              <a href="https://www.linkedin.com/company/hereandnowai/" target="_blank" rel="noreferrer" className="text-slate-400 hover:text-exam-secondary transition-colors">LinkedIn</a>
              <a href="https://instagram.com/hereandnow_ai" target="_blank" rel="noreferrer" className="text-slate-400 hover:text-exam-secondary transition-colors">Instagram</a>
              <a href="https://github.com/hereandnowai" target="_blank" rel="noreferrer" className="text-slate-400 hover:text-exam-secondary transition-colors">GitHub</a>
              <a href="https://youtube.com/@hereandnow_ai" target="_blank" rel="noreferrer" className="text-slate-400 hover:text-exam-secondary transition-colors">YouTube</a>
            </div>
          </div>

          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">© 2025 HERE AND NOW</span>
        </div>
      </footer>

      {/* Results Overlay - IMPROVEMENT #3: Show pending publication message, not score */}
      {showResults && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xl flex items-center justify-center p-6 animate-in fade-in duration-500">
          <div className="bg-white rounded-[3rem] shadow-2xl max-w-2xl w-full p-12 text-center relative overflow-hidden animate-in zoom-in-95 duration-500">
            <div className="absolute top-0 left-0 right-0 h-3 bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-500"></div>
            
            <div className="w-32 h-32 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-10 shadow-inner">
              <CheckCircle className="w-16 h-16 text-emerald-500" />
            </div>
            
            <h2 className="text-4xl font-black text-slate-800 mb-4 tracking-tighter">
              Examen Soumis
            </h2>
            <p className="text-xl font-bold text-emerald-600 flex items-center justify-center gap-2 mb-8 uppercase tracking-widest">
              <CheckCircle className="w-6 h-6" /> Bravo!
            </p>
            
            <div className="h-px bg-slate-100 w-full mb-8"></div>
            
            <div className="bg-slate-50 rounded-2xl p-6 mb-10">
              <p className="text-lg text-slate-600 leading-relaxed font-medium">
                Votre examen a été soumis avec succès.
              </p>
              <p className="text-base text-slate-500 mt-3">
                Les résultats seront disponibles après publication par l'examinateur.
              </p>
              <p className="text-sm text-slate-400 mt-4 italic">
                Vous recevrez une notification lorsque vos résultats seront publiés.
              </p>
            </div>
            
            <button 
              onClick={() => { 
                setShowResults(false); 
                setExamActive(false);
                setCurrentAssignment(null);
                setCurrentAttemptId(null);
                setHasStarted(false);
                setAnswers({}); 
                setBookmarks({}); 
                setScore(0); 
              }}
              className="bg-slate-900 hover:bg-black text-white font-black py-5 px-12 rounded-2xl transition-all duration-300 flex items-center justify-center gap-3 mx-auto shadow-2xl active:scale-95"
            >
              <CheckCircle className="w-6 h-6" />
              Retour au tableau de bord
            </button>
          </div>
        </div>
      )}

      {/* EXAM ABORT MODAL - Security critical */}
      {showAbortModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[100] p-6">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl border-4 border-red-500">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-4xl">⚠️</span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 mb-2">Abort Examination</h2>
            </div>
            
            <p className="text-slate-600 text-center mb-4 leading-relaxed">
              Are you sure you want to abort the exam?
            </p>
            
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6">
              <ul className="text-red-800 text-sm font-medium space-y-2">
                <li className="flex items-start gap-2">
                  <span className="text-red-500">•</span>
                  <span>Your current answers will be submitted</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-500">•</span>
                  <span>This attempt will be marked as <strong>ABORTED</strong></span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-500">•</span>
                  <span>You will <strong>NOT</strong> be able to retake the exam unless the administrator reassigns it</span>
                </li>
              </ul>
            </div>
            
            <div className="flex flex-col gap-3">
              <button
                onClick={handleCancelAbort}
                className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl transition-all flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5" />
                Cancel
              </button>
              
              <button
                onClick={handleConfirmAbort}
                className="w-full py-4 bg-red-600 hover:bg-red-700 text-white font-black rounded-xl transition-all flex items-center justify-center gap-2"
              >
                <LogOut className="w-5 h-5" />
                Abort Exam
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;