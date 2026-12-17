import type { CampaignRequest, CampaignResponse, CampaignStatus } from '../../types/api/campaign.types';

export type CampaignEditForm = Pick<CampaignRequest, 'name' | 'objective' | 'platforms'> & {
  budget: number;
  status: CampaignStatus;
};

export function campaignStatusOptions(status: CampaignStatus): CampaignStatus[] {
  const next: Partial<Record<CampaignStatus, CampaignStatus>> = {
    DRAFT: 'READY_FOR_DISCOVERY',
    READY_FOR_DISCOVERY: 'ACTIVE',
    ACTIVE: 'COMPLETED',
  };
  return next[status] ? [status, next[status]!] : [status];
}

export function hasCampaignContentChanges(campaign: CampaignResponse, form: CampaignEditForm): boolean {
  return form.name.trim() !== campaign.name
    || form.objective !== campaign.objective
    || form.budget !== (campaign.totalBudget ?? campaign.budgetMax ?? campaign.budgetMin ?? 0)
    || JSON.stringify([...form.platforms].sort()) !== JSON.stringify([...(campaign.platforms ?? [])].sort());
}

// PUT replaces the draft: retain fields that the quick edit modal does not expose.
export function campaignEditPayload(campaign: CampaignResponse, form: CampaignEditForm): CampaignRequest {
  return {
    name: form.name.trim(),
    productService: campaign.productService,
    objective: form.objective,
    platforms: form.platforms,
    totalBudget: form.budget,
    currency: campaign.currency,
    brief: campaign.brief ?? campaign.description,
    imageUrl: campaign.imageUrl,
    creatorMode: campaign.creatorMode,
    targetCreatorCount: campaign.targetCreatorCount,
    creatorFeeMin: campaign.creatorFeeMin,
    creatorFeeMax: campaign.creatorFeeMax,
    deliverables: campaign.deliverables,
    targetAudiences: campaign.targetAudiences,
    contentType: campaign.contentType,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    niches: campaign.niches,
    locations: campaign.locations,
    followerMin: campaign.followerMin,
    followerMax: campaign.followerMax,
  };
}
