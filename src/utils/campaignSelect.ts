export interface CampaignOptionSource {
  id: string;
  name: string;
  createdAt?: string | null;
  updatedAt?: string | null;
  startDate?: string | null;
}

export interface CampaignSelectOption {
  value: string;
  label: string;
}

function normalizeVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function campaignTimestamp(item: Pick<CampaignOptionSource, 'createdAt' | 'updatedAt' | 'startDate'>): number {
  const raw = item.createdAt || item.updatedAt || item.startDate;
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sortCampaignsNewestFirst<T extends Pick<CampaignOptionSource, 'name' | 'createdAt' | 'updatedAt' | 'startDate'>>(
  campaigns: readonly T[],
): T[] {
  return [...campaigns].sort((a, b) => {
    const diff = campaignTimestamp(b) - campaignTimestamp(a);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name, 'vi', { sensitivity: 'base', numeric: true });
  });
}

export function buildCampaignSelectOptions(
  campaigns: readonly CampaignOptionSource[],
  extraFirst?: CampaignSelectOption,
): CampaignSelectOption[] {
  const sorted = sortCampaignsNewestFirst(campaigns).map(item => ({
    value: item.id,
    label: item.name,
  }));
  return extraFirst ? [extraFirst, ...sorted] : sorted;
}

export function filterCampaignOption(
  input: string,
  option?: { label?: unknown },
): boolean {
  const keyword = normalizeVietnamese(input);
  if (!keyword) return true;
  const label = typeof option?.label === 'string' ? option.label : String(option?.label ?? '');
  return normalizeVietnamese(label).includes(keyword);
}
