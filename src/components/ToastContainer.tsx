import { CheckCircle2, AlertTriangle, Info, X, AlertOctagon } from 'lucide-react';
import type { ToastNotification } from '../types/incident';

interface ToastContainerProps {
  toasts: ToastNotification[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
      role="region"
      aria-label="Notifications"
    >
      {toasts.map((toast) => {
        const iconMap = {
          success: <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />,
          error: <AlertOctagon className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />,
          warning: <AlertTriangle className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />,
          info: <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />,
        };

        const surfaceMap = {
          success: 'bg-[#222229] border-[#10B981]/45',
          error: 'bg-[#222229] border-[#EF4444]/45',
          warning: 'bg-[#222229] border-[#D4AF37]/50',
          info: 'bg-[#222229] border-[#A88932]/55',
        };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto border ${surfaceMap[toast.type]} rounded-xl p-3.5 shadow-2xl shadow-black/70 flex items-start gap-3 transition-all duration-200`}
          >
            {iconMap[toast.type]}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#F5F1E8]">{toast.title}</p>
              {toast.message && (
                <p className="text-xs text-[#A5A5AD] mt-0.5 leading-relaxed">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#A5A5AD] hover:text-[#F1D78A] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
