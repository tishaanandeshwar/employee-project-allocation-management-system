import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  GraduationCap,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CertificationGapItem, SkillGapItem, SkillType } from '../types';
import { Avatar } from './Avatar';

export const SkillGapAnalysisPage: React.FC = () => {
  const {
    employees,
    skillGaps,
    certificationGaps,
    apiFetch,
    refreshWorkspace,
    requireSignedIn,
    pushToast,
    darkMode,
  } = useApp();

  const [deptFilter, setDeptFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState<'All' | SkillType>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | 'Critical' | 'Moderate' | 'OnTarget'>('All');

  const [aiPlan, setAiPlan] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  // Enrollment Modal State
  const [enrollModal, setEnrollModal] = useState<{
    kind: 'certification' | 'training';
    title: string;
    subtitle: string;
    suggestedEmployeeIds: string[];
  } | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);

  useEffect(() => {
    if (!enrollModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !enrolling) setEnrollModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enrollModal, enrolling]);

  const resetFilters = () => {
    setDeptFilter('All');
    setTypeFilter('All');
    setSeverityFilter('All');
  };

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(employees.map((e) => e.department)))],
    [employees]
  );

  const filteredSkillGaps = useMemo(() => {
    return skillGaps.filter((g) => {
      if (typeFilter !== 'All' && g.type !== typeFilter) return false;
      if (deptFilter !== 'All' && !g.shortageDepartments.includes(deptFilter)) {
        // Also keep if any employee in that dept needs training for this skill
        const hasDeptEmp = g.employeesNeedingTraining.some((e) => e.department === deptFilter);
        if (!hasDeptEmp) return false;
      }
      if (severityFilter === 'Critical' && g.gap <= 8) return false;
      if (severityFilter === 'Moderate' && (g.gap <= 0 || g.gap > 8)) return false;
      if (severityFilter === 'OnTarget' && g.gap > 0) return false;
      return true;
    });
  }, [skillGaps, typeFilter, deptFilter, severityFilter]);

  const filteredCertGaps = useMemo(() => {
    return certificationGaps.filter((c) => {
      if (deptFilter !== 'All' && !c.shortageDepartments.includes(deptFilter)) return false;
      if (severityFilter === 'Critical' && c.priority !== 'Critical') return false;
      if (severityFilter === 'Moderate' && c.priority !== 'Recommended') return false;
      if (severityFilter === 'OnTarget' && c.gapCount > 0) return false;
      return true;
    });
  }, [certificationGaps, deptFilter, severityFilter]);

  const kpis = useMemo(() => {
    const criticalSkills = skillGaps.filter((g) => g.gap > 8).length;
    const totalCertShortfall = certificationGaps.reduce((s, c) => s + c.gapCount, 0);
    const onTargetSkills = skillGaps.filter((g) => g.gap === 0).length;
    const readinessPct = skillGaps.length
      ? Math.round((onTargetSkills / skillGaps.length) * 100)
      : 100;
    const uniqueEmployeesNeedingTraining = new Set(
      skillGaps.filter((g) => g.gap > 0).flatMap((g) => g.employeesNeedingTraining.map((e) => e.employeeId))
    ).size;

    return {
      criticalSkills,
      totalCertShortfall,
      readinessPct,
      uniqueEmployeesNeedingTraining,
    };
  }, [skillGaps, certificationGaps]);

  const chartData = useMemo(
    () =>
      filteredSkillGaps.slice(0, 8).map((g) => ({
        name: g.skillName.length > 14 ? `${g.skillName.slice(0, 13)}…` : g.skillName,
        required: g.requiredAvg,
        available: g.availableAvg,
      })),
    [filteredSkillGaps]
  );

  const handleGenerateAiPlan = async () => {
    if (!requireSignedIn()) return;
    setLoadingAi(true);
    try {
      const res = await apiFetch<{ insight: string }>('/api/ai/insights', {
        method: 'POST',
        body: JSON.stringify({ mode: 'skill_gaps' }),
      });
      setAiPlan(res.insight);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to generate AI upskilling plan.');
    } finally {
      setLoadingAi(false);
    }
  };

  const openEnrollCert = (cert: CertificationGapItem) => {
    if (!requireSignedIn()) return;
    setEnrollError(null);
    const eligible = employees.filter(
      (e) =>
        !e.certifications.some((c) => c.toLowerCase() === cert.certificationName.toLowerCase())
    );
    setSelectedEmployeeId(eligible[0]?.id || employees[0]?.id || '');
    setEnrollModal({
      kind: 'certification',
      title: cert.certificationName,
      subtitle: cert.recommendedTrainingTrack,
      suggestedEmployeeIds: eligible.map((e) => e.id),
    });
  };

  const openEnrollTraining = (gap: SkillGapItem) => {
    if (!requireSignedIn()) return;
    setEnrollError(null);
    const suggested = gap.employeesNeedingTraining.map((e) => e.employeeId);
    setSelectedEmployeeId(suggested[0] || employees[0]?.id || '');
    setEnrollModal({
      kind: 'training',
      title: `${gap.skillName} Upskilling`,
      subtitle: gap.recommendedTraining,
      suggestedEmployeeIds: suggested,
    });
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError(null);
    if (!enrollModal || !selectedEmployeeId) {
      setEnrollError('Please select an employee to enroll.');
      return;
    }
    setEnrolling(true);
    try {
      await apiFetch('/api/training/assign', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          title: enrollModal.title,
          kind: enrollModal.kind,
        }),
      });
      await refreshWorkspace();
      const emp = employees.find((x) => x.id === selectedEmployeeId);
      pushToast('success', `Enrolled ${emp?.fullName ?? 'employee'} in ${enrollModal.title}.`);
      setEnrollModal(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Enrollment failed.';
      setEnrollError(msg);
      pushToast('error', msg);
    } finally {
      setEnrolling(false);
    }
  };

  const exportGapCsv = () => {
    if (filteredSkillGaps.length === 0) {
      pushToast('info', 'No matching skill gaps to export.');
      return;
    }
    const escape = (v: unknown) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = [
      'Skill',
      'Category',
      'Type',
      'Required Avg',
      'Available Avg',
      'Gap (pts)',
      'Shortage Departments',
      'Recommended Certifications',
      'Training Recommendation',
    ];
    const rows = filteredSkillGaps.map((g) => [
      g.skillName,
      g.category,
      g.type,
      g.requiredAvg,
      g.availableAvg,
      g.gap,
      g.shortageDepartments.join('; '),
      g.recommendedCertifications.join('; '),
      g.recommendedTraining,
    ]);
    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skillmatch-ai-skill-gaps-certifications.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast('success', 'Skill & certification gap report downloaded.');
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-5">
      {/* Header & Filters */}
      <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#20202B] dark:text-white">
              Skill Gap Analysis & Certification Readiness
            </h1>
            <p className="text-xs text-[#85858F] mt-0.5">
              Identify proficiency deficits, missing industry certifications, department shortages, and targeted training paths
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportGapCsv}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F3F5F7] dark:bg-white/10 text-[#20202B] dark:text-white hover:bg-[#B7E51A] hover:text-[#191927] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Gap CSV</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateAiPlan}
              disabled={loadingAi}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-[#B7E51A] text-[#191927] hover:brightness-95 flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{loadingAi ? 'Generating...' : 'AI Upskilling Plan'}</span>
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
          <select
            aria-label="Filter gaps by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="text-xs rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                Department: {d}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#F3F5F7] dark:bg-white/[0.06] rounded-full text-xs">
            {(['All', 'Technical', 'Soft'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1 rounded-full font-medium cursor-pointer ${
                  typeFilter === t
                    ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                    : 'text-[#85858F]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter gaps by severity"
            value={severityFilter}
            onChange={(e) =>
              setSeverityFilter(e.target.value as 'All' | 'Critical' | 'Moderate' | 'OnTarget')
            }
            className="text-xs rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
          >
            <option value="All">Severity: All Levels</option>
            <option value="Critical">Critical Gaps (&gt;8 pts)</option>
            <option value="Moderate">Moderate Gaps (1–8 pts)</option>
            <option value="OnTarget">On Target</option>
          </select>
        </div>

        {aiPlan && (
          <div className="p-4 rounded-2xl bg-[#F3F5F7] dark:bg-white/[0.04] text-xs text-[#20202B] dark:text-slate-200 leading-relaxed">
            <strong className="font-semibold block mb-1">AI Executive Upskilling Plan:</strong>
            {aiPlan}
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1B1B29] rounded-[20px] p-4 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <p className="text-xs text-[#85858F]">Critical Skill Deficits (&gt;8 pts)</p>
          <p className="font-display text-2xl font-bold text-rose-700 dark:text-rose-400 mt-1 tabular-nums">
            {kpis.criticalSkills}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B1B29] rounded-[20px] p-4 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <p className="text-xs text-[#85858F]">Missing Certifications</p>
          <p className="font-display text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
            {kpis.totalCertShortfall}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B1B29] rounded-[20px] p-4 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <p className="text-xs text-[#85858F]">Skill Readiness Rate</p>
          <p className="font-display text-2xl font-bold text-[#20202B] dark:text-white mt-1 tabular-nums">
            {kpis.readinessPct}%
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B1B29] rounded-[20px] p-4 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <p className="text-xs text-[#85858F]">Employees Recommended for Training</p>
          <p className="font-display text-2xl font-bold text-[#20202B] dark:text-white mt-1 tabular-nums">
            {kpis.uniqueEmployeesNeedingTraining}
          </p>
        </div>
      </div>

      {/* Main Split: Skill Proficiency Chart + Missing Certifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Proficiency Gap Chart & Matrix */}
        <section className="lg:col-span-7 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] flex flex-col gap-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white">
              Required vs Available Skill Proficiency
            </h2>
            <p className="text-xs text-[#85858F] mt-0.5">
              Top skill deficits across active and upcoming projects
            </p>
          </div>

          <div className="h-[240px]">
            {chartData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-3 text-xs text-[#85858F]">
                <p>No skill gaps match the selected filters.</p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -14, bottom: 8 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}
                  />
                  <XAxis dataKey="name" tick={{ fill: '#85858F', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#85858F', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: 'none',
                      backgroundColor: darkMode ? '#191927' : '#ffffff',
                      color: darkMode ? '#ffffff' : '#191927',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="required"
                    name="Required Proficiency"
                    fill="#A77BEA"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="available"
                    name="Available Org Avg"
                    fill="#B7E51A"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Detailed Skill Deficit Rows */}
          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06] max-h-[380px] overflow-y-auto pr-1">
            {filteredSkillGaps.map((gap) => (
              <div key={gap.skillId} className="py-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#20202B] dark:text-white">
                      {gap.skillName}
                    </p>
                    <p className="text-xs text-[#85858F]">
                      {gap.category} · {gap.type}
                      {gap.affectedProjects.length > 0 && ` · Needed by ${gap.affectedProjects.slice(0, 2).join(', ')}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums text-xs">
                    <span className="text-[#85858F]">
                      Org {gap.availableAvg}% / Req {gap.requiredAvg}%
                    </span>
                    <span
                      className={`font-semibold ${
                        gap.gap > 8
                          ? 'text-rose-700 dark:text-rose-400'
                          : gap.gap > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {gap.gap > 0 ? `-${gap.gap} pts` : 'On Target'}
                    </span>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-[#F3F5F7] dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, gap.availableAvg)}%`,
                      backgroundColor:
                        gap.gap > 8 ? '#EF4444' : gap.gap > 0 ? '#F5B82E' : '#B7E51A',
                    }}
                  />
                </div>

                {gap.shortageDepartments.length > 0 && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Department shortage: {gap.shortageDepartments.join(', ')}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Right: Missing Certifications */}
        <section className="lg:col-span-5 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#F5B82E]" />
              <div>
                <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white">
                  Missing Certifications
                </h2>
                <p className="text-xs text-[#85858F]">
                  Credential benchmarks required for active delivery
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3.5 overflow-y-auto max-h-[650px] pr-1">
            {filteredCertGaps.length === 0 ? (
              <div className="text-xs text-[#85858F] py-8 text-center space-y-3">
                <p>No certification gaps match the selected filter.</p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredCertGaps.map((cert) => (
                <div
                  key={cert.id}
                  className="p-4 rounded-2xl bg-[#F3F5F7]/70 dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.06] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#20202B] dark:text-white">
                        {cert.certificationName}
                      </p>
                      <p className="text-xs text-[#85858F]">
                        {cert.category} · {cert.estimatedWeeks}w track
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        cert.priority === 'Critical'
                          ? 'text-rose-700 dark:text-rose-400'
                          : cert.priority === 'Recommended'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {cert.gapCount > 0 ? `-${cert.gapCount} missing` : 'Covered'}
                    </span>
                  </div>

                  {/* Holder Ratio Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#85858F] tabular-nums">
                      <span>
                        Certified Staff: {cert.currentHoldersCount} / {cert.targetHoldersCount} target
                      </span>
                      <span>
                        {cert.currentHolders.length > 0
                          ? `Holders: ${cert.currentHolders.join(', ')}`
                          : 'No current holders'}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((cert.currentHoldersCount / cert.targetHoldersCount) * 100)
                          )}%`,
                          backgroundColor:
                            cert.gapCount >= 2 ? '#EF4444' : cert.gapCount === 1 ? '#F5B82E' : '#B7E51A',
                        }}
                      />
                    </div>
                  </div>

                  {cert.affectedProjects.length > 0 && (
                    <p className="text-[11px] text-[#85858F]">
                      Impacts: {cert.affectedProjects.slice(0, 2).join(', ')}
                    </p>
                  )}

                  <p className="text-xs text-[#20202B] dark:text-slate-200 leading-relaxed">
                    {cert.recommendedTrainingTrack}
                  </p>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-[#85858F]">
                      {cert.shortageDepartments.length > 0
                        ? `Shortage: ${cert.shortageDepartments.slice(0, 2).join(', ')}`
                        : 'All depts covered'}
                    </span>
                    <button
                      type="button"
                      disabled={employees.length === 0}
                      onClick={() => openEnrollCert(cert)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      Assign Certification
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Section: Training & Upskilling Recommendations */}
      <section className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] space-y-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-[#A77BEA]" />
          <div>
            <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white">
              Targeted Training & Upskilling Recommendations
            </h2>
            <p className="text-xs text-[#85858F]">
              Recommended employee cohorts paired with skill-specific workshops and certification tracks
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSkillGaps
            .filter((g) => g.gap > 0 || g.employeesNeedingTraining.length > 0)
            .slice(0, 6)
            .map((gap) => (
              <div
                key={gap.skillId}
                className="p-4 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F9FAFB] dark:bg-[#151522] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#20202B] dark:text-white">
                        {gap.skillName}
                      </p>
                      <p className="text-[11px] text-[#85858F]">
                        {gap.category} · Gap {gap.gap > 0 ? `-${gap.gap} pts` : 'Targeted Refresh'}
                      </p>
                    </div>
                    <BookOpen className="w-4 h-4 text-[#A77BEA] shrink-0" />
                  </div>

                  <p className="text-xs text-[#20202B] dark:text-slate-200 leading-relaxed">
                    {gap.recommendedTraining}
                  </p>

                  {gap.recommendedCertifications.length > 0 && (
                    <p className="text-[11px] text-[#85858F]">
                      <strong className="text-[#20202B] dark:text-white">Suggested Certs:</strong>{' '}
                      {gap.recommendedCertifications.slice(0, 2).join(' · ')}
                    </p>
                  )}

                  {gap.employeesNeedingTraining.length > 0 && (
                    <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06] space-y-1.5">
                      <p className="text-[11px] font-medium text-[#85858F]">
                        Priority Employees for Upskilling:
                      </p>
                      {gap.employeesNeedingTraining.slice(0, 3).map((emp) => (
                        <div
                          key={emp.employeeId}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Avatar src={emp.avatar} name={emp.fullName} size="xs" />
                            <span className="truncate text-[#20202B] dark:text-white">
                              {emp.fullName}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-[#85858F] shrink-0">
                            {emp.currentProficiency}% → {emp.targetProficiency}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={employees.length === 0}
                  onClick={() => openEnrollTraining(gap)}
                  className="w-full py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Enroll Employee in Training</span>
                </button>
              </div>
            ))}
        </div>
        {filteredSkillGaps.filter((g) => g.gap > 0 || g.employeesNeedingTraining.length > 0).length === 0 && (
          <div className="py-8 text-center text-xs text-[#85858F] space-y-3">
            <p>No training recommendations match the current filter selection.</p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
      </section>

      {/* ENROLLMENT MODAL */}
      {enrollModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !enrolling) setEnrollModal(null);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Assign Training or Certification"
        >
          <form
            onSubmit={handleConfirmEnroll}
            className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-md p-6 shadow-2xl border border-black/10 dark:border-white/10 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                {enrollModal.kind === 'certification'
                  ? 'Assign Certification Track'
                  : 'Enroll in Upskilling Track'}
              </h2>
              <button
                type="button"
                aria-label="Close enrollment modal"
                onClick={() => setEnrollModal(null)}
                className="w-8 h-8 rounded-full bg-[#F3F5F7] dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F3F5F7] dark:bg-white/[0.04] space-y-1">
              <p className="text-sm font-semibold text-[#20202B] dark:text-white">
                {enrollModal.title}
              </p>
              <p className="text-xs text-[#85858F] leading-relaxed">{enrollModal.subtitle}</p>
            </div>

            {enrollError && (
              <div
                role="alert"
                className="text-xs px-3.5 py-2.5 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
              >
                {enrollError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">
                Select Employee
              </label>
              <select
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="w-full text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              >
                {employees.map((emp) => {
                  const isSuggested = enrollModal.suggestedEmployeeIds.includes(emp.id);
                  return (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.department}){isSuggested ? ' — Recommended' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEnrollModal(null)}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F3F5F7] dark:bg-white/10 text-[#20202B] dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={enrolling}
                className="px-5 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
              >
                {enrolling ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
