import { useEffect } from "react";
import { ACHIEVEMENTS } from "../lib/achievements";

export function AchievementToast({
  achievementId,
  onDismiss,
}: {
  achievementId: string | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!achievementId) return;
    const t = setTimeout(onDismiss, 5000);
    return () => clearTimeout(t);
  }, [achievementId, onDismiss]);

  const achievement = achievementId ? ACHIEVEMENTS.find((a) => a.id === achievementId) : null;

  // Embaixo da tela (antes ficava no topo, por cima do cabeçalho e da
  // busca). A área "status" fica sempre montada para o leitor de tela
  // anunciar a conquista quando ela aparece.
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 z-50 flex justify-center px-5 pointer-events-none"
      style={{ bottom: "max(1.25rem, calc(env(safe-area-inset-bottom) + 0.75rem))" }}
    >
      {achievement && (
        <div className="glass-strong rounded-2xl px-4 py-3 flex items-center gap-3 max-w-sm animate-fade-in border border-amber-400/30">
          <span className="text-2xl" aria-hidden="true">
            {achievement.emoji}
          </span>
          <div>
            <p className="text-xs font-bold text-amber-300 uppercase tracking-wide">Conquista desbloqueada</p>
            <p className="text-sm font-semibold">{achievement.title}</p>
          </div>
        </div>
      )}
    </div>
  );
}
