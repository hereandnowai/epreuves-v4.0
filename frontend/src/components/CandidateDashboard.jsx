import { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  LogOut, Lock, Unlock, Play, Clock, Award, 
  CheckCircle, XCircle, Key, AlertCircle, Send, Loader,
  Eye, EyeOff, RefreshCw, Mail
} from 'lucide-react';

const CandidateDashboard = ({ user, onLogout, onStartExam }) => {
  const [exams, setExams] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [requests, setRequests] = useState([]);
  const [results, setResults] = useState([]);
  const [abortedAttempts, setAbortedAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requestingExam, setRequestingExam] = useState(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [selectedAbortedAttempt, setSelectedAbortedAttempt] = useState(null);
  const [reassignmentReason, setReassignmentReason] = useState('');
  const [reassignmentLoading, setReassignmentLoading] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ current: '', new: '', confirm: '', newEmail: '' });
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [showPasswordFields, setShowPasswordFields] = useState({ current: false, new: false, confirm: false });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [examsRes, assignmentsRes, requestsRes, resultsRes, abortedRes] = await Promise.all([
        axios.get('/api/exams', { withCredentials: true }),
        axios.get('/api/candidate/assignments', { withCredentials: true }).catch(() => ({ data: [] })),
        axios.get('/api/candidate/requests', { withCredentials: true }).catch(() => ({ data: [] })),
        axios.get('/api/candidate/results', { withCredentials: true }),
        axios.get('/api/candidate/aborted-attempts', { withCredentials: true }).catch(() => ({ data: [] }))
      ]);
      
      setExams(examsRes.data);
      setAssignments(assignmentsRes.data);
      setRequests(requestsRes.data);
      setResults(resultsRes.data);
      setAbortedAttempts(abortedRes.data);
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post('/api/auth/logout-secure', {}, { withCredentials: true });
      // Clear all local storage
      localStorage.clear();
      sessionStorage.clear();
      onLogout();
    } catch (err) {
      console.error('Logout error:', err);
      // Force logout anyway
      localStorage.clear();
      sessionStorage.clear();
      onLogout();
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    // Validate - must change at least password or email
    if (!passwordForm.new && !passwordForm.newEmail) {
      setPasswordError('Veuillez fournir un nouveau mot de passe ou email');
      return;
    }

    // If changing password, confirm must match
    if (passwordForm.new && passwordForm.new !== passwordForm.confirm) {
      setPasswordError('Les mots de passe ne correspondent pas');
      return;
    }

    try {
      const response = await axios.post('/api/auth/change-credentials', {
        currentPassword: passwordForm.current,
        newPassword: passwordForm.new || undefined,
        confirmPassword: passwordForm.confirm || undefined,
        newEmail: passwordForm.newEmail || undefined
      }, { withCredentials: true });
      
      // Check if re-login is required
      if (response.data.requiresLogin) {
        setPasswordSuccess('Identifiants modifiés. Reconnexion requise...');
        setPasswordForm({ current: '', new: '', confirm: '', newEmail: '' });
        setTimeout(() => {
          setShowPasswordModal(false);
          onLogout(); // Force re-login
        }, 2000);
      } else {
        setPasswordSuccess('Modifié avec succès');
        setPasswordForm({ current: '', new: '', confirm: '', newEmail: '' });
        setTimeout(() => {
          setShowPasswordModal(false);
          setPasswordSuccess('');
        }, 2000);
      }
    } catch (err) {
      setPasswordError(err.response?.data?.error || 'Erreur lors du changement');
    }
  };

  const handleRequestExam = async (examId) => {
    setRequestingExam(examId);
    try {
      await axios.post('/api/candidate/request-exam', { examId }, { withCredentials: true });
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la demande');
    } finally {
      setRequestingExam(null);
    }
  };

  const openReassignModal = (attempt) => {
    setSelectedAbortedAttempt(attempt);
    setReassignmentReason('');
    setShowReassignModal(true);
  };

  const handleRequestReassignment = async () => {
    if (!selectedAbortedAttempt || reassignmentReason.length < 10) {
      alert('Veuillez fournir une explication détaillée (minimum 10 caractères)');
      return;
    }

    setReassignmentLoading(true);
    try {
      await axios.post('/api/candidate/request-reassignment', {
        examId: selectedAbortedAttempt.exam_id,
        attemptId: selectedAbortedAttempt.id,
        explanation: reassignmentReason
      }, { withCredentials: true });
      
      setShowReassignModal(false);
      setSelectedAbortedAttempt(null);
      setReassignmentReason('');
      await fetchData();
      alert('Demande de réassignation envoyée');
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la demande');
    } finally {
      setReassignmentLoading(false);
    }
  };

  // Check if exam is assigned (pending or in_progress - can be started)
  const getAssignment = (examId) => {
    return assignments.find(a => a.exam_id === examId && (a.status === 'pending' || a.status === 'in_progress'));
  };

  // Check if exam has any assignment (even completed/aborted)
  const hasAnyAssignment = (examId) => {
    return assignments.some(a => a.exam_id === examId);
  };

  // Check if there's a pending request for this exam
  const getPendingRequest = (examId) => {
    return requests.find(r => r.exam_id === examId && r.status === 'pending');
  };

  // Get request status for this exam
  const getRequestStatus = (examId) => {
    const request = requests.find(r => r.exam_id === examId);
    return request?.status || null;
  };

  const handleStartExam = (examId) => {
    const assignment = getAssignment(examId);
    if (assignment && onStartExam) {
      onStartExam(assignment);
    }
  };

  const getExamStatus = (exam) => {
    const assignment = getAssignment(exam.id);
    const pendingRequest = getPendingRequest(exam.id);
    const requestStatus = getRequestStatus(exam.id);
    const completedAssignment = assignments.find(a => a.exam_id === exam.id && a.status === 'completed');
    const abortedAssignment = assignments.find(a => a.exam_id === exam.id && a.status === 'aborted');

    // PRIORITY: Active assignment (pending/in_progress) takes precedence over old completed/aborted
    // This ensures reassigned exams appear as ready to start
    if (assignment) {
      // Check if this is a reassigned exam (has previous completed/aborted attempts)
      const isReassigned = completedAssignment || abortedAssignment;
      return { 
        type: 'assigned', 
        label: isReassigned ? 'Réassigné' : 'Assigné', 
        color: 'emerald',
        isReassigned 
      };
    }
    if (completedAssignment) {
      return { type: 'completed', label: 'Terminé', color: 'emerald' };
    }
    if (abortedAssignment) {
      return { type: 'aborted', label: 'Annulé', color: 'red' };
    }
    if (pendingRequest) {
      return { type: 'pending', label: 'Demande en attente', color: 'amber' };
    }
    if (requestStatus === 'rejected') {
      return { type: 'rejected', label: 'Demande rejetée', color: 'red' };
    }
    return { type: 'locked', label: 'Verrouillé', color: 'slate' };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-red-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-600 to-emerald-700 rounded-xl flex items-center justify-center">
              <Award className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-800">Espace Candidat</h1>
              <p className="text-sm text-slate-500">Bienvenue, {user.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowPasswordModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all"
            >
              <Key className="w-4 h-4" />
              <span className="text-sm font-bold">Mot de passe</span>
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-xl transition-all"
            >
              <LogOut className="w-4 h-4" />
              <span className="text-sm font-bold">Déconnexion</span>
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Exams Grid */}
        <h2 className="text-2xl font-black text-slate-800 mb-6">Examens disponibles</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-10">
          {exams.map(exam => {
            const status = getExamStatus(exam);
            const assignment = getAssignment(exam.id);
            const canStart = status.type === 'assigned';
            const canRequest = status.type === 'locked' && exam.status === 'active';
            const isRequesting = requestingExam === exam.id;
            const isReassigned = status.isReassigned;
            
            return (
              <div 
                key={exam.id}
                className={`relative bg-white rounded-2xl shadow-lg overflow-hidden border-2 transition-all ${
                  canStart 
                    ? isReassigned 
                      ? 'border-blue-500 hover:shadow-xl ring-2 ring-blue-200' 
                      : 'border-emerald-500 hover:shadow-xl' 
                    : status.type === 'pending'
                      ? 'border-amber-400'
                      : status.type === 'aborted'
                        ? 'border-red-400'
                        : 'border-slate-200 opacity-75'
                }`}
              >
                {/* Reassigned Banner */}
                {isReassigned && canStart && (
                  <div className="bg-blue-600 text-white text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-2">
                    <RefreshCw className="w-3 h-3" />
                    Nouvelle tentative disponible
                  </div>
                )}

                {/* Status Badge */}
                <div className={`absolute top-4 right-4 px-3 py-1 rounded-full text-xs font-bold ${
                  isReassigned && canStart ? 'bg-blue-100 text-blue-700' :
                  status.color === 'emerald' ? 'bg-emerald-100 text-emerald-700' :
                  status.color === 'amber' ? 'bg-amber-100 text-amber-700' :
                  status.color === 'red' ? 'bg-red-100 text-red-700' :
                  'bg-slate-100 text-slate-500'
                }`}>
                  {status.label}
                </div>

                <div className="p-6">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${
                    canStart 
                      ? isReassigned 
                        ? 'bg-blue-100 text-blue-600'
                        : 'bg-emerald-100 text-emerald-600' 
                      : status.type === 'pending'
                        ? 'bg-amber-100 text-amber-600'
                        : 'bg-slate-100 text-slate-400'
                  }`}>
                    {canStart ? (isReassigned ? <RefreshCw className="w-6 h-6" /> : <Unlock className="w-6 h-6" />) : 
                     status.type === 'pending' ? <Clock className="w-6 h-6" /> :
                     <Lock className="w-6 h-6" />}
                  </div>
                  
                  <h3 className="text-xl font-black text-slate-800 mb-1">{exam.name}</h3>
                  <p className="text-sm text-slate-500 mb-4">{exam.description}</p>
                  
                  {/* Action Button */}
                  {canStart ? (
                    <button
                      onClick={() => handleStartExam(exam.id)}
                      className={`w-full flex items-center justify-center gap-2 px-4 py-3 font-bold rounded-xl transition-all ${
                        isReassigned 
                          ? 'bg-blue-600 hover:bg-blue-700 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {isReassigned ? <RefreshCw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {isReassigned ? 'Reprendre l\'examen' : 'Commencer l\'examen'}
                    </button>
                  ) : canRequest ? (
                    <button
                      onClick={() => handleRequestExam(exam.id)}
                      disabled={isRequesting}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all disabled:opacity-50"
                    >
                      {isRequesting ? (
                        <Loader className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      Demander l'accès
                    </button>
                  ) : status.type === 'pending' ? (
                    <div className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-amber-100 text-amber-700 font-bold rounded-xl">
                      <Clock className="w-4 h-4" />
                      En attente d'approbation
                    </div>
                  ) : status.type === 'completed' ? (
                    <div className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-100 text-emerald-700 font-bold rounded-xl">
                      <CheckCircle className="w-4 h-4" />
                      Examen terminé
                    </div>
                  ) : status.type === 'aborted' ? (
                    <div className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-100 text-red-700 font-bold rounded-xl">
                      <XCircle className="w-4 h-4" />
                      Session annulée - Contactez l'admin
                    </div>
                  ) : (
                    <div className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-slate-100 text-slate-400 font-bold rounded-xl cursor-not-allowed">
                      <Lock className="w-4 h-4" />
                      Non disponible
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Results Section */}
        {results.length > 0 && (
          <>
            <h2 className="text-2xl font-black text-slate-800 mb-6">Mes résultats publiés</h2>
            <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Examen</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Score</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.map((r, idx) => (
                    <tr key={idx}>
                      <td className="px-6 py-4 font-bold text-slate-800">
                        {assignments.find(a => a.id === r.assignment_id)?.exam_name || 'DELF B1'}
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xl font-black text-emerald-600">{r.score}</span>
                        <span className="text-slate-400">/{r.total_points}</span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {new Date(r.submitted_at).toLocaleDateString('fr-FR')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-2">
              <Key className="w-5 h-5" />
              Paramètres de sécurité
            </h3>
            <form onSubmit={handleChangePassword} className="space-y-4">
              {passwordError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  <span className="text-sm">{passwordError}</span>
                </div>
              )}
              {passwordSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" />
                  <span className="text-sm">{passwordSuccess}</span>
                </div>
              )}
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2">Mot de passe actuel</label>
                <div className="relative">
                  <input
                    type={showPasswordFields.current ? 'text' : 'password'}
                    value={passwordForm.current}
                    onChange={(e) => setPasswordForm({ ...passwordForm, current: e.target.value })}
                    className="w-full px-4 py-3 pr-12 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswordFields({ ...showPasswordFields, current: !showPasswordFields.current })}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                    aria-label={showPasswordFields.current ? 'Masquer' : 'Afficher'}
                  >
                    {showPasswordFields.current ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <label className="block text-sm font-bold text-slate-600 mb-2">Nouvel email (optionnel)</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="email"
                    value={passwordForm.newEmail}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newEmail: e.target.value })}
                    className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    placeholder="nouveau@email.com"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <label className="block text-sm font-bold text-slate-600 mb-2">Nouveau mot de passe (optionnel)</label>
                <div className="relative">
                  <input
                    type={showPasswordFields.new ? 'text' : 'password'}
                    value={passwordForm.new}
                    onChange={(e) => setPasswordForm({ ...passwordForm, new: e.target.value })}
                    className="w-full px-4 py-3 pr-12 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswordFields({ ...showPasswordFields, new: !showPasswordFields.new })}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                    aria-label={showPasswordFields.new ? 'Masquer' : 'Afficher'}
                  >
                    {showPasswordFields.new ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2">Confirmer le nouveau mot de passe</label>
                <div className="relative">
                  <input
                    type={showPasswordFields.confirm ? 'text' : 'password'}
                    value={passwordForm.confirm}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })}
                    className="w-full px-4 py-3 pr-12 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswordFields({ ...showPasswordFields, confirm: !showPasswordFields.confirm })}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                    aria-label={showPasswordFields.confirm ? 'Masquer' : 'Afficher'}
                  >
                    {showPasswordFields.confirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-400">Le mot de passe doit contenir 8+ caractères, majuscule, minuscule et chiffre.</p>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowPasswordModal(false); setPasswordError(''); setPasswordForm({ current: '', new: '', confirm: '', newEmail: '' }); }}
                  className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-all"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-all"
                >
                  Modifier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Aborted Attempts Section */}
      {abortedAttempts.length > 0 && (
        <div className="fixed bottom-6 right-6 z-40">
          <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-4 shadow-xl max-w-sm">
            <h3 className="font-black text-red-800 mb-2 flex items-center gap-2">
              <XCircle className="w-5 h-5" />
              Tentatives abandonnées
            </h3>
            <div className="space-y-2">
              {abortedAttempts.slice(0, 3).map(attempt => (
                <div key={attempt.id} className="bg-white rounded-xl p-3 border border-red-200">
                  <div className="font-bold text-slate-800 text-sm">{attempt.exam_name}</div>
                  <div className="text-xs text-red-600 mb-2">Raison: {attempt.abort_reason || 'Non spécifiée'}</div>
                  <button
                    onClick={() => openReassignModal(attempt)}
                    className="w-full px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg transition-all"
                  >
                    Demander nouvelle autorisation
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Reassignment Modal */}
      {showReassignModal && selectedAbortedAttempt && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 w-full max-w-lg shadow-2xl">
            <h3 className="text-xl font-black text-slate-800 mb-2">Demande de réassignation</h3>
            <p className="text-slate-500 mb-4">
              Examen: <strong>{selectedAbortedAttempt.exam_name}</strong>
            </p>
            
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4">
              <p className="text-sm text-amber-800">
                <strong>Raison de l'abandon:</strong> {selectedAbortedAttempt.abort_reason || 'Non spécifiée'}
              </p>
              <p className="text-xs text-amber-600 mt-1">
                Date: {selectedAbortedAttempt.end_time ? new Date(selectedAbortedAttempt.end_time).toLocaleString('fr-FR') : 'N/A'}
              </p>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-bold text-slate-600 mb-2">
                Expliquez pourquoi vous demandez une nouvelle autorisation *
              </label>
              <textarea
                value={reassignmentReason}
                onChange={(e) => setReassignmentReason(e.target.value)}
                className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none resize-none h-32"
                placeholder="Décrivez les circonstances et pourquoi vous méritez une nouvelle chance..."
                required
              />
              <p className="text-xs text-slate-400 mt-1">
                Minimum 10 caractères ({reassignmentReason.length}/10)
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => { setShowReassignModal(false); setSelectedAbortedAttempt(null); }}
                className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-all"
              >
                Annuler
              </button>
              <button
                onClick={handleRequestReassignment}
                disabled={reassignmentLoading || reassignmentReason.length < 10}
                className="flex-1 px-4 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {reassignmentLoading ? (
                  <Loader className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Envoyer la demande
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CandidateDashboard;
