import React, { useEffect } from 'react';
import { Award, Briefcase, Mail, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Employee } from '../types';
import { Avatar } from './Avatar';

interface EmployeeProfileModalProps {
  employee: Employee | null;
  onClose: () => void;
  onEdit: (emp: Employee) => void;
}

export const EmployeeProfileModal: React.FC<EmployeeProfileModalProps> = ({
  employee,
  onClose,
  onEdit,
}) => {
  const { skills, allocations, projects } = useApp();

  useEffect(() => {
    if (!employee) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [employee, onClose]);

  if (!employee) return null;

  const skillMap = new Map(skills.map((s) => [s.id, s]));
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const currentAllocations = allocations.filter(
    (a) => a.employeeId === employee.id && a.status !== 'Completed'
  );

  const techSkills = employee.skills
    .map((es) => ({ ...es, skill: skillMap.get(es.skillId) }))
    .filter((x) => x.skill?.type === 'Technical')
    .sort((a, b) => b.proficiency - a.proficiency);

  const softSkills = employee.skills
    .map((es) => ({ ...es, skill: skillMap.get(es.skillId) }))
    .filter((x) => x.skill?.type === 'Soft')
    .sort((a, b) => b.proficiency - a.proficiency);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${employee.fullName} profile`}
    >
      <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-black/10 dark:border-white/10 p-6 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar src={employee.avatar} name={employee.fullName} size="xl" />
            <div>
              <p className="text-xs font-mono text-[#85858F]">{employee.employeeCode}</p>
              <h2 className="font-display text-xl font-bold text-[#20202B] dark:text-white">
                {employee.fullName}
              </h2>
              <p className="text-sm text-[#85858F]">
                {employee.designation} · {employee.department}
              </p>
              <p className="text-xs text-[#85858F] mt-1 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                <span>{employee.email}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{employee.experienceYears} yrs experience</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close profile"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F3F5F7] dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#20202B] dark:text-slate-200 leading-relaxed">{employee.bio}</p>

        {/* Workload & Availability */}
        <div className="p-4 rounded-2xl bg-[#F3F5F7] dark:bg-white/[0.04] space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-[#85858F]">Current Workload & Availability</span>
            <span className="font-semibold text-[#20202B] dark:text-white tabular-nums">
              {employee.availability} ({employee.allocatedPercent}% / {employee.capacityPercent}%)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${employee.allocatedPercent}%`,
                backgroundColor:
                  employee.allocatedPercent >= 90
                    ? '#EF4444'
                    : employee.allocatedPercent > 0
                    ? '#F5B82E'
                    : '#B7E51A',
              }}
            />
          </div>
          {currentAllocations.length > 0 && (
            <div className="pt-2 space-y-1.5">
              {currentAllocations.map((a) => {
                const proj = projectMap.get(a.projectId);
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between text-xs text-[#20202B] dark:text-slate-200"
                  >
                    <span>
                      <Briefcase className="w-3.5 h-3.5 inline mr-1.5 text-[#85858F]" />
                      {proj?.name ?? a.projectId} — {a.roleInProject}
                    </span>
                    <span className="font-mono tabular-nums text-[#85858F]">
                      {a.allocationPercent}% · {a.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Technical & Soft Skills */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#20202B] dark:text-white">
              Technical Skills
            </h3>
            {techSkills.length === 0 ? (
              <p className="text-xs text-[#85858F]">No technical skills listed.</p>
            ) : (
              techSkills.map((item) => (
                <div key={item.skillId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#20202B] dark:text-slate-200 font-medium">
                      {item.skill?.name}
                    </span>
                    <span className="font-mono tabular-nums text-[#85858F]">
                      {item.proficiency}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#F3F5F7] dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#B7E51A]"
                      style={{ width: `${item.proficiency}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#20202B] dark:text-white">
              Soft Skills
            </h3>
            {softSkills.length === 0 ? (
              <p className="text-xs text-[#85858F]">No soft skills listed.</p>
            ) : (
              softSkills.map((item) => (
                <div key={item.skillId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#20202B] dark:text-slate-200 font-medium">
                      {item.skill?.name}
                    </span>
                    <span className="font-mono tabular-nums text-[#85858F]">
                      {item.proficiency}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#F3F5F7] dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#A77BEA]"
                      style={{ width: `${item.proficiency}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Certifications & Previous Projects */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
          <div>
            <h4 className="text-xs font-semibold text-[#85858F] mb-2">Certifications</h4>
            {employee.certifications.length === 0 ? (
              <p className="text-xs text-[#85858F]">None recorded</p>
            ) : (
              <ul className="space-y-1 text-xs text-[#20202B] dark:text-slate-200">
                {employee.certifications.map((cert) => (
                  <li key={cert} className="flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />
                    <span>{cert}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h4 className="text-xs font-semibold text-[#85858F] mb-2">Previous Projects</h4>
            {employee.previousProjects.length === 0 ? (
              <p className="text-xs text-[#85858F]">None recorded</p>
            ) : (
              <ul className="space-y-1 text-xs text-[#20202B] dark:text-slate-200">
                {employee.previousProjects.map((proj) => (
                  <li key={proj}>• {proj}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-full bg-[#F3F5F7] dark:bg-white/10 text-[#20202B] dark:text-white cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(employee);
            }}
            className="px-4 py-2 text-xs font-semibold rounded-full bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
          >
            Edit Profile
          </button>
        </div>
      </div>
    </div>
  );
};
