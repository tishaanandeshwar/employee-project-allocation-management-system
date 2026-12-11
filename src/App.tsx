import React, { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { TopNav } from './components/TopNav';
import { DashboardPage } from './components/DashboardPage';
import { EmployeesPage } from './components/EmployeesPage';
import { SkillsPage } from './components/SkillsPage';
import { ProjectsPage } from './components/ProjectsPage';
import { MatchingWorkspacePage } from './components/MatchingWorkspacePage';
import { SkillGapAnalysisPage } from './components/SkillGapAnalysisPage';
import { ReportsPage } from './components/ReportsPage';
import { EmployeeProfileModal } from './components/EmployeeProfileModal';
import { AuthModal } from './components/AuthModal';
import { Overlays } from './components/Overlays';
import type { Employee } from './types';

class WorkspaceErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err.message || 'An unexpected display error occurred.' };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Captured cleanly by boundary
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F3F5F7] dark:bg-[#11111B] p-4">
          <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-8 max-w-md text-center space-y-4 shadow-sm border border-black/5 dark:border-white/10">
            <h1 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
              Something went wrong
            </h1>
            <p className="text-xs text-[#85858F] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-5 py-2.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
            >
              Restore Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function WorkspaceShell() {
  const {
    employees,
    loading,
    error,
    activeNav,
    setActiveNav,
    refreshWorkspace,
    user,
    authStatus,
    openAuthModal,
  } = useApp();

  const [viewedEmployeeId, setViewedEmployeeId] = useState<string | null>(null);
  const [editEmployeeTarget, setEditEmployeeTarget] = useState<Employee | null>(null);

  const viewedEmployee = viewedEmployeeId
    ? employees.find((e) => e.id === viewedEmployeeId) ?? null
    : null;

  const handleEditFromAnywhere = (emp: Employee) => {
    setEditEmployeeTarget(emp);
    setActiveNav('employees');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F5F7] dark:bg-[#11111B]">
        <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] px-8 py-6 shadow-sm text-sm text-[#85858F]">
          Loading SKILLMATCH AI workspace...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F5F7] dark:bg-[#11111B] p-4">
        <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] p-8 max-w-md text-center space-y-4 shadow-sm">
          <h1 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
            Unable to Load Workspace
          </h1>
          <p className="text-xs text-[#85858F]">{error}</p>
          <button
            type="button"
            onClick={() => void refreshWorkspace()}
            className="px-5 py-2.5 rounded-full text-xs font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F5F7] dark:bg-[#11111B] text-[#20202B] dark:text-[#F1F3F6] pb-10 transition-colors">
      <TopNav />

      {/* Subtle Auth Prompt Strip when unauthenticated */}
      {!user && (
        <div className="no-print w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-2">
          <div className="bg-white/80 dark:bg-[#1B1B29]/90 rounded-2xl px-4 py-2.5 border border-black/[0.05] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#85858F]">
              {authStatus.adminClaimed
                ? 'Viewing organization analytics. Sign in to create, edit, or allocate resources.'
                : 'First-time setup: Claim the workspace Admin account to unlock editing and AI allocations.'}
            </span>
            <button
              type="button"
              onClick={() => openAuthModal(authStatus.adminClaimed ? 'login' : 'claim-admin')}
              className="px-3.5 py-1.5 rounded-full font-semibold bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927] cursor-pointer whitespace-nowrap"
            >
              {authStatus.adminClaimed ? 'Sign In / Register' : 'Claim Admin Access'}
            </button>
          </div>
        </div>
      )}

      <main>
        {activeNav === 'dashboard' && (
          <DashboardPage
            onViewEmployee={(emp) => setViewedEmployeeId(emp.id)}
            onEditEmployee={handleEditFromAnywhere}
          />
        )}
        {activeNav === 'employees' && (
          <EmployeesPage
            onViewEmployee={(emp) => setViewedEmployeeId(emp.id)}
            externalEditEmployee={editEmployeeTarget}
            onClearExternalEdit={() => setEditEmployeeTarget(null)}
          />
        )}
        {activeNav === 'skills' && <SkillsPage />}
        {activeNav === 'projects' && <ProjectsPage />}
        {activeNav === 'matching' && <MatchingWorkspacePage />}
        {activeNav === 'skill-gaps' && <SkillGapAnalysisPage />}
        {activeNav === 'reports' && <ReportsPage />}
      </main>

      <EmployeeProfileModal
        employee={viewedEmployee}
        onClose={() => setViewedEmployeeId(null)}
        onEdit={handleEditFromAnywhere}
      />
      <AuthModal />
      <Overlays />
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceErrorBoundary>
      <AppProvider>
        <WorkspaceShell />
      </AppProvider>
    </WorkspaceErrorBoundary>
  );
}
