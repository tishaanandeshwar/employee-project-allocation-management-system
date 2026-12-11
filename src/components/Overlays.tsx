import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bell, CheckCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const Overlays: React.FC = () => {
  const {
    notifications,
    notificationsOpen,
    setNotificationsOpen,
    apiFetch,
    refreshWorkspace,
    requireSignedIn,
    toasts,
    dismissToast,
    pushToast,
    confirmRequest,
    closeConfirm,
  } = useApp();

  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmRequest && !confirming) {
        closeConfirm();
      } else if (notificationsOpen) {
        setNotificationsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmRequest, confirming, notificationsOpen, closeConfirm, setNotificationsOpen]);

  const markRead = async (id: string) => {
    if (!requireSignedIn()) return;
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      await refreshWorkspace();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to mark read');
    }
  };

  const markAllRead = async () => {
    if (!requireSignedIn()) return;
    try {
      await apiFetch('/api/notifications/mark-all-read', { method: 'POST' });
      await refreshWorkspace();
      pushToast('success', 'All notifications marked as read.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to mark all read');
    }
  };

  return (
    <>
      {/* NOTIFICATIONS DRAWER */}
      {notificationsOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setNotificationsOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
        >
          <div className="bg-white dark:bg-[#1B1B29] w-full max-w-md h-full p-6 shadow-2xl border-l border-black/10 dark:border-white/10 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#191927] dark:text-[#B7E51A]" />
                <h2 className="font-display text-lg font-bold text-[#20202B] dark:text-white">
                  Notifications
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs font-medium text-[#85858F] hover:text-[#20202B] dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
                <button
                  type="button"
                  aria-label="Close notifications"
                  onClick={() => setNotificationsOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F3F5F7] dark:bg-white/10 flex items-center justify-center text-[#20202B] dark:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {notifications.length === 0 ? (
                <p className="text-xs text-[#85858F] text-center py-8">No notifications.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => !n.read && markRead(n.id)}
                    className={`p-4 rounded-2xl border transition-colors cursor-pointer ${
                      n.read
                        ? 'bg-[#F3F5F7]/60 dark:bg-white/[0.02] border-black/[0.04] dark:border-white/[0.05]'
                        : 'bg-[#B7E51A]/15 dark:bg-[#B7E51A]/10 border-[#B7E51A]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-[#20202B] dark:text-white">
                        {n.title}
                      </span>
                      <span className="text-[11px] font-mono text-[#85858F] tabular-nums">
                        {n.targetRole}
                      </span>
                    </div>
                    <p className="text-xs text-[#85858F] leading-relaxed">{n.message}</p>
                    <p className="text-[11px] text-[#85858F] mt-1.5 font-mono tabular-nums">
                      {new Date(n.createdAt).toLocaleDateString()} · {n.read ? 'Read' : 'Unread'}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG */}
      {confirmRequest && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !confirming) closeConfirm();
          }}
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={confirmRequest.title}
        >
          <div className="bg-white dark:bg-[#1B1B29] rounded-[24px] w-full max-w-sm p-6 shadow-2xl border border-black/10 dark:border-white/10 space-y-4">
            <div className="flex items-start gap-3">
              <span
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  confirmRequest.tone === 'danger'
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : 'bg-[#B7E51A]/25 text-[#191927] dark:text-[#B7E51A]'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-[#20202B] dark:text-white">
                  {confirmRequest.title}
                </h3>
                <p className="text-xs text-[#85858F] leading-relaxed">
                  {confirmRequest.message}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={confirming}
                onClick={closeConfirm}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F3F5F7] dark:bg-white/10 text-[#20202B] dark:text-white cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirming}
                onClick={async () => {
                  setConfirming(true);
                  try {
                    await confirmRequest.onConfirm();
                    closeConfirm();
                  } finally {
                    setConfirming(false);
                  }
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  confirmRequest.tone === 'danger'
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-[#191927] text-white dark:bg-[#B7E51A] dark:text-[#191927]'
                }`}
              >
                {confirming ? 'Processing...' : confirmRequest.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST STACK */}
      <div className="no-print fixed bottom-5 right-5 z-[80] flex flex-col gap-2 max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`px-4 py-3 rounded-2xl shadow-lg border text-xs font-medium flex items-center justify-between gap-3 ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white border-rose-700'
                : toast.type === 'success'
                ? 'bg-[#191927] text-white border-white/10'
                : 'bg-white dark:bg-[#232334] text-[#20202B] dark:text-white border-black/10 dark:border-white/10'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismissToast(toast.id)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
};
