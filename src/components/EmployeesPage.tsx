import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Edit2, Eye, Plus, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AvailabilityStatus, Employee, ExperienceLevel } from '../types';
import { Avatar } from './Avatar';

interface EmployeesPageProps {
  onViewEmployee: (emp: Employee) => void;
  externalEditEmployee: Employee | null;
  onClearExternalEdit: () => void;
}

const PAGE_SIZE = 8;

export const EmployeesPage: React.FC<EmployeesPageProps> = ({
  onViewEmployee,
  externalEditEmployee,
  onClearExternalEdit,
}) => {
  const {
    employees,
    skills,
    apiFetch,
    refreshWorkspace,
    requireSignedIn,
    pushToast,
    requestConfirm,
  } = useApp();

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [expFilter, setExpFilter] = useState<'All' | ExperienceLevel>('All');
  const [availFilter, setAvailFilter] = useState<'All' | AvailabilityStatus>('All');
  const [skillFilter, setSkillFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'name' | 'experience' | 'allocated'>('name');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [designation, setDesignation] = useState('Software Engineer');
  const [experienceYears, setExperienceYears] = useState(3);
  const [availability, setAvailability] = useState<AvailabilityStatus>('Available');
  const [certificationsText, setCertificationsText] = useState('');
  const [prevProjectsText, setPrevProjectsText] = useState('');
  const [bio, setBio] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<{ skillId: string; proficiency: number }[]>(
    []
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!formOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setFormOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen, saving]);

  const openCreateModal = () => {
    if (!requireSignedIn()) return;
    setEditing(null);
    setFormError(null);
    setFullName('');
    setEmail('');
    setDepartment('Engineering');
    setDesignation('Software Engineer');
    setExperienceYears(3);
    setAvailability('Available');
    setCertificationsText('');
    setPrevProjectsText('');
    setBio('');
    setSelectedSkills(skills.slice(0, 3).map((s) => ({ skillId: s.id, proficiency: 75 })));
    setFormOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    if (!requireSignedIn()) return;
    setEditing(emp);
    setFormError(null);
    setFullName(emp.fullName);
    setEmail(emp.email);
    setDepartment(emp.department);
    setDesignation(emp.designation);
    setExperienceYears(emp.experienceYears);
    setAvailability(emp.availability);
    setCertificationsText(emp.certifications.join(', '));
    setPrevProjectsText(emp.previousProjects.join(', '));
    setBio(emp.bio);
    setSelectedSkills([...emp.skills]);
    setFormOpen(true);
  };

  useEffect(() => {
    if (externalEditEmployee) {
      openEditModal(externalEditEmployee);
      onClearExternalEdit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalEditEmployee]);

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(employees.map((e) => e.department)))],
    [employees]
  );

  const skillMap = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = employees.filter((emp) => {
      if (deptFilter !== 'All' && emp.department !== deptFilter) return false;
      if (expFilter !== 'All' && emp.experienceLevel !== expFilter) return false;
      if (availFilter !== 'All' && emp.availability !== availFilter) return false;
      if (skillFilter !== 'All' && !emp.skills.some((s) => s.skillId === skillFilter)) return false;
      if (q) {
        const hay = `${emp.employeeCode} ${emp.fullName} ${emp.email} ${emp.designation} ${emp.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'experience') return b.experienceYears - a.experienceYears;
      if (sortBy === 'allocated') return b.allocatedPercent - a.allocatedPercent;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [employees, deptFilter, expFilter, availFilter, skillFilter, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const resetFilters = () => {
    setSearch('');
    setDeptFilter('All');
    setExpFilter('All');
    setAvailFilter('All');
    setSkillFilter('All');
    setPage(1);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedDept = department.trim();
    const trimmedDesig = designation.trim();
    if (!trimmedName || !trimmedEmail.includes('@') || !trimmedDept || !trimmedDesig) {
      setFormError('Please provide a valid full name, work email, department, and designation.');
      return;
    }
    if (!Number.isFinite(Number(experienceYears)) || Number(experienceYears) < 0 || Number(experienceYears) > 45) {
      setFormError('Experience must be between 0 and 45 years.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fullName: trimmedName,
        email: trimmedEmail,
        department: trimmedDept,
        designation: trimmedDesig,
        experienceYears: Number(experienceYears),
        availability,
        certifications: certificationsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        previousProjects: prevProjectsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        bio: bio.trim(),
        skills: selectedSkills,
      };

      if (editing) {
        await apiFetch(`/api/employees/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        pushToast('success', `${trimmedName} updated.`);
      } else {
        await apiFetch('/api/employees', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast('success', `${trimmedName} added to directory.`);
      }
      await refreshWorkspace();
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save employee.';
      setFormError(msg);
      pushToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (emp: Employee) => {
    if (!requireSignedIn()) return;
    requestConfirm({
      title: 'Delete Employee',
      message: `Remove ${emp.fullName} (${emp.employeeCode}) from the directory and release all active project allocations?`,
      confirmLabel: 'Delete Employee',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await apiFetch(`/api/employees/${emp.id}`, { method: 'DELETE' });
          await refreshWorkspace();
          pushToast('success', `${emp.fullName} removed.`);
        } catch (err) {
          pushToast('error', err instanceof Error ? err.message : 'Unable to delete employee.');
        }
      },
    });
  };

  const toggleSkillSelection = (skillId: string) => {
    setSelectedSkills((prev) => {
      if (prev.some((s) => s.skillId === skillId)) {
        return prev.filter((s) => s.skillId !== skillId);
      }
      return [...prev, { skillId, proficiency: 75 }];
    });
  };

  const updateSkillProf = (skillId: string, proficiency: number) => {
    setSelectedSkills((prev) =>
      prev.map((s) => (s.skillId === skillId ? { ...s, proficiency } : s))
    );
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-5">
      <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="font-display text-xl font-bold text-[#20202B] dark:text-white">
              Employee Directory
            </h1>
            <p className="text-xs text-[#85858F] mt-0.5 tabular-nums">
              {filtered.length} of {employees.length} employees shown
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] flex items-center gap-2 hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Employee</span>
          </button>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 mb-5">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="w-4 h-4 text-[#85858F] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID, email, role..."
              className="w-full text-xs rounded-xl pl-9 pr-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
            />
          </div>

          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                Dept: {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by experience level"
            value={expFilter}
            onChange={(e) => {
              setExpFilter(e.target.value as 'All' | ExperienceLevel);
              setPage(1);
            }}
            className="text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
          >
            <option value="All">Level: All</option>
            <option value="Junior">Junior</option>
            <option value="Mid-Level">Mid-Level</option>
            <option value="Senior">Senior</option>
          </select>

          <select
            aria-label="Filter by skill"
            value={skillFilter}
            onChange={(e) => {
              setSkillFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
          >
            <option value="All">Skill: All</option>
            {skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by availability"
            value={availFilter}
            onChange={(e) => {
              setAvailFilter(e.target.value as 'All' | AvailabilityStatus);
              setPage(1);
            }}
            className="text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
          >
            <option value="All">Status: All</option>
            <option value="Available">Available</option>
            <option value="Partially Allocated">Partially Allocated</option>
            <option value="Fully Allocated">Fully Allocated</option>
          </select>

          <select
            aria-label="Sort employees"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'experience' | 'allocated')}
            className="text-xs rounded-xl px-3 py-2.5 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
          >
            <option value="name">Sort: Name</option>
            <option value="experience">Sort: Exp</option>
            <option value="allocated">Sort: Load</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.06] dark:border-white/[0.08] text-[11px] font-semibold text-[#85858F]">
                <th className="py-3 pr-4">Employee</th>
                <th className="py-3 px-3">Department & Role</th>
                <th className="py-3 px-3">Experience</th>
                <th className="py-3 px-3">Top Skills</th>
                <th className="py-3 px-3">Availability & Load</th>
                <th className="py-3 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.05] text-xs">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#85858F]">
                    <p className="mb-3">No employees found matching your filters.</p>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </td>
                </tr>
              ) : (
                paged.map((emp) => {
                  const topSkills = [...emp.skills]
                    .sort((a, b) => b.proficiency - a.proficiency)
                    .slice(0, 3)
                    .map((s) => `${skillMap.get(s.skillId)?.name ?? ''} (${s.proficiency}%)`)
                    .join(' · ');

                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-[#F3F5F7]/60 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-3">
                          <Avatar src={emp.avatar} name={emp.fullName} size="sm" />
                          <div>
                            <p className="font-semibold text-sm text-[#20202B] dark:text-white">
                              {emp.fullName}
                            </p>
                            <p className="text-[11px] text-[#85858F] font-mono tabular-nums">
                              {emp.employeeCode} · {emp.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-medium text-[#20202B] dark:text-white">
                          {emp.designation}
                        </p>
                        <p className="text-[11px] text-[#85858F]">{emp.department}</p>
                      </td>
                      <td className="py-3.5 px-3 tabular-nums">
                        <p className="font-medium text-[#20202B] dark:text-white">
                          {emp.experienceLevel}
                        </p>
                        <p className="text-[11px] text-[#85858F]">
                          {emp.experienceYears} yrs
                        </p>
                      </td>
                      <td className="py-3.5 px-3 max-w-[260px]">
                        <p className="text-[#20202B] dark:text-slate-200 truncate">
                          {topSkills || 'No skills assigned'}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-semibold ${
                              emp.availability === 'Available'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : emp.availability === 'Partially Allocated'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {emp.availability}
                          </span>
                          <span className="font-mono tabular-nums text-[#85858F]">
                            ({emp.allocatedPercent}%)
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="View Profile"
                            aria-label={`View ${emp.fullName}`}
                            onClick={() => onViewEmployee(emp)}
                            className="w-8 h-8 rounded-lg bg-[#F3F5F7] dark:bg-white/[0.06] flex items-center justify-center text-[#20202B] dark:text-white hover:bg-[#B7E51A] hover:text-[#191927] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit Employee"
                            aria-label={`Edit ${emp.fullName}`}
                            onClick={() => openEditModal(emp)}
                            className="w-8 h-8 rounded-lg bg-[#F3F5F7] dark:bg-white/[0.06] flex items-center justify-center text-[#20202B] dark:text-white hover:bg-[#A77BEA] hover:text-white cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete Employee"
                            aria-label={`Delete ${emp.fullName}`}
                            onClick={() => handleDelete(emp)}
                            className="w-8 h-8 rounded-lg bg-[#F3F5F7] dark:bg-white/[0.06] flex items-center justify-center text-[#85858F] hover:bg-rose-500 hover:text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between pt-4 mt-2 border-t border-black/[0.06] dark:border-white/[0.08] text-xs text-[#85858F]">
          <span className="tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
              className="px-3 py-1.5 rounded-full bg-[#F3F5F7] dark:bg-white/[0.06] disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-full bg-[#F3F5F7] dark:bg-white/[0.06] disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ADD / EDIT EMPLOYEE MODAL */}
      {formOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setFormOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit Employee' : 'Add Employee'}
        >
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-black/10 dark:border-white/10 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                {editing ? `Edit ${editing.fullName}` : 'Add New Employee'}
              </h2>
              <button
                type="button"
                aria-label="Close employee form"
                onClick={() => setFormOpen(false)}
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
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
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
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">Designation</label>
                <input
                  type="text"
                  required
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#85858F] mb-1">
                  Years of Experience
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={45}
                  required
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(Number(e.target.value))}
                  className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
              {editing && (
                <div>
                  <label className="block text-xs font-medium text-[#85858F] mb-1">
                    Availability Status
                  </label>
                  <select
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
                    className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    <option value="Available">Available</option>
                    <option value="Partially Allocated">Partially Allocated</option>
                    <option value="Fully Allocated">Fully Allocated</option>
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">
                Certifications (comma-separated)
              </label>
              <input
                type="text"
                value={certificationsText}
                onChange={(e) => setCertificationsText(e.target.value)}
                placeholder="AWS Solutions Architect, Google UX Certificate"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">
                Previous Projects (comma-separated)
              </label>
              <input
                type="text"
                value={prevProjectsText}
                onChange={(e) => setPrevProjectsText(e.target.value)}
                placeholder="Design Token Core, Partner API Hub"
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#85858F] mb-1">Bio / Summary</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full text-sm rounded-xl px-3 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#20202B] dark:text-white">
                Skill Matrix & Proficiency (0–100)
              </label>
              <div className="max-h-48 overflow-y-auto space-y-2 pr-1 border border-black/[0.06] dark:border-white/[0.08] rounded-xl p-3">
                {skills.map((skill) => {
                  const chosen = selectedSkills.find((s) => s.skillId === skill.id);
                  return (
                    <div key={skill.id} className="flex items-center justify-between gap-3 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={Boolean(chosen)}
                          onChange={() => toggleSkillSelection(skill.id)}
                          className="accent-[#191927] dark:accent-[#B7E51A]"
                        />
                        <span className="truncate text-[#20202B] dark:text-white font-medium">
                          {skill.name}
                        </span>
                        <span className="text-[11px] text-[#85858F] shrink-0">
                          {skill.type}
                        </span>
                      </label>
                      {chosen && (
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={chosen.proficiency}
                            onChange={(e) => updateSkillProf(skill.id, Number(e.target.value))}
                            className="w-24 accent-[#B7E51A]"
                          />
                          <span className="w-9 text-right font-mono tabular-nums text-[#20202B] dark:text-white">
                            {chosen.proficiency}%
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
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F3F5F7] dark:bg-white/10 text-[#20202B] dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Employee'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
