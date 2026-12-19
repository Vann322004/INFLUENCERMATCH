import { wf } from '../../i18n/workflow.ts';
import type { ExcludedCandidate } from '../../types/api/aiRecommendation.types';

export const dealLabel = (status: string) => ({ CONTACTED: wf('draftInvitation'), NEGOTIATING: wf('negotiating'), DECLINED: wf('declined'), CONFIRMED: wf('confirmed'), ACTIVE: wf('inProgress'), COMPLETED: wf('completed'), CANCELLED: wf('cancelled') }[status] ?? wf('checkStatus'));

const exclusionReasons = new Map(Object.entries({
  get PLATFORM_MISMATCH() { return wf('platformDoesNotMatchTheCampaign'); },
  get MISSING_PLATFORM() { return wf('unknownPlatform'); },
  get ACCOUNT_INACTIVE() { return wf('inactiveChannelAccount'); },
  get UNKNOWN_ACCOUNT_STATUS() { return wf('unknownChannelAccountStatus'); },
  get UNRECOGNIZED_ACCOUNT_STATUS() { return wf('unknownChannelAccountStatus'); },
  get EXCLUDED_BY_FEEDBACK() { return wf('excludedBasedOnBrandFeedbackForThis'); },
  get MISSING_VIEW_METRICS() { return wf('videoViewsUnavailable'); },
  get UNSUPPORTED_METRIC_VIEWS() { return wf('requiredViewCountsAreUnavailableForThis'); },
  get SHORT_WINDOW_INSUFFICIENT_POSTS() { return wf('notEnoughRecentPosts'); },
  get NO_POST_EVIDENCE() { return wf('noPostDataAvailable'); },
  get UNSUPPORTED_OR_MISSING_ER() { return wf('insufficientFollowerOrEngagementDataToCalculate'); },
  get VR_UNAVAILABLE_MISSING_FOLLOWER_DENOMINATOR() { return wf('missingFollowerCountForViewComparison'); },
  get ER_UNAVAILABLE_ZERO_VIEWS_DENOMINATOR() { return wf('zeroViewsCannotCalculateEngagementPerView'); },
  get ZERO_VIEWS_FOR_STABILITY() { return wf('cannotAssessConsistencyWithZeroAverageViews'); },
  get INVALID_ER_FEATURE() { return wf('invalidEngagementRate'); },
  get INVALID_VR_FEATURE() { return wf('invalidViewsToFollowersRatio'); },
  get INVALID_METRICS() { return wf('invalidChannelMetrics'); },
  get DATA_QUALITY_ERROR() { return wf('channelDataIsNotReliableEnough'); },
}));

export function outreachExclusionMessage(candidate: ExcludedCandidate | undefined): string {
  // Older recommendation results may contain a combined message without a reasons array.
  const reasons = candidate?.reasons?.length ? candidate.reasons : candidate?.message?.split(';') ?? [];
  const translated = reasons
    .map(reason => exclusionReasons.get(reason.split(':', 1)[0].trim().toUpperCase()))
    .filter((reason): reason is string => Boolean(reason));
  if (translated.length) return [...new Set(translated)].join(' ');
  return candidate?.exclusionType === 'INELIGIBLE'
    ? wf('campaignCriteriaNotMetCheckCriteriaOr')
    : wf('insufficientDataReviewTheProfileOrSelect');
}
