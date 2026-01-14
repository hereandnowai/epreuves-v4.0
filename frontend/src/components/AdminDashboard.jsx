import { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  Users, FileText, CheckCircle, Clock, XCircle, 
  LogOut, Eye, EyeOff, Send, Plus, Mail, Lock, User,
  BookOpen, ClipboardList, AlertTriangle, RefreshCw,
  Check, X, Key, AlertCircle
} from 'lucide-react';

// ============================================================================
//                         APPLICATION CONSTITUTION
// ============================================================================
// These rules are IMMUTABLE and MUST be followed by this component.
// Violating these rules is NOT permitted under any circumstances.
// ============================================================================
//
// CONSTITUTION PART 1: EXAM REASSIGNMENT MODES
// Two reassignment modes MUST be available and stable:
// 1. 'reset'  - Restart exam from scratch (no previous data)
// 2. 'resume' - Resume from where candidate left off (preserve answers)
// 
// These are NON-NEGOTIABLE. The UI MUST NEVER default to any other behavior.
// Both modes MUST be clearly presented to the admin user.
// ============================================================================
const CONSTITUTION_REASSIGNMENT_MODES = Object.freeze({
  RESET: 'reset',   // Restart from scratch - clear all previous answers
  RESUME: 'resume'  // Resume from last position - preserve all previous answers
});

