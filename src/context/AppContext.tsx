import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  ActivityLog,
  Allocation,
  Employee,
  NotificationItem,
  Project,
  ProjectRequirement,
  PublicUser,
  Skill,
  SkillAssessment,
  SkillGapItem,
  CertificationGapItem,
} from '../types';

export type NavSection =
  | 'dashboard'
  | 'employees'
  | 'skills'
  | 'projects'
  | 'matching'
  | 'skill-gaps'
  | 'reports';

export type AuthModalTab = 'login' | 'register' | 'claim-admin' | 'forgot' | 'profile';

interface WorkspaceData {
  employees: Employee[];
  skills: Skill[];
  projects: Project[];
  projectRequirements: ProjectRequirement[];
  allocations: Allocation[];
  notifications: NotificationItem[];
  skillAssessments: SkillAssessment[];
  activityLogs: ActivityLog[];
  skillGaps: SkillGapItem[];
  certificationGaps: CertificationGapItem[];
}

interface AuthStatus {
  adminClaimed: boolean;
  envPasscodeConfigured: boolean;
  userCount: number;
}

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => Promise<void> | void;
}

interface AppContextValue extends WorkspaceData {
  loading: boolean;
  error: string | null;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  selectedMatchProjectId: string | null;
  setSelectedMatchProjectId: (id: string | null) => void;
  matchingSubTab: 'matcher' | 'allocation';
  setMatchingSubTab: (tab: 'matcher' | 'allocation') => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  user: PublicUser | null;
  token: string | null;
  authStatus: AuthStatus;
  authModalOpen: boolean;
  authModalTab: AuthModalTab;
  openAuthModal: (tab?: AuthModalTab) => void;
  closeAuthModal: () => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  setSession: (user: PublicUser | null, token: string | null) => void;
  logout: () => void;
  refreshWorkspace: () => Promise<void>;
  refreshAuthStatus: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  requireSignedIn: () => boolean;
  confirmRequest: ConfirmRequest | null;
  requestConfirm: (req: ConfirmRequest) => void;
  closeConfirm: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [workspace, setWorkspace] = useState<WorkspaceData>({
    employees: [],
    skills: [],
    projects: [],
    projectRequirements: [],
    allocations: [],
    notifications: [],
    skillAssessments: [],
    activityLogs: [],
    skillGaps: [],
    certificationGaps: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [selectedMatchProjectId, setSelectedMatchProjectId] = useState<string | null>(null);
  const [matchingSubTab, setMatchingSubTab] = useState<'matcher' | 'allocation'>('matcher');

  const [darkMode, setDarkMode] = useState(false);

  // JWT token held strictly in React memory (never localStorage/sessionStorage)
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    adminClaimed: false,
    envPasscodeConfigured: false,
    userCount: 0,
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('claim-admin');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);

  const requestConfirm = useCallback((req: ConfirmRequest) => {
    setConfirmRequest(req);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmRequest(null);
  }, []);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return next;
    });
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as AuthStatus;
        setAuthStatus(data);
      }
    } catch {
      // Ignore transient status error
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const res = await fetch('/api/workspace');
      if (!res.ok) throw new Error('Failed to load workspace data.');
      const data = (await res.json()) as WorkspaceData;
      setWorkspace(data);
      setSelectedMatchProjectId((prev) =>
        prev && data.projects.some((p) => p.id === prev) ? prev : data.projects[0]?.id || null
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to workspace server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWorkspace();
    void refreshAuthStatus();
  }, [refreshWorkspace, refreshAuthStatus]);

  const setSession = useCallback((nextUser: PublicUser | null, nextToken: string | null) => {
    setUser(nextUser);
    setToken(nextToken);
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    setAuthModalOpen(false);
    pushToast('info', 'Signed out successfully.');
  }, [pushToast]);

  const openAuthModal = useCallback(
    (tab?: AuthModalTab) => {
      if (tab) {
        setAuthModalTab(tab);
      } else if (user) {
        setAuthModalTab('profile');
      } else if (!authStatus.adminClaimed) {
        setAuthModalTab('claim-admin');
      } else {
        setAuthModalTab('login');
      }
      setAuthModalOpen(true);
    },
    [user, authStatus.adminClaimed]
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const requireSignedIn = useCallback((): boolean => {
    if (token && user) return true;
    openAuthModal(authStatus.adminClaimed ? 'login' : 'claim-admin');
    pushToast('info', 'Sign in or claim workspace admin access to save changes.');
    return false;
  }, [token, user, authStatus.adminClaimed, openAuthModal, pushToast]);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers);
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          setUser(null);
          setToken(null);
          openAuthModal(authStatus.adminClaimed ? 'login' : 'claim-admin');
        }
        throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token, openAuthModal, authStatus.adminClaimed]
  );

  return (
    <AppContext.Provider
      value={{
        ...workspace,
        loading,
        error,
        activeNav,
        setActiveNav,
        selectedMatchProjectId,
        setSelectedMatchProjectId,
        matchingSubTab,
        setMatchingSubTab,
        darkMode,
        toggleDarkMode,
        user,
        token,
        authStatus,
        authModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
        notificationsOpen,
        setNotificationsOpen,
        setSession,
        logout,
        refreshWorkspace,
        refreshAuthStatus,
        apiFetch,
        toasts,
        pushToast,
        dismissToast,
        requireSignedIn,
        confirmRequest,
        requestConfirm,
        closeConfirm,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
