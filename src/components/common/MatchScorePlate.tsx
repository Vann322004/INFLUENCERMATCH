import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import './MatchScorePlate.css';

export type MatchScorePlateVariant = 'compact' | 'margin' | 'expanded' | 'fallback';

export interface MatchScoreSignals {
  m1?: number | null;
  m2?: number | null;
  m3?: number | null;
  m4?: number | null;
}

export interface MatchScorePlateProps {
  score: number | null | undefined;
  confidenceLabel: string;
  variant?: MatchScorePlateVariant;
  rankLabel?: string;
  rationale?: string;
  signals?: MatchScoreSignals;
  disclaimer?: string;
  defaultExpanded?: boolean;
}

export default function MatchScorePlate({
  score,
  confidenceLabel,
  variant = 'margin',
  rankLabel,
  rationale,
  signals,
  disclaimer,
  defaultExpanded = false,
}: MatchScorePlateProps) {
  const { t, i18n } = useTranslation('common');
  const [showSignals, setShowSignals] = useState(defaultExpanded);
  const isFallback = variant === 'fallback';
  const locale = i18n.language === 'en' ? 'en-US' : 'vi-VN';

  const formatScore = (value: number | null | undefined): string => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
    return Math.round(value).toLocaleString(locale);
  };

  const hasSignals = Boolean(
    signals && (signals.m1 != null || signals.m2 != null || signals.m3 != null || signals.m4 != null)
  );

  if (variant === 'compact') {
    return (
      <div className={`im-score-plate im-score-plate--compact${isFallback ? ' im-score-plate--fallback' : ''}`}>
        <span className="im-score-plate__num">
          {formatScore(score)}
          <span className="im-score-plate__denom">/100</span>
        </span>
        <span className="im-score-plate__badge">{confidenceLabel}</span>
      </div>
    );
  }

  if (variant === 'margin' || isFallback) {
    return (
      <div className={`im-score-plate im-score-plate--margin${isFallback ? ' im-score-plate--fallback' : ''}`}>
        <span className="im-score-plate__eyebrow">{t('scorePlate.matchScore')}</span>
        <div className="im-score-plate__num">
          {formatScore(score)}
          <span className="im-score-plate__denom">/100</span>
        </div>
        <span className="im-score-plate__badge">{confidenceLabel}</span>
        {rankLabel && <span className="im-score-plate__rank">{rankLabel}</span>}
      </div>
    );
  }

  return (
    <div className="im-score-plate im-score-plate--expanded">
      <div className="im-score-plate__header">
        <div>
          <span className="im-score-plate__eyebrow">{t('scorePlate.profileMatchScore')}</span>
          <div className="im-score-plate__num">
            {formatScore(score)}
            <span className="im-score-plate__denom">/100</span>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className="im-score-plate__badge">{confidenceLabel}</span>
          {rankLabel && <div className="im-score-plate__rank">{rankLabel}</div>}
        </div>
      </div>

      {rationale && <p className="im-score-plate__rationale">{rationale}</p>}

      {hasSignals && (
        <>
          <button
            type="button"
            className="im-score-plate__toggle"
            aria-expanded={showSignals}
            onClick={() => setShowSignals((prev) => !prev)}
          >
            {showSignals ? t('scorePlate.hideSignals') : t('scorePlate.showSignals')}
          </button>

          {showSignals && (
            <div className="im-score-plate__signals">
              <div className="im-score-plate__signal-card">
                <div className="im-score-plate__signal-label">{t('scorePlate.m1')}</div>
                <div className="im-score-plate__signal-val">{formatScore(signals?.m1)}</div>
              </div>
              <div className="im-score-plate__signal-card">
                <div className="im-score-plate__signal-label">{t('scorePlate.m2')}</div>
                <div className="im-score-plate__signal-val">{formatScore(signals?.m2)}</div>
              </div>
              <div className="im-score-plate__signal-card">
                <div className="im-score-plate__signal-label">{t('scorePlate.m3')}</div>
                <div className="im-score-plate__signal-val">{formatScore(signals?.m3)}</div>
              </div>
              <div className="im-score-plate__signal-card">
                <div className="im-score-plate__signal-label">{t('scorePlate.m4')}</div>
                <div className="im-score-plate__signal-val">{formatScore(signals?.m4)}</div>
              </div>
            </div>
          )}
        </>
      )}

      {disclaimer && <p className="im-score-plate__disclaimer">{disclaimer}</p>}
    </div>
  );
}
