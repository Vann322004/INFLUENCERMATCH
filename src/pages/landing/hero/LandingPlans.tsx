import { useCallback, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsyncResource } from '../../../hooks/useAsyncResource';
import { subscriptionService } from '../../../services/api/subscriptionService';
import { getAccessToken, getAuthSessionId, getStoredUser, subscribeAuthSession } from '../../../services/authSession';
import { formatCurrency } from '../../../utils/formatters';
import type { PlanResponse } from '../../../types/api/subscription.types';

const authScope = () => JSON.stringify([getAuthSessionId(), !!getAccessToken(), getStoredUser()?.permissions]);

async function loadPlans(scope: string): Promise<PlanResponse[]> {
  const plans: PlanResponse[] = [];
  for (let page = 0; ; page++) {
    if (authScope() !== scope) throw new Error('Session changed');
    const response = await subscriptionService.getPlansPage(page, 50);
    if (authScope() !== scope) throw new Error('Session changed');
    for (const plan of response.items) {
      if (!plan || typeof plan.id !== 'string' || typeof plan.planName !== 'string' || typeof plan.status !== 'string') {
        throw new Error('Invalid plan payload');
      }
      if (plan.status === 'ACTIVE') plans.push(plan);
    }
    if (page + 1 >= response.totalPages) return plans;
  }
}

export default function LandingPlans() {
  const { t, i18n } = useTranslation('landing');
  const scope = useSyncExternalStore(subscribeAuthSession, authScope);
  const signedIn = !!getAccessToken();
  const permissions: string[] = getStoredUser()?.permissions ?? [];
  const canView = signedIn && permissions.some(value => ['VIEW_PLAN', 'MANAGE_PLAN'].includes(value));
  const canSubscribe = permissions.includes('MANAGE_OWN_SUBSCRIPTION');
  const query = useCallback(() => loadPlans(scope), [scope]);
  const plans = useAsyncResource(query, canView);
  const locale = i18n.language === 'en' ? 'en-US' : 'vi-VN';

  const formatQuota = (value: number) =>
    Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString(locale) : '—';

  const formatPlanPrice = (plan: PlanResponse) => {
    if (typeof plan.price !== 'number' || !Number.isFinite(plan.price) || plan.price < 0 || !plan.currency) {
      return '—';
    }
    if (plan.price === 0) return i18n.language === 'en' ? 'Free' : 'Miễn phí';
    return formatCurrency(plan.price, plan.currency, i18n.language);
  };

  return (
    <section id="plans" className="im-lp-section" aria-labelledby="landing-plans-title">
      <div className="im-lp-container">
        <header className="im-lp-section-head">
          <span className="im-lp-eyebrow">{t('plans.eyebrow')}</span>
          <h2 id="landing-plans-title" className="im-lp-h2">
            {i18n.language === 'en' ? (
              <>Choose a plan aligned with <span className="im-lp-h2-accent">your campaign scale.</span></>
            ) : (
              <>Chọn gói phù hợp với <span className="im-lp-h2-accent">quy mô chiến dịch.</span></>
            )}
          </h2>
          <p className="im-lp-lead">{t('plans.subtitle')}</p>
        </header>

        {!canView ? (
          <div className="im-lp-plan-gate">
            <div className="im-lp-plan-gate-copy">
              <p>{signedIn ? t('plans.noPermission') : t('plans.signedOutNote')}</p>
            </div>
            {!signedIn && (
              <div className="im-lp-plan-gate-actions">
                <Link to="/login" className="im-lp-btn im-lp-btn--primary">{t('plans.loginCta')}</Link>
                <Link to="/register" className="im-lp-btn im-lp-btn--secondary">{t('plans.registerCta')}</Link>
              </div>
            )}
          </div>
        ) : plans.status === 'loading' ? (
          <div className="im-lp-plan-gate" role="status" aria-live="polite">{t('plans.loading')}</div>
        ) : plans.status === 'error' ? (
          <div className="im-lp-plan-gate" role="alert">
            <div className="im-lp-plan-gate-copy">
              <h3>{t('plans.errorTitle')}</h3>
              <p>{t('plans.errorDesc')}</p>
            </div>
            <button type="button" className="im-lp-btn im-lp-btn--secondary" onClick={() => void plans.reload()}>
              {i18n.language === 'en' ? 'Retry' : 'Thử lại'}
            </button>
          </div>
        ) : !plans.data?.length ? (
          <div className="im-lp-plan-gate">
            <div className="im-lp-plan-gate-copy">
              <h3>{t('plans.emptyTitle')}</h3>
              <p>{t('plans.emptyDesc')}</p>
            </div>
          </div>
        ) : (
          <div className="im-lp-plans-grid">
            {plans.data.map(plan => (
              <article className="im-lp-plan-card" key={plan.id}>
                <h3>{plan.planName}</h3>
                {plan.description && <p className="im-lp-plan-desc">{plan.description}</p>}
                <div className="im-lp-plan-price im-tabular">{formatPlanPrice(plan)}</div>
                <dl className="im-lp-plan-dl">
                  <div>
                    <dt>{t('plans.campaignQuota')}</dt>
                    <dd className="im-tabular">{formatQuota(plan.campaignQuota)}</dd>
                  </div>
                  <div>
                    <dt>{t('plans.aiQuota')}</dt>
                    <dd className="im-tabular">{formatQuota(plan.recommendationQuota)}</dd>
                  </div>
                  <div>
                    <dt>{t('plans.refreshQuota')}</dt>
                    <dd className="im-tabular">{formatQuota(plan.refreshQuota)}</dd>
                  </div>
                </dl>
                {canSubscribe ? (
                  <Link to="/subscription" className="im-lp-btn im-lp-btn--primary">{t('plans.subscribeCta')}</Link>
                ) : permissions.includes('MANAGE_PLAN') ? (
                  <Link to="/admin/subscriptions" className="im-lp-btn im-lp-btn--secondary">{t('plans.manageCta')}</Link>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
