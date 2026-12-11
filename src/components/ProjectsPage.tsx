import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Edit2, Plus, Search, Sparkles, Trash2, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Project, ProjectPriority, ProjectStatus } from '../types';

export const ProjectsPage: React.FC = () => {
  const {
    projects,
    projectRequirements,
    skills,
    allocations,
    setActiveNav,
    setSelectedMatchProjectId,
    setMatchingSubTab,
    apiFetch,
    refreshWorkspace,
    requireSignedIn,
    pushToast,
    requestConfirm,
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<'All' | ProjectStatus>('All');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [requiredExperienceYears, setRequiredExperienceYears] = useState(4);
  const [requiredTeamSize, setRequiredTeamSize] = useState(4);
  const [durationWeeks, setDurationWeeks] = useState(12);
  const [startDate, setStartDate] = useState('2027-01-15');
  const [endDate, setEndDate] = useState('2027-04-10');
  const [priority, setPriority] = useState<ProjectPriority>('High');
  const [status, setStatus] = useState<ProjectStatus>('Planning');
  const [reqs, setReqs] = useState<
    { skillId: string; minProficiency: number; weight: number; isMandatory: boolean }[]
  >([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, saving]);

  const skillMap = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.projectCode} ${p.name} ${p.department} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, statusFilter, search]);

  const openCreate = () => {
    if (!requireSignedIn()) return;
    setEditing(null);
    setFormError(null);
    setName('');
    setDescription('');
    setDepartment('Engineering');
    setRequiredExperienceYears(4);
    setRequiredTeamSize(4);
    setDurationWeeks(12);
    setStartDate('2027-01-15');
    setEndDate('2027-04-10');
    setPriority('High');
    setStatus('Planning');
    setReqs(
      skills.slice(0, 3).map((s) => ({
        skillId: s.id,
        minProficiency: 80,
        weight: 8,
        isMandatory: true,
      }))
    );
    setModalOpen(true);
  };

  const openEdit = (proj: Project) => {
    if (!requireSignedIn()) return;
    setEditing(proj);
    setFormError(null);
    setName(proj.name);
    setDescription(proj.description);
    setDepartment(proj.department);
    setRequiredExperienceYears(proj.requiredExperienceYears);
    setRequiredTeamSize(proj.requiredTeamSize);
    setDurationWeeks(proj.durationWeeks);
    setStartDate(proj.startDate);
    setEndDate(proj.endDate);
    setPriority(proj.priority);
    setStatus(proj.status);
    setReqs(
      projectRequirements
        .filter((r) => r.projectId === proj.id)
        .map((r) => ({
          skillId: r.skillId,
          minProficiency: r.minProficiency,
          weight: r.weight,
          isMandatory: r.isMandatory,
        }))
    );
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    const trimmedDept = department.trim();
    if (!trimmedName || !trimmedDept) {
      setFormError('Project name and department are required.');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setFormError('Project end date cannot be earlier than the start date.');
      return;
    }
    if (!Number.isFinite(Number(requiredTeamSize)) || Number(requiredTeamSize) < 1) {
      setFormError('Team size must be at least 1.');
      return;
    }
    if (!Number.isFinite(Number(durationWeeks)) || Number(durationWeeks) < 1) {
      setFormError('Duration must be at least 1 week.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        description: description.trim(),
        department: trimmedDept,
        requiredExperienceYears: Number(requiredExperienceYears),
        requiredTeamSize: Number(requiredTeamSize),
        durationWeeks: Number(durationWeeks),
        startDate,
        endDate,
        priority,
        status,
        requirements: reqs,
      };
      if (editing) {
        await apiFetch(`/api/projects/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        pushToast('success', `${trimmedName} updated.`);
      } else {
        await apiFetch('/api/projects', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast('success', `${trimmedName} created.`);
      }
      await refreshWorkspace();
      setModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save project.';
      setFormError(msg);
      pushToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (proj: Project) => {
    if (!requireSignedIn()) return;
    requestConfirm({
      title: 'Delete Project',
      message: `Delete "${proj.name}" (${proj.projectCode})? Any active employee allocations on this project will be released.`,
      confirmLabel: 'Delete Project',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await apiFetch(`/api/projects/${proj.id}`, { method: 'DELETE' });
          await refreshWorkspace();
          pushToast('success', `${proj.name} deleted.`);
        } catch (err) {
          pushToast('error', err instanceof Error ? err.message : 'Unable to delete project.');
        }
      },
    });
  };

  const toggleReqSkill = (skillId: string) => {
    setReqs((prev) => {
      if (prev.some((r) => r.skillId === skillId)) {
        return prev.filter((r) => r.skillId !== skillId);
      }
      return [...prev, { skillId, minProficiency: 80, weight: 8, isMandatory: true }];
    });
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-5">
      <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="font-display text-xl font-bold text-[#20202B] dark:text-white">
              Project Management
            </h1>
            <p className="text-xs text-[#85858F] mt-0.5">
              Define required skills, proficiency thresholds, team capacity, and launch AI talent matching
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#85858F] absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects..."
                aria-label="Search projects"
                className="text-xs rounded-full pl-8 pr-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10 w-44 sm:w-52"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F3F5F7] dark:bg-white/[0.06] rounded-full text-xs">
              {(['All', 'Active', 'Planning', 'On Hold', 'Completed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-full font-medium cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                      : 'text-[#85858F]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#85858F]">
            <p className="mb-3">No projects match the current search or status filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('All');
              }}
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProjects.map((proj) => {
            const projReqs = projectRequirements.filter((r) => r.projectId === proj.id);
            const projAllocs = allocations.filter(
              (a) => a.projectId === proj.id && a.status !== 'Completed'
            );

            return (
              <article
                key={proj.id}
                className="rounded-2xl p-5 border border-black/[0.06] dark:border-white/[0.08] bg-[#F9FAFB] dark:bg-[#151522] flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono text-[#85858F] tabular-nums">
                        {proj.projectCode} · {proj.department} · {proj.priority} Priority
                      </p>
                      <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white mt-0.5">
                        {proj.name}
                      </h2>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        proj.status === 'Active'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : proj.status === 'Planning'
                          ? 'text-[#7B4FD0] dark:text-[#A77BEA]'
                          : proj.status === 'Completed'
                          ? 'text-[#85858F]'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {proj.status}
                    </span>
                  </div>

                  <p className="text-xs text-[#85858F] leading-relaxed line-clamp-2">
                    {proj.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#20202B] dark:text-slate-200 tabular-nums">
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#85858F]" />
                      {projAllocs.length}/{proj.requiredTeamSize} allocated
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#85858F]" />
                      {proj.startDate} → {proj.endDate} ({proj.durationWeeks}w)
                    </span>
                  </div>

                  <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                    <p className="text-[11px] font-medium text-[#85858F] mb-1">
                      Required Skills ({proj.requiredExperienceYears}+ yrs exp):
                    </p>
                    <p className="text-xs text-[#20202B] dark:text-slate-200 leading-relaxed">
                      {projReqs.length === 0
                        ? 'No skills specified yet'
                        : projReqs
                            .map(
                              (r) =>
                                `${skillMap.get(r.skillId)?.name ?? r.skillId} (${r.minProficiency}%${
                                  r.isMandatory ? '*' : ''
                                })`
                            )
                            .join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMatchProjectId(proj.id);
                      setMatchingSubTab('matcher');
                      setActiveNav('matching');
                    }}
                    className="px-3.5 py-2 rounded-full text-xs font-semibold bg-[#B7E51A] text-[#191927] hover:brightness-95 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Find Talent</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${proj.name}`}
                      onClick={() => openEdit(proj)}
                      className="w-8 h-8 rounded-lg bg-white dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white hover:bg-[#A77BEA] hover:text-white cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${proj.name}`}
                      onClick={() => handleDelete(proj)}
                      className="w-8 h-8 rounded-lg bg-white dark:bg-white/10 flex items-center justify-center text-[#85858F] hover:bg-rose-500 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        )}
      </div>

      {/* ADD / EDIT PROJECT MODAL */}
      {modalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit Project' : 'New Project'}
        >
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-black/10 dark:border-white/10 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                {editing ? `Edit ${editing.name}` : 'Create New Project'}
              </h2>
              <button
                type="button"
                aria-label="Close project modal"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#85858F] mb-1">
                  Project Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#85858F] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Department</label>
                <input
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#85858F] mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                    className="w-full text-xs rounded-xl px-2.5 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#85858F] mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full text-xs rounded-xl px-2.5 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    <option value="Planning">Planning</option>
                    <option value="Active">Active</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">
                  Required Exp (Years)
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={requiredExperienceYears}
                  onChange={(e) => setRequiredExperienceYears(Number(e.target.value))}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#85858F] mb-1">Team Size</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={requiredTeamSize}
                    onChange={(e) => setRequiredTeamSize(Number(e.target.value))}
                    className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#85858F] mb-1">Weeks</label>
                  <input
                    type="number"
                    min={1}
                    max={104}
                    value={durationWeeks}
                    onChange={(e) => setDurationWeeks(Number(e.target.value))}
                    className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-[#20202B] dark:text-white">
                  Required Skills & Minimum Proficiency
                </label>
                <span className="text-[#85858F] tabular-nums">{reqs.length} skills selected</span>
              </div>
              <div className="max-h-44 overflow-y-auto space-y-2 p-3 rounded-xl border border-black/[0.06] dark:border-white/[0.08]">
                {skills.map((sk) => {
                  const chosen = reqs.find((r) => r.skillId === sk.id);
                  return (
                    <div key={sk.id} className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={Boolean(chosen)}
                          onChange={() => toggleReqSkill(sk.id)}
                          className="accent-[#191927] dark:accent-[#B7E51A]"
                        />
                        <span className="truncate font-medium text-[#20202B] dark:text-white">
                          {sk.name}
                        </span>
                      </label>
                      {chosen && (
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="flex items-center gap-1 text-[11px] text-[#85858F]">
                            <input
                              type="checkbox"
                              checked={chosen.isMandatory}
                              onChange={(e) =>
                                setReqs((prev) =>
                                  prev.map((r) =>
                                    r.skillId === sk.id ? { ...r, isMandatory: e.target.checked } : r
                                  )
                                )
                              }
                            />
                            <span>Must</span>
                          </label>
                          <input
                            type="range"
                            min={30}
                            max={100}
                            value={chosen.minProficiency}
                            onChange={(e) =>
                              setReqs((prev) =>
                                prev.map((r) =>
                                  r.skillId === sk.id
                                    ? { ...r, minProficiency: Number(e.target.value) }
                                    : r
                                )
                              )
                            }
                            className="w-20 accent-[#B7E51A]"
                          />
                          <span className="w-8 text-right font-mono tabular-nums text-[#20202B] dark:text-white">
                            {chosen.minProficiency}%
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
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
                {saving ? 'Saving...' : editing ? 'Save Project' : 'Create Project'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
