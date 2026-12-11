import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ReportsPage: React.FC = () => {
  const { employees, projects, skills, allocations, skillGaps, darkMode, pushToast } = useApp();

  const kpis = useMemo(() => {
    const activeProjects = projects.filter((p) => p.status === 'Active').length;
    const availableCount = employees.filter((e) => e.availability === 'Available').length;
    const avgMatchScore = allocations.length
      ? Math.round(allocations.reduce((s, a) => s + a.matchScore, 0) / allocations.length)
      : 0;
    const utilizationRate = employees.length
      ? Math.round(employees.reduce((s, e) => s + e.allocatedPercent, 0) / employees.length)
      : 0;
    const criticalGaps = skillGaps.filter((g) => g.gap > 5).length;

    return {
      totalEmployees: employees.length,
      activeProjects,
      avgMatchScore,
      utilizationRate,
      availableCount,
      criticalGaps,
    };
  }, [employees, projects, allocations, skillGaps]);

  const expDistribution = useMemo(
    () => [
      {
        name: 'Junior',
        value: employees.filter((e) => e.experienceLevel === 'Junior').length,
        color: '#F5B82E',
      },
      {
        name: 'Mid-Level',
        value: employees.filter((e) => e.experienceLevel === 'Mid-Level').length,
        color: '#A77BEA',
      },
      {
        name: 'Senior',
        value: employees.filter((e) => e.experienceLevel === 'Senior').length,
        color: '#B7E51A',
      },
    ],
    [employees]
  );

  const deptDistribution = useMemo(() => {
    const depts = Array.from(new Set(employees.map((e) => e.department)));
    return depts.map((dept) => {
      const deptEmps = employees.filter((e) => e.department === dept);
      const avgUtil = deptEmps.length
        ? Math.round(deptEmps.reduce((s, e) => s + e.allocatedPercent, 0) / deptEmps.length)
        : 0;
      const allProfs = deptEmps.flatMap((e) => e.skills.map((sk) => sk.proficiency));
      const avgSkill = allProfs.length
        ? Math.round(allProfs.reduce((a, b) => a + b, 0) / allProfs.length)
        : 0;
      return {
        department: dept,
        headcount: deptEmps.length,
        utilization: avgUtil,
        avgSkill,
      };
    });
  }, [employees]);

  const projectAllocationStats = useMemo(() => {
    return projects.map((p) => {
      const assigned = allocations.filter(
        (a) => a.projectId === p.id && a.status !== 'Completed'
      ).length;
      return {
        name: p.name.length > 16 ? `${p.name.slice(0, 15)}…` : p.name,
        assigned,
        target: p.requiredTeamSize,
      };
    });
  }, [projects, allocations]);

  const exportCsv = () => {
    if (employees.length === 0) {
      pushToast('info', 'No employee records to export.');
      return;
    }
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Employee Code',
      'Full Name',
      'Email',
      'Department',
      'Designation',
      'Experience Level',
      'Years Experience',
      'Availability',
      'Allocated %',
      'Skill Count',
    ];

    const rows = employees.map((e) => [
      e.employeeCode,
      e.fullName,
      e.email,
      e.department,
      e.designation,
      e.experienceLevel,
      e.experienceYears,
      e.availability,
      e.allocatedPercent,
      e.skills.length,
    ]);

    const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join(
      '\n'
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'skillmatch-ai-workforce-report.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast('success', 'CSV report downloaded.');
  };

  const exportPdf = () => {
    window.print();
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-5">
      {/* Header + Export Actions */}
      <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-[#20202B] dark:text-white">
            Executive Reports & Workforce Analytics
          </h1>
          <p className="text-xs text-[#85858F] mt-0.5">
            Organization-wide utilization, matching quality, project staffing, and department skill readiness
          </p>
        </div>

        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F3F5F7] dark:bg-white/10 text-[#20202B] dark:text-white hover:bg-[#B7E51A] hover:text-[#191927] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={exportPdf}
            className="px-4 py-2 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Total Employees', value: kpis.totalEmployees },
          { label: 'Active Projects', value: kpis.activeProjects },
          { label: 'Avg Match Score', value: `${kpis.avgMatchScore}%` },
          { label: 'Utilization Rate', value: `${kpis.utilizationRate}%` },
          { label: 'Available Talent', value: kpis.availableCount },
          { label: 'Skill Gaps (>5 pts)', value: kpis.criticalGaps },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-[#1B1B29] rounded-[20px] p-4 shadow-sm border border-black/[0.04] dark:border-white/[0.06]"
          >
            <p className="text-xs text-[#85858F]">{kpi.label}</p>
            <p className="font-display text-2xl font-bold text-[#20202B] dark:text-white mt-1 tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Employee Distribution Donut */}
        <section className="lg:col-span-4 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white mb-4">
            Employee Experience Distribution
          </h2>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={expDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                  stroke="none"
                >
                  {expDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    backgroundColor: darkMode ? '#191927' : '#ffffff',
                    color: darkMode ? '#ffffff' : '#191927',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-5 text-xs mt-2 tabular-nums">
            {expDistribution.map((e) => (
              <span key={e.name} className="flex items-center gap-1.5 text-[#85858F]">
                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: e.color }} />
                {e.name}: <strong className="text-[#20202B] dark:text-white">{e.value}</strong>
              </span>
            ))}
          </div>
        </section>

        {/* Department Utilization & Skill Distribution */}
        <section className="lg:col-span-8 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white mb-4">
            Department Utilization vs Avg Skill Proficiency
          </h2>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptDistribution} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}
                />
                <XAxis dataKey="department" tick={{ fill: '#85858F', fontSize: 11 }} />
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
                <Bar dataKey="utilization" name="Utilization %" fill="#A77BEA" radius={[6, 6, 0, 0]} />
                <Bar dataKey="avgSkill" name="Avg Skill Proficiency" fill="#B7E51A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Project Allocation Fill Rate */}
        <section className="lg:col-span-12 min-w-0 bg-white dark:bg-[#1B1B29] rounded-[24px] p-5 sm:p-6 shadow-sm border border-black/[0.04] dark:border-white/[0.06]">
          <h2 className="font-display text-base font-bold text-[#20202B] dark:text-white mb-4">
            Project Staffing Progress ({skills.length} tracked organizational skills)
          </h2>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={projectAllocationStats}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}
                />
                <XAxis dataKey="name" tick={{ fill: '#85858F', fontSize: 11 }} />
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
                <Bar dataKey="assigned" name="Assigned Members" fill="#B7E51A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="target" name="Target Team Size" fill="#F5B82E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
};
