import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { MoreVertical, Scale, Search, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ActivityType, AvailabilityStatus, Employee, ExperienceLevel } from '../types';
import { Avatar } from './Avatar';

interface DashboardPageProps {
  onViewEmployee: (emp: Employee) => void;
  onEditEmployee: (emp: Employee) => void;
}

type SkillMode = 'overall' | 'hard' | 'soft';

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onViewEmployee,
  onEditEmployee,
}) => {
  const {
    employees,
    skills,
    activityLogs,
    setActiveNav,
    setMatchingSubTab,
    darkMode,
  } = useApp();

  // Left section filters
  const [empSearchOpen, setEmpSearchOpen] = useState(false);
  const [empSearch, setEmpSearch] = useState('');
  const [empFilterOpen, setEmpFilterOpen] = useState(false);
  const [empDeptFilter, setEmpDeptFilter] = useState<string>('All');
  const [empExpFilter, setEmpExpFilter] = useState<string>('All');
  const [empAvailFilter, setEmpAvailFilter] = useState<string>('All');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Center section filters
  const [skillMode, setSkillMode] = useState<SkillMode>('overall');
  const [showTargetOverlay, setShowTargetOverlay] = useState(true);
  const [radarFilterOpen, setRadarFilterOpen] = useState(false);
  const [radarDept, setRadarDept] = useState('All');
  const [radarExp, setRadarExp] = useState('All');
  const [radarDesig, setRadarDesig] = useState('All');

  // Right section filters
  const [actSearchOpen, setActSearchOpen] = useState(false);
  const [actSearch, setActSearch] = useState('');
  const [actFilterOpen, setActFilterOpen] = useState(false);
  const [actTypeFilter, setActTypeFilter] = useState<ActivityType | 'all'>('all');

  const empFilterRef = useRef<HTMLDivElement>(null);
  const radarFilterRef = useRef<HTMLDivElement>(null);
  const actFilterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setEmpFilterOpen(false);
        setRadarFilterOpen(false);
        setActFilterOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (empFilterOpen && empFilterRef.current && target && !empFilterRef.current.contains(target)) {
        setEmpFilterOpen(false);
      }
      if (radarFilterOpen && radarFilterRef.current && target && !radarFilterRef.current.contains(target)) {
        setRadarFilterOpen(false);
      }
      if (actFilterOpen && actFilterRef.current && target && !actFilterRef.current.contains(target)) {
        setActFilterOpen(false);
      }
      if (openMenuId && target && !target.closest('[data-emp-menu]')) {
        setOpenMenuId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [empFilterOpen, radarFilterOpen, actFilterOpen, openMenuId]);

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(employees.map((e) => e.department)))],
    [employees]
  );
  const designations = useMemo(
    () => ['All', ...Array.from(new Set(employees.map((e) => e.designation)))],
    [employees]
  );

  // Donut counts
  const distributionData = useMemo(() => {
    const junior = employees.filter((e) => e.experienceLevel === 'Junior').length;
    const mid = employees.filter((e) => e.experienceLevel === 'Mid-Level').length;
    const senior = employees.filter((e) => e.experienceLevel === 'Senior').length;
    return [
      { name: 'Junior', value: junior, color: '#F5B82E' },
      { name: 'Middle', value: mid, color: '#A77BEA' },
      { name: 'Senior', value: senior, color: '#B7E51A' },
    ];
  }, [employees]);

  const skillById = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);

  // Filtered employee list (Left column)
  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((emp) => {
      if (empDeptFilter !== 'All' && emp.department !== empDeptFilter) return false;
      if (empExpFilter !== 'All' && emp.experienceLevel !== (empExpFilter as ExperienceLevel))
        return false;
      if (empAvailFilter !== 'All' && emp.availability !== (empAvailFilter as AvailabilityStatus))
        return false;
      if (q) {
        const skillNames = emp.skills
          .map((s) => skillById.get(s.skillId)?.name.toLowerCase() ?? '')
          .join(' ');
        const hay = `${emp.fullName} ${emp.designation} ${emp.department} ${skillNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [employees, empDeptFilter, empExpFilter, empAvailFilter, empSearch, skillById]);

  // Filtered cohort for Radar Chart (Center column)
  const radarCohort = useMemo(() => {
    return employees.filter((emp) => {
      if (radarDept !== 'All' && emp.department !== radarDept) return false;
      if (radarExp !== 'All' && emp.experienceLevel !== radarExp) return false;
      if (radarDesig !== 'All' && emp.designation !== radarDesig) return false;
      return true;
    });
  }, [employees, radarDept, radarExp, radarDesig]);

  const radarData = useMemo(() => {
    const avgByCategories = (cats: string[], fallback = 72) => {
      if (radarCohort.length === 0) return 0;
      const values: number[] = [];
      for (const emp of radarCohort) {
        const matching = emp.skills.filter((es) => {
          const sk = skillById.get(es.skillId);
          return sk && cats.includes(sk.category);
        });
        if (matching.length > 0) {
          values.push(matching.reduce((a, b) => a + b.proficiency, 0) / matching.length);
        }
      }
      if (values.length === 0) return fallback;
      return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
    };

    if (skillMode === 'hard') {
      return [
        { axis: 'Programming', score: avgByCategories(['Programming Languages']), target: 86 },
        { axis: 'Frontend UI', score: avgByCategories(['Frontend Development', 'UI/UX Design']), target: 85 },
        { axis: 'Backend APIs', score: avgByCategories(['Backend Development']), target: 84 },
        { axis: 'Databases', score: avgByCategories(['Database Management']), target: 82 },
        { axis: 'Cloud Infra', score: avgByCategories(['Cloud Computing']), target: 84 },
        { axis: 'AI & Data', score: avgByCategories(['Artificial Intelligence', 'Data Science']), target: 86 },
      ];
    }

    if (skillMode === 'soft') {
      return [
        { axis: 'Communication', score: avgByCategories(['Communication']), target: 88 },
        { axis: 'Leadership', score: avgByCategories(['Leadership']), target: 85 },
        { axis: 'Problem Solving', score: avgByCategories(['Problem Solving']), target: 87 },
        { axis: 'Stakeholder Mgmt', score: avgByCategories(['Communication', 'Leadership']), target: 85 },
        { axis: 'Research & Analysis', score: avgByCategories(['Problem Solving']), target: 84 },
        { axis: 'Agile Delivery', score: avgByCategories(['Leadership', 'Communication']), target: 86 },
      ];
    }

    return [
      { axis: 'Programming Skills', score: avgByCategories(['Programming Languages']), target: 86 },
      { axis: 'Communication', score: avgByCategories(['Communication']), target: 88 },
      { axis: 'Problem Solving', score: avgByCategories(['Problem Solving']), target: 87 },
      { axis: 'Leadership', score: avgByCategories(['Leadership']), target: 84 },
      { axis: 'Project Management', score: avgByCategories(['Leadership', 'Communication']), target: 85 },
      {
        axis: 'Technical Skills',
        score: avgByCategories([
          'Frontend Development',
          'Backend Development',
          'Cloud Computing',
          'Database Management',
          'UI/UX Design',
          'Data Science',
          'Artificial Intelligence',
        ]),
        target: 86,
      },
    ];
  }, [radarCohort, skillMode, skillById]);

  const radarOverallAvg = useMemo(() => {
    if (radarData.length === 0) return 0;
    return Math.round(radarData.reduce((s, d) => s + d.score, 0) / radarData.length);
  }, [radarData]);

  // Filtered activity feed (Right column)
  const filteredActivities = useMemo(() => {
    const q = actSearch.trim().toLowerCase();
    return activityLogs.filter((act) => {
      if (actTypeFilter !== 'all' && act.actionType !== actTypeFilter) return false;
      if (q) {
        const hay = `${act.employeeName} ${act.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activityLogs, actTypeFilter, actSearch]);

  const groupedActivities = useMemo(() => {
    const groups: { dateLabel: string; items: typeof filteredActivities }[] = [];
    for (const item of filteredActivities) {
      const existing = groups.find((g) => g.dateLabel === item.dateLabel);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ dateLabel: item.dateLabel, items: [item] });
      }
    }
    return groups;
  }, [filteredActivities]);

  const availabilityTextColor = (status: AvailabilityStatus) => {
    if (status === 'Available') return 'text-emerald-700 dark:text-emerald-400';
    if (status === 'Partially Allocated') return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-700 dark:text-rose-400';
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT SECTION — Employee Overview */}
        <section className="lg:col-span-3 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
              Employee Overview
            </h2>
            <button
              type="button"
              onClick={() => setActiveNav('employees')}
              className="text-xs font-medium text-[#85858F] hover:text-[#20202B] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              View all
            </button>
          </div>

          {/* Donut + Legend */}
          <div className="flex items-center gap-4 mb-6">
            <div className="relative w-32 h-32 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={38}
                    outerRadius={56}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {distributionData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [`${val ?? 0} employees`, String(name ?? '')]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: 'none',
                      backgroundColor: darkMode ? '#191927' : '#ffffff',
                      color: darkMode ? '#ffffff' : '#191927',
                      fontSize: '12px',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-display text-xl font-bold text-[#20202B] dark:text-white tabular-nums">
                  {employees.length}
                </span>
                <span className="text-[10px] text-[#85858F]">Total</span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5">
              {distributionData.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-[4px] shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[#85858F] dark:text-[#A3A3B2] text-xs font-medium">
                      {item.name}(s)
                    </span>
                  </div>
                  <span className="font-display font-bold text-[#20202B] dark:text-white tabular-nums">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Employee List Header */}
          <div className="flex items-center justify-between gap-2 mb-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
            <h3 className="font-display text-sm font-bold text-[#20202B] dark:text-white">
              Team members
            </h3>
            <div ref={empFilterRef} className="flex items-center gap-1.5 relative">
              <button
                type="button"
                aria-label="Search employees"
                onClick={() => setEmpSearchOpen((v) => !v)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  empSearchOpen || empSearch
                    ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                    : 'bg-[#F3F5F7] dark:bg-white/[0.06] text-[#20202B] dark:text-white/80 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Filter employees"
                onClick={() => setEmpFilterOpen((v) => !v)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  empFilterOpen || empDeptFilter !== 'All' || empExpFilter !== 'All' || empAvailFilter !== 'All'
                    ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                    : 'bg-[#F3F5F7] dark:bg-white/[0.06] text-[#20202B] dark:text-white/80 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              {empFilterOpen && (
                <div className="absolute right-0 top-10 z-30 w-60 bg-white dark:bg-[#232334] rounded-2xl p-3.5 shadow-xl border border-black/10 dark:border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#20202B] dark:text-white">
                      Filter Members
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEmpDeptFilter('All');
                        setEmpExpFilter('All');
                        setEmpAvailFilter('All');
                      }}
                      className="text-[11px] text-[#85858F] hover:text-[#20202B] dark:hover:text-white cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                  <select
                    aria-label="Filter by department"
                    value={empDeptFilter}
                    onChange={(e) => setEmpDeptFilter(e.target.value)}
                    className="w-full text-xs rounded-lg px-2.5 py-1.5 bg-[#F3F5F7] dark:bg-[#191927] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        Dept: {d}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter by experience"
                    value={empExpFilter}
                    onChange={(e) => setEmpExpFilter(e.target.value)}
                    className="w-full text-xs rounded-lg px-2.5 py-1.5 bg-[#F3F5F7] dark:bg-[#191927] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    <option value="All">Level: All</option>
                    <option value="Junior">Junior</option>
                    <option value="Mid-Level">Mid-Level</option>
                    <option value="Senior">Senior</option>
                  </select>
                  <select
                    aria-label="Filter by availability"
                    value={empAvailFilter}
                    onChange={(e) => setEmpAvailFilter(e.target.value)}
                    className="w-full text-xs rounded-lg px-2.5 py-1.5 bg-[#F3F5F7] dark:bg-[#191927] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    <option value="All">Availability: All</option>
                    <option value="Available">Available</option>
                    <option value="Partially Allocated">Partially Allocated</option>
                    <option value="Fully Allocated">Fully Allocated</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {empSearchOpen && (
            <div className="relative mb-3">
              <input
                type="text"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Search name, role, or skill..."
                className="w-full text-xs rounded-xl pl-3 pr-8 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[#B7E51A]"
              />
              {empSearch && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setEmpSearch('')}
                  className="absolute right-2.5 top-2 text-[#85858F] hover:text-[#20202B] dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Employee List */}
          <div className="space-y-3 overflow-y-auto max-h-[420px] pr-1">
            {filteredEmployees.length === 0 ? (
              <div className="text-xs text-[#85858F] py-6 text-center space-y-2.5">
                <p>No employees match the selected filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setEmpSearch('');
                    setEmpDeptFilter('All');
                    setEmpExpFilter('All');
                    setEmpAvailFilter('All');
                  }}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredEmployees.map((emp) => {
                const topSkills = [...emp.skills]
                  .sort((a, b) => b.proficiency - a.proficiency)
                  .slice(0, 2)
                  .map((s) => skillById.get(s.skillId)?.name)
                  .filter(Boolean)
                  .join(', ');

                return (
                  <div
                    key={emp.id}
                    className="relative flex items-start justify-between gap-2.5 py-2 border-b border-black/[0.04] dark:border-white/[0.05] last:border-b-0"
                  >
                    <button
                      type="button"
                      onClick={() => onViewEmployee(emp)}
                      className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <Avatar src={emp.avatar} name={emp.fullName} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#20202B] dark:text-white group-hover:underline truncate">
                          {emp.fullName}
                        </p>
                        <p className="text-xs text-[#85858F] truncate">
                          {emp.designation} · {emp.experienceLevel}
                        </p>
                        <p className="text-[11px] text-[#85858F] truncate mt-0.5">
                          <span>{topSkills || emp.department}</span>
                          <span aria-hidden="true"> · </span>
                          <span className={`font-medium ${availabilityTextColor(emp.availability)}`}>
                            {emp.availability}
                          </span>
                        </p>
                      </div>
                    </button>

                    <div data-emp-menu className="relative shrink-0">
                      <button
                        type="button"
                        aria-label={`Actions for ${emp.fullName}`}
                        onClick={() =>
                          setOpenMenuId((cur) => (cur === emp.id ? null : emp.id))
                        }
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[#85858F] hover:text-[#20202B] dark:hover:text-white hover:bg-[#F3F5F7] dark:hover:bg-white/10 cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {openMenuId === emp.id && (
                        <div
                          className="absolute right-0 top-8 z-30 w-44 bg-white dark:bg-[#232334] rounded-xl py-1.5 shadow-lg border border-black/10 dark:border-white/10 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onViewEmployee(emp);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#F3F5F7] dark:hover:bg-white/10 text-[#20202B] dark:text-white cursor-pointer"
                          >
                            View Full Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onEditEmployee(emp);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#F3F5F7] dark:hover:bg-white/10 text-[#20202B] dark:text-white cursor-pointer"
                          >
                            Edit Employee
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setMatchingSubTab('matcher');
                              setActiveNav('matching');
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#F3F5F7] dark:hover:bg-white/10 text-[#20202B] dark:text-white cursor-pointer"
                          >
                            Match to Project
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* CENTER SECTION — Team Skills Analytics */}
        <section className="lg:col-span-6 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
              Team Skills Analytics
            </h2>

            <div ref={radarFilterRef} className="flex items-center gap-2 relative">
              {/* Segmented Filter */}
              <div className="flex items-center gap-1 p-1 bg-[#F3F5F7] dark:bg-white/[0.06] rounded-full">
                {(
                  [
                    { id: 'overall', label: 'Overall' },
                    { id: 'hard', label: 'Hard Skills' },
                    { id: 'soft', label: 'Soft Skills' },
                  ] as const
                ).map((tab) => {
                  const active = skillMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSkillMode(tab.id)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] font-semibold'
                          : 'text-[#85858F] hover:text-[#20202B] dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                aria-label="Filter radar analytics"
                onClick={() => setRadarFilterOpen((v) => !v)}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  radarFilterOpen || radarDept !== 'All' || radarExp !== 'All' || radarDesig !== 'All'
                    ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                    : 'bg-[#F3F5F7] dark:bg-white/[0.06] text-[#20202B] dark:text-white/80 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                title="Toggle target benchmark overlay"
                aria-label="Toggle target benchmark comparison"
                onClick={() => setShowTargetOverlay((v) => !v)}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  showTargetOverlay
                    ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                    : 'bg-[#F3F5F7] dark:bg-white/[0.06] text-[#20202B] dark:text-white/80 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <Scale className="w-4 h-4" />
              </button>

              {radarFilterOpen && (
                <div className="absolute right-0 top-11 z-30 w-64 bg-white dark:bg-[#232334] rounded-2xl p-4 shadow-xl border border-black/10 dark:border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#20202B] dark:text-white">
                      Cohort Filters
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRadarDept('All');
                        setRadarExp('All');
                        setRadarDesig('All');
                      }}
                      className="text-[11px] text-[#85858F] hover:text-[#20202B] dark:hover:text-white cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                  <select
                    aria-label="Radar department filter"
                    value={radarDept}
                    onChange={(e) => setRadarDept(e.target.value)}
                    className="w-full text-xs rounded-lg px-2.5 py-1.5 bg-[#F3F5F7] dark:bg-[#191927] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        Department: {d}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Radar designation filter"
                    value={radarDesig}
                    onChange={(e) => setRadarDesig(e.target.value)}
                    className="w-full text-xs rounded-lg px-2.5 py-1.5 bg-[#F3F5F7] dark:bg-[#191927] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    {designations.map((d) => (
                      <option key={d} value={d}>
                        Role: {d}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Radar experience filter"
                    value={radarExp}
                    onChange={(e) => setRadarExp(e.target.value)}
                    className="w-full text-xs rounded-lg px-2.5 py-1.5 bg-[#F3F5F7] dark:bg-[#191927] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    <option value="All">Experience: All Levels</option>
                    <option value="Junior">Junior</option>
                    <option value="Mid-Level">Mid-Level</option>
                    <option value="Senior">Senior</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Radar Chart */}
          <div className="flex-1 w-full min-w-0 min-h-[380px] flex items-center justify-center">
            {radarCohort.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-sm text-[#85858F] mb-2">
                  No employees match the selected radar cohort filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRadarDept('All');
                    setRadarExp('All');
                    setRadarDesig('All');
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-full bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
                >
                  Reset Cohort Filters
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={390}>
                <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
                  <PolarGrid
                    stroke={darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(25,25,39,0.1)'}
                  />
                  <PolarAngleAxis
                    dataKey="axis"
                    tick={{
                      fill: darkMode ? '#D4D4DF' : '#20202B',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  />
                  <PolarRadiusAxis
                    angle={90}
                    domain={[0, 100]}
                    tickCount={6}
                    tick={{
                      fill: '#85858F',
                      fontSize: 10,
                    }}
                    axisLine={false}
                  />
                  {showTargetOverlay && (
                    <Radar
                      name="Target Benchmark"
                      dataKey="target"
                      stroke={darkMode ? '#A77BEA' : '#191927'}
                      strokeWidth={1.8}
                      strokeDasharray="4 4"
                      fill="transparent"
                      dot={{ r: 3.5, fill: darkMode ? '#A77BEA' : '#191927' }}
                    />
                  )}
                  <Radar
                    name="Team Proficiency"
                    dataKey="score"
                    stroke="#84B800"
                    strokeWidth={2.5}
                    fill="#B7E51A"
                    fillOpacity={0.45}
                    dot={{ r: 4, fill: '#6D9900', strokeWidth: 0 }}
                  />
                  <Tooltip
                    formatter={(value, name) => [`${value ?? 0} / 100`, String(name ?? '')]}
                    contentStyle={{
                      borderRadius: '14px',
                      border: 'none',
                      backgroundColor: darkMode ? '#191927' : '#ffffff',
                      color: darkMode ? '#ffffff' : '#191927',
                      fontSize: '12px',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Bottom Chart Legend & Quick Action */}
          <div className="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-[#85858F]">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#B7E51A] inline-block" />
                <span>Team Avg:</span>
                <strong className="text-[#20202B] dark:text-white tabular-nums">
                  {radarOverallAvg}/100
                </strong>
              </span>
              {showTargetOverlay && (
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-[#191927] dark:border-[#A77BEA] inline-block" />
                  <span>Target Benchmark</span>
                </span>
              )}
              <span className="tabular-nums">
                Cohort: {radarCohort.length} member{radarCohort.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveNav('skill-gaps')}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#F3F5F7] dark:bg-white/[0.08] text-[#20202B] dark:text-white hover:bg-[#B7E51A] hover:text-[#191927] transition-colors cursor-pointer whitespace-nowrap"
              >
                Skill Gap Analysis
              </button>
              <button
                type="button"
                onClick={() => {
                  setMatchingSubTab('matcher');
                  setActiveNav('matching');
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
              >
                Launch AI Matching
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT SECTION — Team Activity */}
        <section className="lg:col-span-3 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
              Team Activity
            </h2>
            <div ref={actFilterRef} className="flex items-center gap-1.5 relative">
              <button
                type="button"
                aria-label="Search activity"
                onClick={() => setActSearchOpen((v) => !v)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  actSearchOpen || actSearch
                    ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                    : 'bg-[#F3F5F7] dark:bg-white/[0.06] text-[#20202B] dark:text-white/80 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Filter activity"
                onClick={() => setActFilterOpen((v) => !v)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  actFilterOpen || actTypeFilter !== 'all'
                    ? 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                    : 'bg-[#F3F5F7] dark:bg-white/[0.06] text-[#20202B] dark:text-white/80 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              {actFilterOpen && (
                <div className="absolute right-0 top-10 z-30 w-52 bg-white dark:bg-[#232334] rounded-2xl p-3 shadow-xl border border-black/10 dark:border-white/10 space-y-2">
                  <span className="text-xs font-semibold text-[#20202B] dark:text-white block">
                    Activity Type
                  </span>
                  <select
                    aria-label="Filter by activity type"
                    value={actTypeFilter}
                    onChange={(e) => setActTypeFilter(e.target.value as ActivityType | 'all')}
                    className="w-full text-xs rounded-lg px-2.5 py-1.5 bg-[#F3F5F7] dark:bg-[#191927] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10"
                  >
                    <option value="all">All Activities</option>
                    <option value="joined">Employee Joined</option>
                    <option value="skill_updated">Skill Updated</option>
                    <option value="project_assigned">Project Assigned</option>
                    <option value="task_completed">Task Completed</option>
                    <option value="availability_changed">Availability Changed</option>
                    <option value="allocation_updated">Allocation Updated</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {actSearchOpen && (
            <div className="relative mb-3">
              <input
                type="text"
                value={actSearch}
                onChange={(e) => setActSearch(e.target.value)}
                placeholder="Search activity feed..."
                className="w-full text-xs rounded-xl pl-3 pr-8 py-2 bg-[#F3F5F7] dark:bg-[#131320] text-[#20202B] dark:text-white border border-black/5 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[#B7E51A]"
              />
              {actSearch && (
                <button
                  type="button"
                  aria-label="Clear activity search"
                  onClick={() => setActSearch('')}
                  className="absolute right-2.5 top-2 text-[#85858F] hover:text-[#20202B] dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="space-y-5 overflow-y-auto max-h-[540px] pr-1">
            {groupedActivities.length === 0 ? (
              <div className="text-xs text-[#85858F] py-8 text-center space-y-2.5">
                <p>No matching activity records found.</p>
                <button
                  type="button"
                  onClick={() => {
                    setActSearch('');
                    setActTypeFilter('all');
                  }}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              groupedActivities.map((group) => (
                <div key={group.dateLabel} className="space-y-3">
                  <p className="text-xs font-medium text-[#85858F]">{group.dateLabel}</p>
                  <div className="space-y-3.5">
                    {group.items.map((item) => (
                      <div key={item.id} className="flex items-start gap-3">
                        <Avatar
                          src={item.employeeAvatar}
                          name={item.employeeName}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-sm font-semibold text-[#20202B] dark:text-white truncate">
                              {item.employeeName}
                            </p>
                            <span className="text-xs font-mono text-[#85858F] tabular-nums shrink-0">
                              {item.timestamp}
                            </span>
                          </div>
                          <p className="text-xs text-[#85858F] leading-relaxed mt-0.5">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
