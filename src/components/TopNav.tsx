import React, { useEffect, useRef, useState } from 'react';
import { Bell, Menu, Moon, Sun, X } from 'lucide-react';
import { useApp, type NavSection } from '../context/AppContext';
import { Avatar } from './Avatar';

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'employees', label: 'Employees' },
  { id: 'skills', label: 'Skills' },
  { id: 'projects', label: 'Projects' },
  { id: 'matching', label: 'AI Matching' },
  { id: 'skill-gaps', label: 'Skill Gaps' },
  { id: 'reports', label: 'Reports' },
];

export const TopNav: React.FC = () => {
  const {
    activeNav,
    setActiveNav,
    darkMode,
    toggleDarkMode,
    notifications,
    notificationsOpen,
    setNotificationsOpen,
    user,
    openAuthModal,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    const onPointer = (e: MouseEvent) => {
      if (headerRef.current && e.target instanceof Node && !headerRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [mobileMenuOpen]);

  return (
    <header ref={headerRef} className="no-print w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-4 pb-2">
      <div className="bg-[#191927] text-white rounded-[28px] px-4 sm:px-6 h-16 flex items-center justify-between gap-4 shadow-sm">
        {/* Brand Zone */}
        <button
          type="button"
          onClick={() => setActiveNav('dashboard')}
          className="flex items-center gap-3 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B7E51A] rounded-full pr-2"
        >
          <span className="w-9 h-9 rounded-full bg-[#B7E51A] flex items-center justify-center shrink-0">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M13.5 4L6 19.5H10.2L17.7 4H13.5Z"
                fill="#191927"
              />
              <circle cx="17.5" cy="17.5" r="2.3" fill="#191927" />
            </svg>
          </span>
          <span className="font-display font-bold text-base sm:text-lg tracking-tight text-white">
            SKILLMATCH AI
          </span>
        </button>

        {/* Center Navigation Pills */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1 bg-white/[0.08] p-1.5 rounded-full"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`px-4 py-1.5 text-sm font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B7E51A] ${
                  isActive
                    ? 'bg-white text-[#191927] font-semibold shadow-sm'
                    : 'text-white/75 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Notifications Bell */}
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="relative w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.16] flex items-center justify-center text-white/90 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B7E51A]"
          >
            <Bell className="w-[18px] h-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={toggleDarkMode}
            className="hidden sm:flex items-center gap-1 bg-white/[0.09] p-1 rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B7E51A]"
          >
            <span
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                !darkMode ? 'bg-white text-[#191927]' : 'text-white/65 hover:text-white'
              }`}
            >
              <Sun className="w-4 h-4" />
            </span>
            <span
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                darkMode ? 'bg-white text-[#191927]' : 'text-white/65 hover:text-white'
              }`}
            >
              <Moon className="w-4 h-4" />
            </span>
          </button>

          {/* Profile / Sign In */}
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-white/[0.09] hover:bg-white/[0.16] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B7E51A] shrink-0"
          >
            <Avatar
              src={user?.avatar}
              name={user ? user.name : 'Admin Access'}
              size="xs"
            />
            <span className="hidden md:inline text-xs font-medium text-white whitespace-nowrap max-w-[110px] truncate">
              {user ? user.name : 'Sign In'}
            </span>
          </button>

          {/* Mobile Nav Toggle */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.16] flex items-center justify-center text-white cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Nav */}
      {mobileMenuOpen && (
        <div className="lg:hidden mt-2 bg-[#191927] text-white rounded-2xl p-3 flex flex-wrap gap-1.5 shadow-md">
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`px-3.5 py-2 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-[#191927] font-semibold'
                    : 'text-white/80 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={toggleDarkMode}
            className="px-3.5 py-2 text-xs font-medium rounded-full bg-white/10 text-white/90 sm:hidden"
          >
            {darkMode ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>
      )}
    </header>
  );
};
