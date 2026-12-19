/**
 * Legacy campaign view type kept for compatibility with campaign detail components.
 * Runtime demo fixtures were removed; customer screens must use API data.
 */
export interface Campaign {
  id: string;
  title: string;
  tags: string[];
  thumbnail: string;
  status: 'running' | 'draft' | 'completed';
  statusText: string;
  creatorsCount: number;
  reach: string;
  reachNumber: number;
  engagement: string;
  engagementNumber: number;
  spent: string;
  spentNumber: number;
  date: string;
}
