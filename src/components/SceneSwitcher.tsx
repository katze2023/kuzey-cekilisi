import { useEffect, useRef, useState } from 'react';
import { Check, Image as ImageIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WINTER_SCENES, type SceneDefinition, type SceneId } from '../lib/scenes';

interface SceneSwitcherProps {
  activeScene: SceneDefinition;
  onSelectScene: (sceneId: SceneId) => void;
}

export function SceneSwitcher({ activeScene, onSelectScene }: SceneSwitcherProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const activeName = t(`common.scenes.${activeScene.id}.name`, {
    defaultValue: activeScene.name,
  });
  const activeShortName = t(`common.scenes.${activeScene.id}.shortName`, {
    defaultValue: activeScene.shortName,
  });

  return (
    <div ref={containerRef} className="sm:relative shrink-0">
      <button
        type="button"
        data-testid="scene-switcher-button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={t('common.sceneSwitcher.changeSceneAria', { name: activeName })}
        title={t('common.sceneSwitcher.sceneButtonTitle', { name: activeName })}
        className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[40px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] rounded-xl text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)] ${
          isOpen
            ? 'text-[var(--panel-accent,#0284C7)] bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-accent-border,#7DD3FC)] shadow-xs'
            : 'text-[var(--panel-ink,#0F172A)] bg-[var(--panel-surface,rgba(255,255,255,0.82))] hover:bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] hover:border-[var(--panel-accent-border,#7DD3FC)]'
        }`}
      >
        <ImageIcon className="w-4 h-4 text-[var(--panel-accent,#0284C7)] transition-colors shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline">{activeShortName}</span>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={t('common.sceneSwitcher.listboxAria')}
          data-testid="scene-switcher-popover"
          className="absolute right-0 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] max-h-[min(26rem,calc(100dvh-7.5rem))] overflow-y-auto overscroll-contain rounded-2xl bg-[var(--panel-surface-strong,#FFFFFF)] border border-[var(--panel-input-border,#CBD5E1)] shadow-[0_14px_34px_rgba(15,23,42,0.20)] p-2 z-50"
        >
          <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-[var(--panel-divider,rgba(203,213,225,0.75))] mb-1.5">
            <span className="text-xs font-semibold tracking-wide text-[var(--panel-ink-secondary,#334155)]">
              {t('common.sceneSwitcher.modalTitle')}
            </span>
            <span className="text-[11px] text-[var(--panel-ink-muted,#64748B)]">
              {t('common.sceneSwitcher.modalSubtitle')}
            </span>
          </div>

          <div className="space-y-1">
            {WINTER_SCENES.map((scene) => {
              const isSelected = scene.id === activeScene.id;
              const sceneName = t(`common.scenes.${scene.id}.name`, {
                defaultValue: scene.name,
              });
              const sceneSubtitle = t(`common.scenes.${scene.id}.subtitle`, {
                defaultValue: scene.subtitle,
              });
              return (
                <button
                  key={scene.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-testid={`scene-option-${scene.id}`}
                  onClick={() => {
                    onSelectScene(scene.id);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 p-1.5 rounded-xl text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--panel-accent)] ${
                    isSelected
                      ? 'bg-[var(--panel-accent-soft,#E0F2FE)] border border-[var(--panel-accent-border,#7DD3FC)]'
                      : 'hover:bg-[var(--panel-surface-soft,#F8FAFC)] border border-transparent'
                  }`}
                >
                  <img
                    src={scene.thumbSrc}
                    alt=""
                    aria-hidden="true"
                    width={56}
                    height={40}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={`w-14 h-10 rounded-lg object-cover shrink-0 border border-[var(--panel-input-border,#CBD5E1)] ${scene.objectPosition}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: scene.swatchColor }}
                        className="w-2 h-2 rounded-full shrink-0"
                      />
                      <span className="text-sm font-semibold text-[var(--panel-ink,#0F172A)] truncate">
                        {sceneName}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--panel-ink-muted,#475569)] truncate">
                      {sceneSubtitle}
                    </div>
                  </div>
                  {isSelected && (
                    <span className="w-6 h-6 rounded-full bg-[var(--panel-accent,#0284C7)] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