const AdminDashboard = ({ user, onLogout }) => {
  const [candidates, setCandidates] = useState([]);
  const [results, setResults] = useState([]);
  const [exams, setExams] = useState([]);
  const [requests, setRequests] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [activeTab, setActiveTab] = useState('candidates');
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [selectedExamId, setSelectedExamId] = useState('delf-b1');
  const [publishImmediately, setPublishImmediately] = useState(false);
  const [newCandidate, setNewCandidate] = useState({ email: '', password: '', name: '' });
  const [showPassword, setShowPassword] = useState(false);
  // Reassignment modal state
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [reassignTarget, setReassignTarget] = useState(null); // { assignmentId, candidateName, examName }
  const [reassignMode, setReassignMode] = useState('reset'); // 'resume' or 'reset'

  // Security settings modal state
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [securityForm, setSecurityForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    newEmail: ''
  });
  const [securityError, setSecurityError] = useState('');
  const [securitySuccess, setSecuritySuccess] = useState('');
  const [showSecurityPasswords, setShowSecurityPasswords] = useState({ current: false, new: false, confirm: false });
  // IMPROVEMENT #4: State for viewing result details
  const [viewingResult, setViewingResult] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [candidatesRes, resultsRes, examsRes, requestsRes, attemptsRes] = await Promise.all([
        axios.get('/api/admin/candidates', { withCredentials: true }),
        axios.get('/api/admin/results', { withCredentials: true }),
        axios.get('/api/exams/catalog', { withCredentials: true }),
        axios.get('/api/admin/requests', { withCredentials: true }),
        axios.get('/api/admin/attempts', { withCredentials: true })
      ]);
      setCandidates(candidatesRes.data);
      setResults(resultsRes.data);
      setExams(examsRes.data);
      setRequests(requestsRes.data);
      setAttempts(attemptsRes.data);
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePublishResults = async (assignmentId) => {
    try {
      await axios.post(`/api/admin/publish/${assignmentId}`, {}, { withCredentials: true });
      fetchData();
    } catch (err) {
      console.error('Error publishing results:', err);
    }
  };

  const handleOpenAssignModal = (candidate) => {
    setSelectedCandidate(candidate);
    setSelectedExamId('delf-b1');
    setPublishImmediately(false); // IMPROVEMENT #3: Default to results hidden
    setShowAssignModal(true);
  };

  const handleAssignExam = async () => {
    if (!selectedCandidate) return;
    try {
      await axios.post('/api/admin/assign', { 
        candidateId: selectedCandidate.id,
        examId: selectedExamId,
        publishImmediately: publishImmediately // IMPROVEMENT #3: Send publish flag
      }, { withCredentials: true });
      setShowAssignModal(false);
      setSelectedCandidate(null);
      fetchData();
    } catch (err) {
      console.error('Error assigning exam:', err);
      alert(err.response?.data?.error || 'Erreur lors de l\'assignation');
    }
  };

  const handleAddCandidate = async (e) => {
    e.preventDefault();
    try {
      await axios.post('/api/admin/candidates', newCandidate, { withCredentials: true });
      setShowAddModal(false);
      setNewCandidate({ email: '', password: '', name: '' });
      fetchData();
    } catch (err) {
      alert(err.response?.data?.error || 'Erreur lors de la création');
    }
  };

  const handleApproveRequest = async (requestId) => {
    try {
      await axios.post(`/api/admin/requests/${requestId}/approve`, {}, { withCredentials: true });
      fetchData();
    } catch (err) {
      console.error('Error approving request:', err);
      alert(err.response?.data?.error || 'Erreur');
    }
  };

  const handleRejectRequest = async (requestId) => {
    try {
      await axios.post(`/api/admin/requests/${requestId}/reject`, {}, { withCredentials: true });
      fetchData();
    } catch (err) {
      console.error('Error rejecting request:', err);
    }
  };
  // Open reassign modal with candidate/exam info
  const openReassignModal = (assignmentId, candidateName, examName) => {
    setReassignTarget({ assignmentId, candidateName, examName });
    setReassignMode('reset'); // Default to reset
    setShowReassignModal(true);
  };

  // Confirm reassignment with selected mode
  const confirmReassign = async () => {
    if (!reassignTarget) return;
    
    try {
      await axios.post(
        `/api/admin/reassign/${reassignTarget.assignmentId}`, 
        { mode: reassignMode },
        { withCredentials: true }
      );
      setShowReassignModal(false);
      setReassignTarget(null);
      fetchData();
      alert(reassignMode === 'resume' 
        ? 'Examen réassigné avec reprise des réponses' 
        : 'Examen réassigné (remise à zéro)');
    } catch (err) {
      console.error('Error reassigning:', err);
      alert(err.response?.data?.error || 'Erreur');
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post('/api/auth/logout', {}, { withCredentials: true });
      onLogout();
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  // Handle credential change (password and/or email)
  const handleChangeCredentials = async (e) => {
    e.preventDefault();
    setSecurityError('');
    setSecuritySuccess('');

    // Validate
    if (!securityForm.currentPassword) {
      setSecurityError('Le mot de passe actuel est requis');
      return;
    }

    if (!securityForm.newPassword && !securityForm.newEmail) {
      setSecurityError('Veuillez fournir un nouveau mot de passe ou email');
      return;
    }

    if (securityForm.newPassword && securityForm.newPassword !== securityForm.confirmPassword) {
      setSecurityError('Les mots de passe ne correspondent pas');
      return;
    }

    try {
      await axios.post('/api/auth/change-credentials', {
        currentPassword: securityForm.currentPassword,
        newPassword: securityForm.newPassword || undefined,
        confirmPassword: securityForm.confirmPassword || undefined,
        newEmail: securityForm.newEmail || undefined
      }, { withCredentials: true });

      setSecuritySuccess('Identifiants modifiés. Reconnexion requise...');
      setTimeout(() => {
        setShowSecurityModal(false);
        onLogout(); // Force re-login
      }, 2000);
    } catch (err) {
      setSecurityError(err.response?.data?.error || 'Erreur lors de la modification');
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: 'bg-slate-100 text-slate-600',
      in_progress: 'bg-amber-100 text-amber-700',
      completed: 'bg-emerald-100 text-emerald-700',
      aborted: 'bg-red-100 text-red-700',
      approved: 'bg-emerald-100 text-emerald-700',
      rejected: 'bg-red-100 text-red-700',
      active: 'bg-emerald-100 text-emerald-700',
      inactive: 'bg-slate-100 text-slate-500'
    };
    const labels = {
      pending: 'En attente',
      in_progress: 'En cours',
      completed: 'Terminé',
      aborted: 'Annulé',
      approved: 'Approuvé',
      rejected: 'Rejeté',
      active: 'Actif',
      inactive: 'Inactif'
    };
    return (
      <span className={`px-2 py-1 rounded-lg text-xs font-bold ${styles[status] || styles.pending}`}>
        {labels[status] || status}
      </span>
    );
  };

  const tabs = [
    { id: 'exams', label: 'Examens', icon: BookOpen },
    { id: 'candidates', label: 'Candidats', icon: Users },
    { id: 'requests', label: 'Demandes', icon: ClipboardList, badge: requests.filter(r => r.status === 'pending').length },
    { id: 'attempts', label: 'Sessions', icon: AlertTriangle },
    { id: 'results', label: 'Résultats', icon: FileText }
  ];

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
            <div className="w-10 h-10 bg-gradient-to-br from-red-600 to-red-700 rounded-xl flex items-center justify-center">
              <span className="text-white font-black text-sm">DELF</span>
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-800">Administration Examens</h1>
              <p className="text-sm text-slate-500">Bienvenue, {user.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSecurityModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all"
            >
              <Key className="w-4 h-4" />
              <span className="text-sm font-bold">Sécurité</span>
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

      {/* Tabs */}
      <div className="max-w-7xl mx-auto px-6 pt-6">
        <div className="flex gap-2 mb-6 flex-wrap">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-3 rounded-xl font-bold transition-all relative ${
                activeTab === tab.id 
                  ? 'bg-red-600 text-white shadow-lg' 
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <tab.icon className="w-5 h-5" />
              {tab.label}
              {tab.badge > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-amber-500 text-white text-xs rounded-full flex items-center justify-center">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 pb-10">
        {/* EXAMS TAB */}
        {activeTab === 'exams' && (
          <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h2 className="text-lg font-black text-slate-800">Catalogue des examens</h2>
              <p className="text-sm text-slate-500">Gérez les examens disponibles (DELF A1→B2, DALF C1→C2)</p>
            </div>
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Examen</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Niveau</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Statut</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Assignations</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Complétés</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exams.map((exam) => (
                  <tr key={exam.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-800">{exam.name}</div>
                      <div className="text-sm text-slate-500">{exam.description}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-sm font-bold">
                        {exam.level}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(exam.status)}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {exam.assignment_count || 0}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {exam.completed_count || 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* CANDIDATES TAB */}
        {activeTab === 'candidates' && (
          <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-800">Liste des candidats</h2>
              <button
                onClick={() => setShowAddModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-all"
              >
                <Plus className="w-4 h-4" />
                <span className="text-sm font-bold">Ajouter</span>
              </button>
            </div>
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Candidat</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Examen</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Statut</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candidates.map((c, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-800">{c.name}</div>
                      <div className="text-sm text-slate-500">{c.email}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {c.exam_type ? c.exam_type.toUpperCase() : 'Non assigné'}
                    </td>
                    <td className="px-6 py-4">
                      {c.status ? getStatusBadge(c.status) : (
                        <span className="text-slate-400 text-sm">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleOpenAssignModal(c)}
                          className="flex items-center gap-1 px-3 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg text-sm font-bold transition-all"
                        >
                          <Send className="w-3 h-3" />
                          Assigner
                        </button>
                        {c.status === 'aborted' && (
                          <button
                            onClick={() => openReassignModal(c.assignment_id, c.name, c.exam_type?.toUpperCase() || 'Exam')}
                            className="flex items-center gap-1 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-lg text-sm font-bold transition-all"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Réassigner
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* REQUESTS TAB */}
        {activeTab === 'requests' && (
          <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h2 className="text-lg font-black text-slate-800">Demandes d'examen</h2>
              <p className="text-sm text-slate-500">Approuvez ou rejetez les demandes des candidats</p>
            </div>
            {requests.length === 0 ? (
              <div className="p-10 text-center text-slate-500">
                Aucune demande
              </div>
            ) : (
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Candidat</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Examen</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Date</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Statut</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requests.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-800">{r.candidate_name}</div>
                        <div className="text-sm text-slate-500">{r.candidate_email}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-sm font-bold">
                          {r.exam_name}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {new Date(r.created_at).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(r.status)}
                      </td>
                      <td className="px-6 py-4">
                        {r.status === 'pending' && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleApproveRequest(r.id)}
                              className="flex items-center gap-1 px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 rounded-lg text-sm font-bold transition-all"
                            >
                              <Check className="w-3 h-3" />
                              Approuver
                            </button>
                            <button
                              onClick={() => handleRejectRequest(r.id)}
                              className="flex items-center gap-1 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-sm font-bold transition-all"
                            >
                              <X className="w-3 h-3" />
                              Rejeter
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* ATTEMPTS TAB */}
        {activeTab === 'attempts' && (
          <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h2 className="text-lg font-black text-slate-800">Sessions d'examen</h2>
              <p className="text-sm text-slate-500">Suivi des tentatives et sessions d'examen</p>
            </div>
            {attempts.length === 0 ? (
              <div className="p-10 text-center text-slate-500">
                Aucune session enregistrée
              </div>
            ) : (
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Candidat</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Examen</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Début</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Statut</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Raison</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attempts.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-800">{a.candidate_name}</div>
                        <div className="text-sm text-slate-500">{a.candidate_email}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-sm font-bold">
                          {a.exam_name}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {new Date(a.start_time).toLocaleString('fr-FR')}
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(a.status)}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {a.abort_reason ? (
                          <span className="text-red-600 font-medium">{a.abort_reason}</span>
                        ) : '-'}
                      </td>
                      <td className="px-6 py-4">
                        {a.status === 'aborted' && (
                          <button
                            onClick={() => openReassignModal(a.assignment_id, a.candidate_name, a.exam_name)}
                            className="flex items-center gap-1 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-lg text-sm font-bold transition-all"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Réassigner
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* RESULTS TAB */}
        {activeTab === 'results' && (
          <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h2 className="text-lg font-black text-slate-800">Résultats des examens</h2>
            </div>
            {results.length === 0 ? (
              <div className="p-10 text-center text-slate-500">
                Aucun résultat disponible
              </div>
            ) : (
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Candidat</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Score</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Date</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Publié</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.map((r, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-800">{r.candidate_name}</div>
                        <div className="text-sm text-slate-500">{r.candidate_email}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xl font-black text-emerald-600">{r.score}</span>
                        <span className="text-slate-400">/{r.total_points}</span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {new Date(r.submitted_at).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="px-6 py-4">
                        {r.results_published ? (
                          <span className="flex items-center gap-1 text-emerald-600">
                            <CheckCircle className="w-4 h-4" />
                            <span className="text-sm font-bold">Oui</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-slate-400">
                            <XCircle className="w-4 h-4" />
                            <span className="text-sm">Non</span>
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex gap-2">
                          {/* IMPROVEMENT #4: View Details Button */}
                          <button
                            onClick={() => setViewingResult(r)}
                            className="flex items-center gap-1 px-3 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg text-sm font-bold transition-all"
                          >
                            <Eye className="w-3 h-3" />
                            Détails
                          </button>
                          {!r.results_published && (
                            <button
                              onClick={() => handlePublishResults(r.assignment_id)}
                              className="flex items-center gap-1 px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 rounded-lg text-sm font-bold transition-all"
                            >
                              <CheckCircle className="w-3 h-3" />
                              Publier
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Add Candidate Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-black text-slate-800 mb-6">Ajouter un candidat</h3>
            <form onSubmit={handleAddCandidate} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2">Nom</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="text"
                    value={newCandidate.name}
                    onChange={(e) => setNewCandidate({ ...newCandidate, name: e.target.value })}
                    className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    placeholder="Jean Dupont"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="email"
                    value={newCandidate.email}
                    onChange={(e) => setNewCandidate({ ...newCandidate, email: e.target.value })}
                    className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    placeholder="candidat@email.com"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2">Mot de passe</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={newCandidate.password}
                    onChange={(e) => setNewCandidate({ ...newCandidate, password: e.target.value })}
                    className="w-full pl-10 pr-12 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-all"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-all"
                >
                  Ajouter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Exam Modal */}
      {showAssignModal && selectedCandidate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-black text-slate-800 mb-2">Assigner un examen</h3>
            <p className="text-sm text-slate-500 mb-6">
              Candidat: <strong>{selectedCandidate.name}</strong>
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2">Sélectionner l'examen</label>
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none bg-white"
                >
                  {exams.map(exam => (
                    <option key={exam.id} value={exam.id}>
                      {exam.name} - {exam.description}
                    </option>
                  ))}
                </select>
              </div>
              
              {/* IMPROVEMENT #3: Publish immediately toggle */}
              <div className="flex items-center gap-3 p-4 bg-slate-50 rounded-xl">
                <input
                  type="checkbox"
                  id="publishImmediately"
                  checked={publishImmediately}
                  onChange={(e) => setPublishImmediately(e.target.checked)}
                  className="w-5 h-5 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500"
                />
                <label htmlFor="publishImmediately" className="flex-1">
                  <span className="block text-sm font-bold text-slate-700">Publier les résultats immédiatement</span>
                  <span className="block text-xs text-slate-500">Si coché, le candidat verra son score après soumission (mode entraînement)</span>
                </label>
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => { setShowAssignModal(false); setSelectedCandidate(null); }}
                  className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-all"
                >
                  Annuler
                </button>
                <button
                  onClick={handleAssignExam}
                  className="flex-1 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all"
                >
                  Assigner
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reassignment Modal with Resume/Reset Options */}
      {showReassignModal && reassignTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 w-full max-w-lg shadow-2xl">
            <h3 className="text-xl font-black text-slate-800 mb-2">Réassigner l'examen</h3>
            <p className="text-slate-500 mb-6">
              Candidat: <strong>{reassignTarget.candidateName}</strong><br/>
              Examen: <strong>{reassignTarget.examName}</strong>
            </p>
            
            <div className="space-y-3 mb-6">
              {/* Resume Option */}
              <button
                onClick={() => setReassignMode('resume')}
                className={`w-full p-4 rounded-xl border-2 text-left transition-all ${
                  reassignMode === 'resume'
                    ? 'border-emerald-500 bg-emerald-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 ${
                    reassignMode === 'resume' ? 'border-emerald-500 bg-emerald-500' : 'border-slate-300'
                  }`}>
                    {reassignMode === 'resume' && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <div>
                    <div className="font-bold text-slate-800">Reprendre l'examen</div>
                    <div className="text-sm text-slate-500 mt-1">
                      Le candidat continue là où il s'est arrêté avec ses réponses précédentes.
                    </div>
                  </div>
                </div>
              </button>

              {/* Reset Option */}
              <button
                onClick={() => setReassignMode('reset')}
                className={`w-full p-4 rounded-xl border-2 text-left transition-all ${
                  reassignMode === 'reset'
                    ? 'border-red-500 bg-red-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 ${
                    reassignMode === 'reset' ? 'border-red-500 bg-red-500' : 'border-slate-300'
                  }`}>
                    {reassignMode === 'reset' && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <div>
                    <div className="font-bold text-slate-800">Réinitialiser l'examen</div>
                    <div className="text-sm text-slate-500 mt-1">
                      Le candidat recommence à zéro sans aucune donnée précédente.
                    </div>
                  </div>
                </div>
              </button>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => { setShowReassignModal(false); setReassignTarget(null); }}
                className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-all"
              >
                Annuler
              </button>
              <button
                onClick={confirmReassign}
                className={`flex-1 px-4 py-3 font-bold rounded-xl transition-all text-white ${
                  reassignMode === 'resume'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {reassignMode === 'resume' ? 'Reprendre' : 'Réinitialiser'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Security Settings Modal */}
      {showSecurityModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-2">
              <Key className="w-5 h-5" />
              Paramètres de sécurité
            </h3>
            <form onSubmit={handleChangeCredentials} className="space-y-4">
              {securityError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  <span className="text-sm">{securityError}</span>
                </div>
              )}
              {securitySuccess && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" />
                  <span className="text-sm">{securitySuccess}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2">Mot de passe actuel *</label>
                <div className="relative">
                  <input
                    type={showSecurityPasswords.current ? 'text' : 'password'}
                    value={securityForm.currentPassword}
                    onChange={(e) => setSecurityForm({ ...securityForm, currentPassword: e.target.value })}
                    className="w-full px-4 py-3 pr-12 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    placeholder="Requis pour toute modification"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecurityPasswords({ ...showSecurityPasswords, current: !showSecurityPasswords.current })}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showSecurityPasswords.current ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <p className="text-xs text-slate-500 mb-3">Modifier l'email (optionnel)</p>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="email"
                    value={securityForm.newEmail}
                    onChange={(e) => setSecurityForm({ ...securityForm, newEmail: e.target.value })}
                    className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    placeholder="nouvel@email.com"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <p className="text-xs text-slate-500 mb-3">Modifier le mot de passe (optionnel)</p>
                <div className="space-y-3">
                  <div className="relative">
                    <input
                      type={showSecurityPasswords.new ? 'text' : 'password'}
                      value={securityForm.newPassword}
                      onChange={(e) => setSecurityForm({ ...securityForm, newPassword: e.target.value })}
                      className="w-full px-4 py-3 pr-12 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                      placeholder="Nouveau mot de passe"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecurityPasswords({ ...showSecurityPasswords, new: !showSecurityPasswords.new })}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showSecurityPasswords.new ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showSecurityPasswords.confirm ? 'text' : 'password'}
                      value={securityForm.confirmPassword}
                      onChange={(e) => setSecurityForm({ ...securityForm, confirmPassword: e.target.value })}
                      className="w-full px-4 py-3 pr-12 border border-slate-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                      placeholder="Confirmer le nouveau mot de passe"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecurityPasswords({ ...showSecurityPasswords, confirm: !showSecurityPasswords.confirm })}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showSecurityPasswords.confirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-400">Le mot de passe doit contenir 8+ caractères, majuscule, minuscule et chiffre.</p>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowSecurityModal(false);
                    setSecurityError('');
                    setSecurityForm({ currentPassword: '', newPassword: '', confirmPassword: '', newEmail: '' });
                  }}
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

      {/* IMPROVEMENT #4: Result Details Modal */}
      {viewingResult && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black text-slate-800">Détails du Résultat</h3>
                <p className="text-sm text-slate-500">
                  Candidat: <strong>{viewingResult.candidate_name}</strong> ({viewingResult.candidate_email})
                </p>
              </div>
              <button
                onClick={() => setViewingResult(null)}
                className="p-2 hover:bg-slate-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="overflow-y-auto p-6 flex-1">
              {/* Score Summary */}
              <div className="bg-emerald-50 rounded-xl p-4 mb-6 flex items-center justify-between">
                <div>
                  <span className="text-sm font-bold text-emerald-700">Score Total</span>
                  <div className="text-3xl font-black text-emerald-600">
                    {viewingResult.score}<span className="text-lg opacity-50">/{viewingResult.total_points}</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-slate-500">Date de soumission</span>
                  <div className="text-sm text-slate-600">
                    {new Date(viewingResult.submitted_at).toLocaleString('fr-FR')}
                  </div>
                </div>
              </div>

              {/* Answers Section */}
              <div className="mb-6">
                <h4 className="text-sm font-black text-slate-600 uppercase tracking-wider mb-3">Réponses du candidat</h4>
                <div className="bg-slate-50 rounded-xl p-4 max-h-60 overflow-y-auto">
                  <pre className="text-xs text-slate-700 whitespace-pre-wrap font-mono">
                    {JSON.stringify(typeof viewingResult.answers === 'string' ? JSON.parse(viewingResult.answers) : viewingResult.answers, null, 2)}
                  </pre>
                </div>
              </div>

              {/* AI Evaluations Section */}
              {viewingResult.ai_evaluations && (
                <div>
                  <h4 className="text-sm font-black text-slate-600 uppercase tracking-wider mb-3">Évaluations IA (Production Écrite)</h4>
                  <div className="space-y-4">
                    {Object.entries(typeof viewingResult.ai_evaluations === 'string' ? JSON.parse(viewingResult.ai_evaluations) : viewingResult.ai_evaluations || {}).map(([questionId, evaluation]) => (
                      <div key={questionId} className="bg-indigo-50 rounded-xl p-4 border border-indigo-100">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-bold text-indigo-600 uppercase">Question {questionId}</span>
                          <span className="text-2xl font-black text-indigo-700">{evaluation.score}<span className="text-sm opacity-50">/25</span></span>
                        </div>
                        
                        {evaluation.breakdown && (
                          <div className="grid grid-cols-5 gap-2 mb-3">
                            {Object.entries(evaluation.breakdown).map(([key, value]) => (
                              <div key={key} className="bg-white rounded-lg p-2 text-center">
                                <div className="text-[10px] font-bold text-slate-400 uppercase">{key}</div>
                                <div className="text-sm font-black text-indigo-600">{value}/5</div>
                              </div>
                            ))}
                          </div>
                        )}
                        
                        {evaluation.feedback && (
                          <div className="bg-white rounded-lg p-3 border border-indigo-100">
                            <span className="text-[10px] font-bold text-indigo-500 uppercase">Feedback</span>
                            <p className="text-sm text-slate-700 mt-1 italic">{evaluation.feedback}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            
            <div className="p-4 border-t border-slate-100">
              <button
                onClick={() => setViewingResult(null)}
                className="w-full py-3 bg-slate-900 hover:bg-black text-white font-bold rounded-xl transition-all"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
