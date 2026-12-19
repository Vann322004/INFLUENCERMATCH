import type { CampaignResponse } from '../../../../types/api/campaign.types';
import type { Campaign } from '../../../../data/campaignTypes';

export type CampaignStatusType = 'running' | 'draft' | 'completed' | 'cancelled';
export type CampaignDetailTabKey = 'overview' | 'creators' | 'budget' | 'timeline' | 'guidelines';

export interface CampaignCreatorRow {
  id: string;
  name: string;
  username: string;
  avatar: string;
  platform: string;
  followers: string;
  fee: string;
  agreedFee?: number | null;
  currency?: string | null;
  stageText: string;
  stageColor: string;
  deliverableStatus: string;
  deliverableColor: string;
}

export interface CampaignDetailCacheEntry {
  rawCampaign: CampaignResponse;
  campaign: Campaign;
  participatingCreators: CampaignCreatorRow[];
  currentStatus: CampaignStatusType;
  timestamp: number;
}
