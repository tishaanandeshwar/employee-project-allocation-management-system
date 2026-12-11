import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  GitCompare,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { MatchCandidateResult } from '../types';
import { Avatar } from './Avatar';

export const MatchingWorkspacePage: React.FC = () => {
  const {
    projects,
    employees,
    allocations,
    selectedMatchProjectId,
    setSelectedMatchProjectId,
    matchingSubTab,
    setMatchingSubTab,
    apiFetch,
    refreshWorkspace,
    requireSignedIn,
    pushToast,
    darkMode,
    user,
    requestConfirm,
  } = useApp();

  const activeProjectId = selectedMatchProjectId || projects[0]?.id || '';
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  const [candidates, setCandidates] = useState<MatchCandidateResult[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchRetryTick, setMatchRetryTick] = useState(0);
  const [minMatchFilter, setMinMatchFilter] = useState(0);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Allocation Modal
  const [allocTarget, setAllocTarget] = useState<MatchCandidateResult | null>(null);
  const [allocRole, setAllocRole] = useState('Core Contributor');
  const [allocPercent, setAllocPercent] = useState(50);
  const [allocating, setAllocating] = useState(false);
  const [allocError, setAllocError] = useState<string | null>(null);

  // AI Insight
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [loadingInsight, setLoadingInsight] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (allocTarget && !allocating) setAllocTarget(null);
      else if (compareOpen) setCompareOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [allocTarget, allocating, compareOpen]);

  useEffect(() => {
    if (!activeProjectId) {
      setCandidates([]);
      setMatchError(null);
      return;
    }
    let cancelled = false;
    setLoadingMatches(true);
    setMatchError(null);
    fetch(`/api/matching/${activeProjectId}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || `Unable to compute candidate matches (${res.status}).`);
        }
        return data;
      })
      .then((data) => {
        if (!cancelled && Array.isArray(data.candidates)) {
          setCandidates(data.candidates);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setCandidates([]);
          setMatchError(err instanceof Error ? err.message : 'Unable to load candidate rankings.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMatches(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, employees, allocations, matchRetryTick]);

  const filteredCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      if (c.overallScore < minMatchFilter) return false;
      if (q) {
        const hay = `${c.employee.fullName} ${c.employee.designation} ${c.employee.department} ${c.matchedSkills.map((m) => m.skillName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [candidates, minMatchFilter, candidateSearch]);

  const comparedCandidates = useMemo(
    () => candidates.filter((c) => compareIds.includes(c.employee.id)),
    [candidates, compareIds]
  );

  const workloadSummary = useMemo(() => {
    const available = employees.filter((e) => e.availability === 'Available').length;
    const partial = employees.filter((e) => e.availability === 'Partially Allocated').length;
    const full = employees.filter((e) => e.availability === 'Fully Allocated').length;
    return [
      { label: 'Available', count: available, color: '#B7E51A' },
      { label: 'Partially Allocated', count: partial, color: '#F5B82E' },
      { label: 'Fully Allocated', count: full, color: '#A77BEA' },
    ];
  }, [employees]);

  const projectAllocations = useMemo(() => {
    return allocations
      .filter((a) => !activeProjectId || a.projectId === activeProjectId)
      .map((a) => ({
        allocation: a,
        employee: employees.find((e) => e.id === a.employeeId),
        project: projects.find((p) => p.id === a.projectId),
      }))
      .filter((x) => Boolean(x.employee && x.project));
  }, [allocations, employees, projects, activeProjectId]);

  const toggleCompare = (empId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(empId)) return prev.filter((id) => id !== empId);
      if (prev.length >= 3) {
        pushToast('info', 'You can compare up to 3 candidates at a time.');
        return prev;
      }
      return [...prev, empId];
    });
  };

  const openAllocateModal = (candidate: MatchCandidateResult) => {
    if (!requireSignedIn()) return;
    setAllocError(null);
    setAllocTarget(candidate);
    setAllocRole(candidate.employee.designation);
    setAllocPercent(Math.min(50, Math.max(10, candidate.remainingCapacity || 25)));
  };

  const handleConfirmAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocTarget || !activeProject) return;
    setAllocError(null);
    if (!allocRole.trim()) {
      setAllocError('Please specify a role for this allocation.');
      return;
    }
    setAllocating(true);
    try {
      await apiFetch('/api/allocations', {
        method: 'POST',
        body: JSON.stringify({
          projectId: activeProject.id,
          employeeId: allocTarget.employee.id,
          roleInProject: allocRole.trim(),
          allocationPercent: allocPercent,
        }),
      });
      await refreshWorkspace();
      setAllocTarget(null);
      pushToast('success', `${allocTarget.employee.fullName} allocated to ${activeProject.name}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Allocation failed.';
      setAllocError(msg);
      pushToast('error', msg);
    } finally {
      setAllocating(false);
    }
  };

  const handleApproveAllocation = async (allocId: string) => {
    if (!requireSignedIn()) return;
    try {
      await apiFetch(`/api/allocations/${allocId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Active' }),
      });
      await refreshWorkspace();
      pushToast('success', 'Allocation approved and activated.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to approve allocation.');
    }
  };

  const handleRemoveAllocation = (allocId: string, employeeName: string) => {
    if (!requireSignedIn()) return;
    requestConfirm({
      title: 'Remove Allocation',
      message: `Remove ${employeeName} from ${activeProject?.name ?? 'this project'} and free their allocated capacity?`,
      confirmLabel: 'Remove Allocation',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await apiFetch(`/api/allocations/${allocId}`, { method: 'DELETE' });
          await refreshWorkspace();
          pushToast('success', 'Allocation removed and employee capacity freed.');
        } catch (err) {
          pushToast('error', err instanceof Error ? err.message : 'Unable to remove allocation.');
        }
      },
    });
  };

  const handleGenerateAiInsight = async (mode: 'matching' | 'skill_gaps') => {
    if (!requireSignedIn()) return;
    setLoadingInsight(true);
    try {
      const res = await apiFetch<{ insight: string }>('/api/ai/insights', {
        method: 'POST',
        body: JSON.stringify({ projectId: activeProjectId, mode }),
      });
      setAiInsight(res.insight);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to generate AI insight.');
    } finally {
      setLoadingInsight(false);
    }
  };

  const tierStyle = (tier: MatchCandidateResult['tier']) => {
    if (tier === 'Excellent Match') return 'text-emerald-700 dark:text-emerald-400';
    if (tier === 'Good Match') return 'text-[#6D9900] dark:text-[#B7E51A]';
    if (tier === 'Moderate Match') return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-700 dark:text-rose-400';
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-5">
      {/* Sub-navigation & Project Selector */}
      <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 p-1 bg-[#F3F5F7] dark:bg-white/[0.06] rounded-full">
          {(
            [
              { id: 'matcher', label: 'AI Skill Matching' },
              { id: 'allocation', label: 'Project Allocation & Workload' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMatchingSubTab(tab.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                matchingSubTab === tab.id
                  ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                  : 'text-[#85858F] hover:text-[#20202B] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-medium text-[#85858F]" htmlFor="match-project-select">
            Target Project:
          </label>
          <select
            id="match-project-select"
            value={activeProjectId}
            disabled={projects.length === 0}
            onChange={(e) => {
              setSelectedMatchProjectId(e.target.value);
              setAiInsight(null);
            }}
            className="text-xs font-semibold rounded-xl px-3.5 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectCode} — {p.name} ({p.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TAB 1: AI SKILL MATCHING */}
      {matchingSubTab === 'matcher' && (
        <div className="space-y-5">
          {/* Algorithm Weight & AI Summary Bar */}
          <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-xl font-bold text-[#20202B] dark:text-white">
                  AI-Powered Candidate Ranking — {activeProject?.name ?? 'Select Project'}
                </h1>
                <p className="text-xs text-[#85858F] mt-0.5 tabular-nums">
                  Weighted Scoring: Skill Compatibility 50% · Experience 20% · Availability 20% · Qualifications 10%
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#85858F] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={candidateSearch}
                    onChange={(e) => setCandidateSearch(e.target.value)}
                    placeholder="Search candidates..."
                    aria-label="Search matched candidates"
                    className="text-xs rounded-xl pl-8 pr-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10 w-44"
                  />
                </div>
                <select
                  aria-label="Minimum match score filter"
                  value={minMatchFilter}
                  onChange={(e) => setMinMatchFilter(Number(e.target.value))}
                  className="text-xs rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                >
                  <option value={0}>All Match Scores</option>
                  <option value={90}>90%+ Excellent Match</option>
                  <option value={75}>75%+ Good & Above</option>
                  <option value={60}>60%+ Moderate & Above</option>
                </select>

                {compareIds.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setCompareOpen(true)}
                    className="px-4 py-2 rounded-full text-xs font-semibold bg-[#A77BEA] text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    <span>Compare ({compareIds.length})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleGenerateAiInsight('matching')}
                  disabled={loadingInsight || !activeProjectId}
                  className="px-4 py-2 rounded-full text-xs font-semibold bg-[#B7E51A] text-[#191927] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{loadingInsight ? 'Analyzing...' : 'AI Staffing Brief'}</span>
                </button>
              </div>
            </div>

            {aiInsight && (
              <div className="p-4 rounded-2xl bg-[#F3F5F7] dark:bg-white/[0.04] text-xs text-[#20202B] dark:text-slate-200 leading-relaxed">
                <strong className="font-semibold block mb-1">AI Staffing Recommendation:</strong>
                {aiInsight}
              </div>
            )}
          </div>

          {/* Ranked Candidate Cards */}
          {loadingMatches ? (
            <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-12 text-center text-xs text-[#85858F]">
              Running weighted compatibility engine...
            </div>
          ) : matchError ? (
            <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-10 text-center space-y-3 border border-rose-500/20">
              <p className="text-xs text-rose-700 dark:text-rose-300">{matchError}</p>
              <button
                type="button"
                onClick={() => setMatchRetryTick((n) => n + 1)}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
              >
                Retry Matching
              </button>
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-12 text-center text-xs text-[#85858F] space-y-3">
              <p>No candidates match the selected score threshold or search query.</p>
              <button
                type="button"
                onClick={() => {
                  setMinMatchFilter(0);
                  setCandidateSearch('');
                }}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCandidates.map((c, idx) => {
                const isCompared = compareIds.includes(c.employee.id);
                return (
                  <div
                    key={c.employee.id}
                    className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 shadow-sm border border-black/[0.04] dark:border-white/[0.06] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono text-xs text-[#85858F] w-5 tabular-nums">
                            #{idx + 1}
                          </span>
                          <Avatar
                            src={c.employee.avatar}
                            name={c.employee.fullName}
                            size="md"
                          />
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-bold text-[#20202B] dark:text-white truncate">
                              {c.employee.fullName}
                            </h3>
                            <p className="text-xs text-[#85858F] truncate">
                              {c.employee.designation} · {c.employee.experienceYears} yrs ·{' '}
                              {c.remainingCapacity}% free
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-display text-2xl font-bold text-[#20202B] dark:text-white tabular-nums">
                            {c.overallScore}%
                          </span>
                          <p className={`text-[11px] font-semibold ${tierStyle(c.tier)}`}>
                            {c.tier}
                          </p>
                        </div>
                      </div>

                      {/* Score Breakdown */}
                      <div className="grid grid-cols-4 gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.06] text-[11px] tabular-nums">
                        <div>
                          <span className="text-[#85858F] block">Skills (50%)</span>
                          <strong className="text-[#20202B] dark:text-white">
                            {c.breakdown.skillScore}%
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#85858F] block">Exp (20%)</span>
                          <strong className="text-[#20202B] dark:text-white">
                            {c.breakdown.experienceScore}%
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#85858F] block">Avail (20%)</span>
                          <strong className="text-[#20202B] dark:text-white">
                            {c.breakdown.availabilityScore}%
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#85858F] block">Quals (10%)</span>
                          <strong className="text-[#20202B] dark:text-white">
                            {c.breakdown.qualificationScore}%
                          </strong>
                        </div>
                      </div>

                      {/* Matched vs Missing */}
                      <div className="space-y-1.5 text-xs">
                        <p className="text-[#20202B] dark:text-slate-200">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            Matched:
                          </span>{' '}
                          {c.matchedSkills.length > 0
                            ? c.matchedSkills
                                .map((m) => `${m.skillName} (${m.employeeProficiency}%)`)
                                .join(' · ')
                            : 'None'}
                        </p>
                        {c.missingSkills.length > 0 && (
                          <p className="text-[#20202B] dark:text-slate-200">
                            <span className="font-semibold text-rose-700 dark:text-rose-400">
                              Gaps:
                            </span>{' '}
                            {c.missingSkills
                              .map(
                                (m) =>
                                  `${m.skillName} (${m.employeeProficiency}% / ${m.requiredProficiency}%)`
                              )
                              .join(' · ')}
                          </p>
                        )}
                      </div>

                      <p className="text-xs text-[#85858F] leading-relaxed">{c.aiSummary}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                      <label className="flex items-center gap-1.5 text-xs text-[#85858F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isCompared}
                          onChange={() => toggleCompare(c.employee.id)}
                          className="accent-[#191927] dark:accent-[#B7E51A]"
                        />
                        <span>Compare candidate</span>
                      </label>

                      {c.alreadyAllocatedToProject ? (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Allocated to project</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={c.remainingCapacity <= 0}
                          onClick={() => openAllocateModal(c)}
                          className="px-4 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] disabled:opacity-40 cursor-pointer"
                        >
                          {c.remainingCapacity <= 0 ? 'At Capacity' : 'Allocate to Project'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PROJECT ALLOCATION & WORKLOAD */}
      {matchingSubTab === 'allocation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Workload Visualization */}
          <section className="lg:col-span-5 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                Workforce Capacity & Utilization
              </h2>
              <p className="text-xs text-[#85858F] mt-0.5">
                Real-time allocation bands preventing over-allocation beyond 100%
              </p>
            </div>

            <div className="h-[210px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workloadSummary} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}
                  />
                  <XAxis dataKey="label" tick={{ fill: '#85858F', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#85858F', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: 'none',
                      backgroundColor: darkMode ? '#191927' : '#ffffff',
                      color: darkMode ? '#ffffff' : '#191927',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Employees" radius={[8, 8, 0, 0]}>
                    {workloadSummary.map((entry) => (
                      <Cell key={entry.label} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
              {employees.map((emp) => (
                <div key={emp.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#20202B] dark:text-white truncate">
                      {emp.fullName}
                    </span>
                    <span className="font-mono tabular-nums text-[#85858F]">
                      {emp.allocatedPercent}% / {emp.capacityPercent}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F3F5F7] dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${emp.allocatedPercent}%`,
                        backgroundColor:
                          emp.allocatedPercent >= 95
                            ? '#A77BEA'
                            : emp.allocatedPercent > 0
                            ? '#F5B82E'
                            : '#B7E51A',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Project Team Members & Allocations */}
          <section className="lg:col-span-7 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                  Project Team Members — {activeProject?.name ?? 'Select Project'}
                </h2>
                <p className="text-xs text-[#85858F] mt-0.5 tabular-nums">
                  {projectAllocations.length} assigned · Target team size:{' '}
                  {activeProject?.requiredTeamSize ?? 0}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMatchingSubTab('matcher')}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#B7E51A] text-[#191927] cursor-pointer whitespace-nowrap"
              >
                + Find Candidates
              </button>
            </div>

            {projectAllocations.length === 0 ? (
              <p className="text-xs text-[#85858F] py-12 text-center">
                No employees allocated to this project yet. Use AI Skill Matching to assign talent.
              </p>
            ) : (
              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {projectAllocations.map(({ allocation, employee }) => {
                  if (!employee) return null;
                  return (
                    <div
                      key={allocation.id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={employee.avatar} name={employee.fullName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#20202B] dark:text-white truncate">
                            {employee.fullName}
                          </p>
                          <p className="text-xs text-[#85858F] truncate">
                            {allocation.roleInProject} · Match {allocation.matchScore}% ·{' '}
                            <span className="font-mono tabular-nums">
                              {allocation.allocationPercent}% load
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            allocation.status === 'Active'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {allocation.status}
                        </span>

                        {allocation.status === 'Pending Approval' &&
                          (!user || user.role === 'Admin') && (
                            <button
                              type="button"
                              onClick={() => handleApproveAllocation(allocation.id)}
                              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] flex items-center gap-1 cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                          )}

                        <button
                          type="button"
                          aria-label={`Remove ${employee.fullName} from project`}
                          onClick={() => handleRemoveAllocation(allocation.id, employee.fullName)}
                          className="w-8 h-8 rounded-lg bg-[#F3F5F7] dark:bg-white/[0.06] flex items-center justify-center text-[#85858F] hover:bg-rose-500 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* COMPARE CANDIDATES MODAL */}
      {compareOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCompareOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Compare Candidates"
        >
          <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-black/10 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                Side-by-Side Candidate Comparison
              </h2>
              <button
                type="button"
                aria-label="Close comparison"
                onClick={() => setCompareOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F3F5F7] dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {comparedCandidates.map((c) => (
                <div
                  key={c.employee.id}
                  className="p-4 rounded-2xl bg-[#F3F5F7] dark:bg-white/[0.04] space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <Avatar src={c.employee.avatar} name={c.employee.fullName} size="md" />
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#20202B] dark:text-white truncate">
                        {c.employee.fullName}
                      </p>
                      <p className="text-xs text-[#85858F] truncate">{c.employee.designation}</p>
                    </div>
                  </div>
                  <div className="text-2xl font-display font-bold text-[#20202B] dark:text-white tabular-nums">
                    {c.overallScore}%{' '}
                    <span className={`text-xs font-semibold ${tierStyle(c.tier)}`}>{c.tier}</span>
                  </div>
                  <div className="text-xs space-y-1 text-[#85858F] tabular-nums">
                    <p>Skills Score: {c.breakdown.skillScore}%</p>
                    <p>Experience: {c.employee.experienceYears} yrs</p>
                    <p>Free Capacity: {c.remainingCapacity}%</p>
                    <p>Certifications: {c.employee.certifications.length}</p>
                  </div>
                  <button
                    type="button"
                    disabled={c.remainingCapacity <= 0 || c.alreadyAllocatedToProject}
                    onClick={() => {
                      setCompareOpen(false);
                      openAllocateModal(c);
                    }}
                    className="w-full py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] disabled:opacity-40 cursor-pointer"
                  >
                    {c.alreadyAllocatedToProject ? 'Allocated' : 'Select & Allocate'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ALLOCATE EMPLOYEE MODAL */}
      {allocTarget && activeProject && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !allocating) setAllocTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Allocate Employee"
        >
          <form
            onSubmit={handleConfirmAllocation}
            className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-md p-6 shadow-2xl border border-black/10 dark:border-white/10 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                Allocate to {activeProject.name}
              </h2>
              <button
                type="button"
                aria-label="Close allocation modal"
                onClick={() => setAllocTarget(null)}
                className="w-8 h-8 rounded-full bg-[#F3F5F7] dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#F3F5F7] dark:bg-white/[0.04]">
              <Avatar
                src={allocTarget.employee.avatar}
                name={allocTarget.employee.fullName}
                size="md"
              />
              <div>
                <p className="font-semibold text-sm text-[#20202B] dark:text-white">
                  {allocTarget.employee.fullName}
                </p>
                <p className="text-xs text-[#85858F] tabular-nums">
                  Match Score: {allocTarget.overallScore}% · Available Capacity:{' '}
                  {allocTarget.remainingCapacity}%
                </p>
              </div>
            </div>

            {allocError && (
              <div
                role="alert"
                className="text-xs px-3.5 py-2.5 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
              >
                {allocError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">
                Role on Project
              </label>
              <input
                type="text"
                required
                value={allocRole}
                onChange={(e) => setAllocRole(e.target.value)}
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#85858F]">Allocation Capacity (%)</span>
                <strong className="font-mono tabular-nums text-[#20202B] dark:text-white">
                  {allocPercent}% (max {allocTarget.remainingCapacity}%)
                </strong>
              </div>
              <input
                type="range"
                min={10}
                max={Math.max(10, allocTarget.remainingCapacity)}
                step={5}
                value={allocPercent}
                onChange={(e) => setAllocPercent(Number(e.target.value))}
                className="w-full accent-[#B7E51A]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAllocTarget(null)}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F3F5F7] dark:bg-white/10 text-[#20202B] dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={allocating}
                className="px-5 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
              >
                {allocating ? 'Allocating...' : 'Confirm Allocation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
