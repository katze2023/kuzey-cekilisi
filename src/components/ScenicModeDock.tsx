import { useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  WINTER_SCENES,
  getNextSceneId,
  getPrevSceneId,
  type SceneDefinition,
  type SceneId,
} from '../lib/scenes';

interface ScenicModeDockProps {
  scene: SceneDefinition;
  onSelectScene: (sceneId: SceneId) => void;
}

export default function ScenicModeDock({ scene, onSelectScene }: ScenicModeDockProps) {
  const { t } = useTranslation();

  // ArrowLeft / ArrowRight keyboard navigation while browsing scenes in Scenic Mode
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onSelectScene(getNextSceneId(scene.id));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onSelectScene(getPrevSceneId(scene.id));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSelectScene, scene.id]);

  return (
    <nav
      aria-label={t('common.sceneSwitcher.dockAria')}
      data-testid="stage-scene-dock"
      style={{
        bottom: 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
      className="fixed sm:bottom-6 inset-x-0 z-40 flex justify-center pointer-events-none"
    >
      <div
        style={{
          backgroundColor: 'var(--panel-surface-strong, rgba(255,255,255,0.95))',
          borderColor: 'var(--panel-bar-border, rgba(255,255,255,0.95))',
        }}
        className="pointer-events-auto inline-flex items-center gap-1 sm:gap-1.5 max-w-full rounded-2xl border shadow-[0_14px_34px_rgba(15,23,42,0.22)] p-1.5 transition-[background-color,border-color] duration-500"
      >
        <button
          type="button"
          data-testid="stage-prev-scene"
          onClick={() => onSelectScene(getPrevSceneId(scene.id))}
          aria-label={t('common.sceneSwitcher.prevSceneAria')}
          title={t('common.sceneSwitcher.prevSceneTitle')}
          className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-xl text-[var(--panel-ink,#1E293B)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] hover:text-[var(--panel-accent,#0284C7)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)]"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        <div
          className="flex items-center gap-1 overflow-x-auto no-scrollbar"
          role="tablist"
          aria-label={t('common.sceneSwitcher.listboxAria')}
        >
          {WINTER_SCENES.map((item) => {
            const isActive = item.id === scene.id;
            const itemName = t(`common.scenes.${item.id}.name`, {
              defaultValue: item.name,
            });
            const itemShortName = t(`common.scenes.${item.id}.shortName`, {
              defaultValue: item.shortName,
            });
            const itemSubtitle = t(`common.scenes.${item.id}.subtitle`, {
              defaultValue: item.subtitle,
            });
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`stage-scene-${item.id}`}
                onClick={() => onSelectScene(item.id)}
                title={`${itemName} — ${itemSubtitle}`}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)] ${
                  isActive
                    ? 'bg-[var(--panel-cta-bg,#0F172A)] text-white shadow-xs'
                    : 'text-[var(--panel-ink,#1E293B)] hover:bg-[var(--panel-surface-soft,#F0F9FF)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: item.swatchColor }}
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isActive ? 'ring-2 ring-white/70' : ''
                  }`}
                />
                <span className="hidden md:inline">{itemName}</span>
                <span className="md:hidden">{itemShortName}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="stage-next-scene"
          onClick={() => onSelectScene(getNextSceneId(scene.id))}
          aria-label={t('common.sceneSwitcher.nextSceneAria')}
          title={t('common.sceneSwitcher.nextSceneTitle')}
          className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-xl text-[var(--panel-ink,#1E293B)] hover:bg-[var(--panel-accent-soft,#E0F2FE)] hover:text-[var(--panel-accent,#0284C7)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)]"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
