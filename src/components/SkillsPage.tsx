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
import { Edit2, Plus, Sliders, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Skill, SkillCategory, SkillType } from '../types';

const SKILL_CATEGORIES: SkillCategory[] = [
  'Programming Languages',
  'Frontend Development',
  'Backend Development',
  'Database Management',
  'UI/UX Design',
  'Cloud Computing',
  'Data Science',
  'Artificial Intelligence',
  'Communication',
  'Leadership',
  'Problem Solving',
];

export const SkillsPage: React.FC = () => {
  const {
    skills,
    employees,
    skillAssessments,
    apiFetch,
    refreshWorkspace,
    requireSignedIn,
    pushToast,
    darkMode,
    requestConfirm,
  } = useApp();

  const [typeFilter, setTypeFilter] = useState<'All' | SkillType>('All');
  const [catFilter, setCatFilter] = useState<string>('All');
  const [selectedSkillId, setSelectedSkillId] = useState<string>(skills[0]?.id || '');

  // Skill Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<Skill | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SkillCategory>('Programming Languages');
  const [type, setType] = useState<SkillType>('Technical');
  const [description, setDescription] = useState('');
  const [targetProficiency, setTargetProficiency] = useState(82);
  const [formError, setFormError] = useState<string | null>(null);

  // Assign / Update Employee Skill
  const [assignEmpId, setAssignEmpId] = useState(employees[0]?.id || '');
  const [assignSkillId, setAssignSkillId] = useState(skills[0]?.id || '');
  const [assignProf, setAssignProf] = useState(80);
  const [assignNotes, setAssignNotes] = useState('');
  const [assignError, setAssignError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const effectiveSelectedSkillId = skills.some((s) => s.id === selectedSkillId)
    ? selectedSkillId
    : skills[0]?.id || '';
  const effectiveAssignEmpId = employees.some((e) => e.id === assignEmpId)
    ? assignEmpId
    : employees[0]?.id || '';
  const effectiveAssignSkillId = skills.some((s) => s.id === assignSkillId)
    ? assignSkillId
    : skills[0]?.id || '';

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, saving]);

  const filteredSkills = useMemo(() => {
    return skills.filter((s) => {
      if (typeFilter !== 'All' && s.type !== typeFilter) return false;
      if (catFilter !== 'All' && s.category !== catFilter) return false;
      return true;
    });
  }, [skills, typeFilter, catFilter]);

  const categoryChartData = useMemo(() => {
    return SKILL_CATEGORIES.map((cat) => {
      const catSkills = skills.filter((s) => s.category === cat);
      const catIds = new Set(catSkills.map((s) => s.id));
      const profs: number[] = [];
      employees.forEach((emp) => {
        emp.skills.forEach((es) => {
          if (catIds.has(es.skillId)) profs.push(es.proficiency);
        });
      });
      const avg = profs.length ? Math.round(profs.reduce((a, b) => a + b, 0) / profs.length) : 0;
      const target = catSkills.length
        ? Math.round(catSkills.reduce((a, b) => a + b.targetProficiency, 0) / catSkills.length)
        : 80;
      return {
        category: cat.replace(' Development', '').replace(' Management', '').replace(' Languages', ''),
        avg,
        target,
      };
    });
  }, [skills, employees]);

  const selectedSkill =
    skills.find((s) => s.id === effectiveSelectedSkillId) || skills[0] || null;
  const skillHolders = useMemo(() => {
    if (!selectedSkill) return [];
    return employees
      .map((emp) => {
        const match = emp.skills.find((s) => s.skillId === selectedSkill.id);
        return match ? { employee: emp, proficiency: match.proficiency } : null;
      })
      .filter((x): x is { employee: typeof employees[number]; proficiency: number } => Boolean(x))
      .sort((a, b) => b.proficiency - a.proficiency);
  }, [employees, selectedSkill]);

  const openCreateSkill = () => {
    if (!requireSignedIn()) return;
    setEditingSkill(null);
    setFormError(null);
    setName('');
    setCategory('Programming Languages');
    setType('Technical');
    setDescription('');
    setTargetProficiency(82);
    setModalOpen(true);
  };

  const openEditSkill = (sk: Skill) => {
    if (!requireSignedIn()) return;
    setEditingSkill(sk);
    setFormError(null);
    setName(sk.name);
    setCategory(sk.category);
    setType(sk.type);
    setDescription(sk.description);
    setTargetProficiency(sk.targetProficiency);
    setModalOpen(true);
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Skill name is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        category,
        type,
        description: description.trim(),
        targetProficiency,
      };
      if (editingSkill) {
        await apiFetch(`/api/skills/${editingSkill.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        pushToast('success', `${trimmedName} updated.`);
      } else {
        await apiFetch('/api/skills', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast('success', `${trimmedName} added to catalog.`);
      }
      await refreshWorkspace();
      setModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save skill.';
      setFormError(msg);
      pushToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSkill = (sk: Skill) => {
    if (!requireSignedIn()) return;
    requestConfirm({
      title: 'Delete Skill',
      message: `Delete "${sk.name}" from the catalog? This will also remove it from employee skill profiles and project requirements.`,
      confirmLabel: 'Delete Skill',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await apiFetch(`/api/skills/${sk.id}`, { method: 'DELETE' });
          await refreshWorkspace();
          pushToast('success', `${sk.name} deleted.`);
        } catch (err) {
          pushToast('error', err instanceof Error ? err.message : 'Unable to delete skill.');
        }
      },
    });
  };

  const handleAssignSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn()) return;
    setAssignError(null);
    if (!effectiveAssignEmpId || !effectiveAssignSkillId) {
      setAssignError('Please select both an employee and a skill.');
      return;
    }

    setSaving(true);
    try {
      await apiFetch(`/api/employees/${effectiveAssignEmpId}/skills`, {
        method: 'POST',
        body: JSON.stringify({
          skillId: effectiveAssignSkillId,
          proficiency: assignProf,
          notes: assignNotes.trim() || 'Skill assessment logged',
        }),
      });
      await refreshWorkspace();
      setAssignNotes('');
      pushToast('success', 'Employee skill proficiency updated.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update employee skill.';
      setAssignError(msg);
      pushToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-5">
      {/* Top Row: Category Proficiency Chart & Assign Skill Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#20202B] dark:text-white">
                Skill Management & Proficiency Overview
              </h1>
              <p className="text-xs text-[#85858F] mt-0.5">
                Average employee proficiency vs organizational target across all 11 categories
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateSkill}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Skill</span>
            </button>
          </div>

          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} margin={{ top: 8, right: 8, left: -16, bottom: 20 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}
                />
                <XAxis
                  dataKey="category"
                  tick={{ fill: '#85858F', fontSize: 10 }}
                  angle={-20}
                  textAnchor="end"
                  interval={0}
                />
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
                <Bar dataKey="avg" name="Org Average" fill="#B7E51A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="target" name="Target Benchmark" fill="#A77BEA" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Assign / Update Employee Skill */}
        <section className="lg:col-span-4 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <div className="flex items-center gap-2 mb-3">
            <Sliders className="w-4 h-4 text-[#A77BEA]" />
            <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white">
              Assign & Assess Skill
            </h2>
          </div>

          <form onSubmit={handleAssignSkill} className="space-y-3">
            {assignError && (
              <div
                role="alert"
                className="text-xs px-3 py-2 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
              >
                {assignError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Employee</label>
              <select
                value={effectiveAssignEmpId}
                onChange={(e) => setAssignEmpId(e.target.value)}
                disabled={employees.length === 0}
                className="w-full text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.designation})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Skill</label>
              <select
                value={effectiveAssignSkillId}
                onChange={(e) => setAssignSkillId(e.target.value)}
                disabled={skills.length === 0}
                className="w-full text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              >
                {skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#85858F]">Proficiency Level</span>
                <strong className="font-mono tabular-nums text-[#20202B] dark:text-white">
                  {assignProf}/100
                </strong>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={assignProf}
                onChange={(e) => setAssignProf(Number(e.target.value))}
                className="w-full accent-[#B7E51A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">
                Assessment Notes
              </label>
              <input
                type="text"
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder="Completed certification or sprint review"
                className="w-full text-xs rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>
            <button
              type="submit"
              disabled={saving || employees.length === 0 || skills.length === 0}
              className="w-full py-2.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Updating...' : 'Save Skill Proficiency'}
            </button>
          </form>
        </section>
      </div>

      {/* Bottom Row: Skill Catalog + Selected Skill Employee Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white">
              Skill Catalog ({filteredSkills.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 p-1 rounded-full bg-[#F3F5F7] dark:bg-white/[0.06] text-xs">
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
                aria-label="Filter skills by category"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="text-xs rounded-xl px-3 py-1.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              >
                <option value="All">All Categories</option>
                {SKILL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06] max-h-[420px] overflow-y-auto pr-1">
            {filteredSkills.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#85858F]">
                <p className="mb-3">No skills match the selected type or category.</p>
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter('All');
                    setCatFilter('All');
                  }}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredSkills.map((sk) => {
                const count = employees.filter((e) => e.skills.some((es) => es.skillId === sk.id)).length;
                const isSelected = selectedSkill?.id === sk.id;
                return (
                  <div
                    key={sk.id}
                    onClick={() => setSelectedSkillId(sk.id)}
                    className={`py-3 px-3 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#F3F5F7] dark:bg-white/[0.05]' : 'hover:bg-[#F3F5F7]/50 dark:hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#20202B] dark:text-white truncate">
                        {sk.name}
                      </p>
                      <p className="text-xs text-[#85858F] truncate">
                        {sk.category} · {sk.type} · Target {sk.targetProficiency}% ·{' '}
                        <span className="tabular-nums">{count} employees</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        aria-label={`Edit ${sk.name}`}
                        onClick={() => openEditSkill(sk)}
                        className="w-8 h-8 rounded-lg bg-white dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white hover:bg-[#A77BEA] hover:text-white cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${sk.name}`}
                        onClick={() => handleDeleteSkill(sk)}
                        className="w-8 h-8 rounded-lg bg-white dark:bg-white/10 flex items-center justify-center text-[#85858F] hover:bg-rose-500 hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Employee Skill Levels + Recent Assessments */}
        <section className="lg:col-span-5 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white">
              {selectedSkill ? `${selectedSkill.name} — Employee Levels` : 'Employee Levels'}
            </h2>
            <p className="text-xs text-[#85858F] mt-0.5">
              {selectedSkill?.description}
            </p>
          </div>

          <div className="space-y-3 max-h-[240px] overflow-y-auto pr-1">
            {skillHolders.length === 0 ? (
              <p className="text-xs text-[#85858F] py-4">No employees currently have this skill.</p>
            ) : (
              skillHolders.map(({ employee, proficiency }) => (
                <div key={employee.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#20202B] dark:text-white">
                      {employee.fullName} ·{' '}
                      <span className="text-[#85858F]">{employee.department}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#20202B] dark:text-white">
                      {proficiency}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F3F5F7] dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${proficiency}%`,
                        backgroundColor:
                          proficiency >= (selectedSkill?.targetProficiency ?? 80)
                            ? '#B7E51A'
                            : '#F5B82E',
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
            <h3 className="text-xs font-semibold text-[#85858F] mb-2">
              Recent Skill Assessments
            </h3>
            <div className="space-y-2 max-h-[120px] overflow-y-auto">
              {skillAssessments.length === 0 ? (
                <p className="text-xs text-[#85858F]">No recent skill assessments recorded.</p>
              ) : (
                skillAssessments.slice(0, 4).map((a) => {
                  const emp = employees.find((e) => e.id === a.employeeId);
                  const sk = skills.find((s) => s.id === a.skillId);
                  return (
                    <div key={a.id} className="flex justify-between text-xs">
                      <span className="text-[#20202B] dark:text-slate-200 truncate">
                        {emp?.fullName ?? a.employeeId} — {sk?.name ?? a.skillId}
                      </span>
                      <span className="font-mono tabular-nums text-[#85858F] shrink-0 ml-2">
                        {a.previousLevel} → {a.newLevel}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ADD / EDIT SKILL MODAL */}
      {modalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingSkill ? 'Edit Skill' : 'Add Skill'}
        >
          <form
            onSubmit={handleSaveSkill}
            className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-md p-6 shadow-2xl border border-black/10 dark:border-white/10 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                {editingSkill ? 'Edit Skill' : 'Add New Skill'}
              </h2>
              <button
                type="button"
                aria-label="Close skill form"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F3F5F7] dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="text-xs px-3.5 py-2.5 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
              >
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Skill Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., GraphQL Federation"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SkillCategory)}
                  className="w-full text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                >
                  {SKILL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Type</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as SkillType)}
                  className="w-full text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                >
                  <option value="Technical">Technical</option>
                  <option value="Soft">Soft</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#85858F]">Target Benchmark</span>
                <strong className="font-mono tabular-nums text-[#20202B] dark:text-white">
                  {targetProficiency}%
                </strong>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                value={targetProficiency}
                onChange={(e) => setTargetProficiency(Number(e.target.value))}
                className="w-full accent-[#B7E51A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F3F5F7] dark:bg-white/10 text-[#20202B] dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
              >
                {saving ? 'Saving...' : editingSkill ? 'Save Changes' : 'Add Skill'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
