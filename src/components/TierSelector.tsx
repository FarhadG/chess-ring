import { CheckCircle2 } from 'lucide-react';
import type { DrillId, DrillSrsState, TierLevel } from '../types/chess';
import { DRILLS } from '../data/curriculum';

interface TierSelectorProps {
  drillId: DrillId;
  selectedTier: TierLevel;
  srs?: DrillSrsState;
  onSelectTier: (tier: TierLevel) => void;
}

const TIER_ROLES: Record<TierLevel, string> = {
  1: 'Guided',
  2: 'Unlocks next',
  3: 'Mastery → SRS',
};

export function TierSelector({
  drillId,
  selectedTier,
  srs,
  onSelectTier,
}: TierSelectorProps) {
  const def = DRILLS[drillId];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[var(--ink-secondary)]">
          Progression tier
        </span>
        <span className="text-[11px] text-[var(--ink-muted)]">
          Pass Tier 2 to unlock next · Tier 3 enters spaced review
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {([1, 2, 3] as TierLevel[]).map((tier) => {
          const active = selectedTier === tier;
          const done = Boolean(srs?.tiersCompleted[tier]);
          return (
            <button
              key={tier}
              type="button"
              onClick={() => onSelectTier(tier)}
              className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--accent-ring-soft)] border-[var(--accent-ring)]'
                  : 'bg-[var(--surface-panel)] border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-[var(--accent-ring)]">
                  Tier {tier} · {TIER_ROLES[tier]}
                </span>
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-ring)] shrink-0" />}
              </div>
              <div className="text-xs font-semibold text-[var(--ink-primary)] mt-1 leading-snug">
                {def.tierLabels[tier - 1].replace(/^T\d:\s*/, '')}
              </div>
            </button>
          );
        })}
      </div>

      <div className="text-xs text-[var(--ink-secondary)] bg-[var(--surface-subtle)] rounded-xl px-3.5 py-2.5 leading-relaxed">
        <strong className="text-[var(--ink-primary)]">Why this matters: </strong>
        {def.whyItMatters}
      </div>
    </div>
  );
}
