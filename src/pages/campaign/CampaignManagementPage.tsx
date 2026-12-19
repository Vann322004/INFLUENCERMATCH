import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { useRegisterCopilotContext } from '../../features/copilot';
import AiRecommendationTab from '../../components/campaign/AiRecommendationTab';
import { campaignService } from '../../services/api/campaignService';
import { getAuthSessionId, subscribeAuthSession } from '../../services/authSession';
import { activeCampaignId, rememberCampaign } from '../../services/campaignContext';
import type { CampaignResponse } from '../../types/api/campaign.types';
import './CampaignManagementPage.css';

export default function CampaignManagementPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const sessionId = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();

  const [campaign, setCampaign] = useState<CampaignResponse | null>(null);
  const [availableCampaigns, setAvailableCampaigns] = useState<CampaignResponse[]>([]);

  const isRecView =
    searchParams.get('tab') === 'recommendation' ||
    location.pathname.includes('recommendation');

  const routeContext = location.state?.recommendationContext?.sessionId === sessionId ? location.state.recommendationContext : null;
  const campaignIdParam = searchParams.get('campaignId') || (typeof routeContext?.campaignId === 'string' ? routeContext.campaignId : null);
  const contextIdsValid = routeContext == null || (Array.isArray(routeContext.creatorIds) && routeContext.creatorIds.every((value: unknown) => typeof value === 'string'));
  const selectedIdsParam: string = searchParams.get('creatorIds') ?? (contextIdsValid ? routeContext?.creatorIds?.join(',') : '') ?? '';
  const selectedIdsForRun = useMemo(() => (selectedIdsParam ? selectedIdsParam.split(',') : []), [selectedIdsParam]);
  const invalidSelection = !contextIdsValid || selectedIdsForRun.length > 100 || new Set(selectedIdsForRun).size !== selectedIdsForRun.length || selectedIdsForRun.some(value => !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value));

  useRegisterCopilotContext(
    {
      domain: 'MARKETING_RECOMMENDATION',
      workflow: 'WF-01',
      pageKey: '/recommendations',
      campaignId: campaign?.id || campaignIdParam || activeCampaignId() || undefined,
      label: 'AI Recommendation & Runs (WF-01)',
    },
    location.pathname + location.search,
  );

  // Chỉ lượt bấm từ Danh sách chọn lọc mới tự chạy AI; tải lại hoặc mở link trực tiếp chỉ xem kết quả.
  const runIntent = location.state?.recommendationRunIntent;
  const autoRunToken = navigationType === 'PUSH'
    && campaign?.id === campaignIdParam
    && typeof runIntent?.token === 'string'
    && runIntent.sessionId === sessionId
    && runIntent.campaignId === campaignIdParam
    && JSON.stringify(runIntent.creatorIds) === JSON.stringify(selectedIdsForRun)
    ? runIntent.token : null;

  // Làm sạch các tham số cũ trên thanh địa chỉ vào state của history.
  useEffect(() => {
    if (!isRecView || (!searchParams.has('campaignId') && !searchParams.has('creatorIds') && !id)) return;
    const next = new URLSearchParams(searchParams);
    next.delete('campaignId');
    next.delete('creatorIds');
    next.delete('candidateSource');
    next.set('tab', 'recommendation');
    navigate({ pathname: '/campaign-management', search: next.toString() }, {
      replace: true,
      state: {
        ...location.state,
        recommendationContext: { sessionId, campaignId: id || campaignIdParam || activeCampaignId(), creatorIds: selectedIdsForRun },
      },
    });
  }, [isRecView, searchParams, id, campaignIdParam, selectedIdsForRun, sessionId, location.state, navigate]);

  useEffect(() => {
    let isMounted = true;
    setCampaign(null);
    const currentCampId = id || campaignIdParam || activeCampaignId() || undefined;

    void campaignService.getCampaigns(0, 50).then(allCamps => {
      if (isMounted) setAvailableCampaigns(allCamps);
    }).catch(err => {
      console.error('Failed to load available campaigns:', err);
    });

    if (currentCampId) {
      void campaignService.getCampaignById(currentCampId).then(campDetail => {
        if (!isMounted) return;
        setCampaign(campDetail);
        rememberCampaign(campDetail.id);
        sessionStorage.setItem('current_campaign_name', campDetail.name);
        localStorage.setItem('IM_SELECTED_CAMPAIGN_NAME', campDetail.name);
      }).catch(err => {
        console.error('Failed to load campaign recommendation context:', err);
      });
    }

    return () => {
      isMounted = false;
    };
  }, [id, campaignIdParam, sessionId]);

  return (
    <div className="pipeline-page-container recommendation-container">
      <AiRecommendationTab
        key={campaign?.id}
        campaign={campaign}
        initialCandidateSource="SHORTLIST"
        initialSelectedCreatorIds={selectedIdsForRun}
        invalidSelection={invalidSelection}
        autoRunToken={autoRunToken}
        autoRunSkipConfirm={!!autoRunToken && runIntent?.preConfirmed === true}
        onAutoRunConsumed={() => {
          const { recommendationRunIntent: _consumed, ...state } = location.state ?? {};
          navigate({ pathname: location.pathname, search: location.search }, { replace: true, state });
        }}
        onCampaignUpdated={setCampaign}
        availableCampaigns={availableCampaigns}
        onSelectCampaign={(newCampId) => {
          rememberCampaign(newCampId);
          const next = new URLSearchParams(searchParams);
          next.delete('campaignId');
          next.delete('creatorIds');
          navigate({ pathname: location.pathname, search: next.toString() }, {
            replace: true,
            state: {
              ...location.state,
              recommendationRunIntent: undefined,
              recommendationContext: { sessionId, campaignId: newCampId, creatorIds: [] },
            },
          });
          localStorage.setItem('last_active_campaign_id', newCampId);
          const targetCamp = availableCampaigns.find((c) => c.id === newCampId);
          if (targetCamp) {
            setCampaign(targetCamp);
            sessionStorage.setItem('current_campaign_name', targetCamp.name);
            localStorage.setItem('IM_SELECTED_CAMPAIGN_NAME', targetCamp.name);
          }
        }}
      />
    </div>
  );
}
