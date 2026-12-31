import { useEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X, CheckCircle2, AlertCircle, ArrowRight, Trash2 } from 'lucide-react';
import { useJobStore, type JobNotification } from '../stores/jobStore';
import { parseDbTime } from '../utils/parseDbTime';

function timeAgo(ts: string): string {
  try {
    const diff = Date.now() - parseDbTime(ts).getTime();
    const s = Math.floor(diff / 1000);
    if (s < 60) return 'just now';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    return `${d}d ago`;
  } catch {
    return '';
  }
}

const ITEM_BUTTON = 'flex items-center justify-center rounded-sm p-1 text-mc-muted transition-colors max-md:h-11 max-md:w-11';

function NotifItem({ notif, onDelete, onOpenServer }: { notif: JobNotification; onDelete: () => void; onOpenServer: () => void }) {
  const navigate = useNavigate();
  const sid = notif.resultServerId ?? notif.serverId;
  const isDone = notif.status === 'done';

  return (
    <div className="flex items-start gap-2.5 px-3 py-2.5 hover:bg-white/5 rounded-sm transition-colors group">
      <div className="shrink-0 mt-0.5">
        {isDone
          ? <CheckCircle2 size={13} className="text-green-400" />
          : <AlertCircle size={13} className="text-red-400" />
        }
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-sm text-gray-200 truncate leading-snug">{notif.label}</div>
        {!isDone && notif.error && (
          <div className="text-xs text-red-400/80 mt-0.5 line-clamp-1">{notif.error}</div>
        )}
        <div className="text-xs text-mc-muted mt-0.5">{timeAgo(notif.timestamp)}</div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0 transition-opacity max-md:-my-2 md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100">
        {isDone && sid && (
          <button
            onClick={() => { navigate(`/servers/${sid}`); onOpenServer(); }}
            className={`${ITEM_BUTTON} hover:text-mc-green`}
            title="Go to server"
          >
            <ArrowRight size={12} />
          </button>
        )}
        <button
          onClick={onDelete}
          className={`${ITEM_BUTTON} hover:text-red-400`}
          title="Remove"
        >
          <X size={12} />
        </button>
      </div>
    </div>
  );
}

interface Props {
  isOpen: boolean;
  toggle: RefObject<HTMLButtonElement | null>; // The button that opens and closes this panel.
  onClose: () => void;
  onOpenServer: () => void;
}

export default function NotificationsDrawer({ isOpen, toggle, onClose, onOpenServer }: Props) {
  const { notifications, unseenCount, clearNotifications, deleteNotification, markAllSeen } = useJobStore();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.focus();
    if (unseenCount > 0) markAllSeen();
  }, [isOpen]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as Node;
      if (!panelRef.current?.contains(target) && !toggle.current?.contains(target)) {
        onClose();
      }
    }
    // Use capture so we catch events before they bubble away
    function handleKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      onClose();
      toggle.current?.focus();
    }
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  // Outside the sidebar, because its slide animation would make "fixed" relative to the sidebar.
  return createPortal(
    <div
      ref={panelRef} tabIndex={-1}
      role="dialog"
      aria-label="Notifications"
      className={`
        fixed inset-x-2 bottom-2 z-50 md:inset-x-auto md:bottom-4 md:left-[232px] md:w-72
        bg-mc-panel border border-mc-border rounded-lg shadow-2xl
        flex flex-col overflow-hidden
        transition-all duration-150 origin-bottom-left
        ${isOpen ? 'opacity-100 scale-100 pointer-events-auto' : 'invisible opacity-0 scale-95 pointer-events-none'}
      `}
    >
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-mc-border px-3 max-md:pr-0 md:py-2.5">
        <span className="mr-auto text-xs font-semibold max-md:py-3.5 uppercase tracking-wider text-mc-muted">Notifications</span>
        {notifications.length > 0 && (
          <button
            onClick={clearNotifications}
            className="flex items-center gap-1 text-xs text-mc-muted hover:text-red-400 transition-colors max-md:min-h-[44px] max-md:px-2"
          >
            <Trash2 size={10} />
            Clear all
          </button>
        )}
        <button onClick={onClose} aria-label="Close notifications" className="flex h-11 w-11 items-center justify-center text-gray-300 hover:text-white md:hidden">
          <X size={16} aria-hidden />
        </button>
      </div>

      {/* List */}
      <div className="overflow-y-auto overscroll-contain max-h-[60dvh] md:max-h-80">
        {notifications.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-sm text-mc-muted">No notifications</p>
          </div>
        ) : (
          <div className="py-1">
            {notifications.map((n) => (
              <NotifItem
                key={n.id}
                notif={n}
                onDelete={() => deleteNotification(n.id)}
                onOpenServer={onOpenServer}
              />
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
