export interface CampaignOptionSource {
  id: string;
  name: string;
  imageUrl?: string | null;
  status?: string | null;
  platforms?: readonly string[] | null;
  channels?: readonly string[] | null;
  productService?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  startDate?: string | null;
}

export interface CampaignSelectOption {
  value: string;
  label: string;
  imageUrl?: string | null;
  status?: string | null;
  platforms?: string[];
  productService?: string | null;
  isAggregate?: boolean;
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
  return [...(campaigns ?? [])].filter(Boolean).sort((a, b) => {
    const diff = campaignTimestamp(b) - campaignTimestamp(a);
    if (diff !== 0) return diff;
    return String(a.name ?? '').localeCompare(String(b.name ?? ''), 'vi', { sensitivity: 'base', numeric: true });
  });
}

export function buildCampaignSelectOptions(
  campaigns: readonly CampaignOptionSource[],
  extraFirst?: CampaignSelectOption,
): CampaignSelectOption[] {
  const sorted = sortCampaignsNewestFirst(campaigns)
    .filter(item => Boolean(item?.id))
    .map((item): CampaignSelectOption => {
      const rawPlatforms = Array.isArray(item.platforms)
        ? item.platforms
        : Array.isArray(item.channels)
          ? item.channels
          : [];
      const platforms = rawPlatforms
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .map(p => p.toUpperCase());
      const fallbackName = String(item.name ?? '').trim() || String(item.id);
      return {
        value: String(item.id),
        label: fallbackName,
        imageUrl: item.imageUrl ?? null,
        status: item.status ?? null,
        platforms,
        productService: item.productService ?? null,
        isAggregate: false,
      };
    });
  if (!extraFirst) return sorted;
  return [
    {
      ...extraFirst,
      isAggregate: extraFirst.isAggregate ?? true,
    },
    ...sorted,
  ];
}

export function filterCampaignOption(
  input: string,
  option?: { label?: unknown; productService?: unknown },
): boolean {
  const keyword = normalizeVietnamese(input);
  if (!keyword) return true;
  const label = typeof option?.label === 'string' ? option.label : String(option?.label ?? '');
  if (normalizeVietnamese(label).includes(keyword)) return true;
  const product = typeof option?.productService === 'string' ? option.productService : '';
  return Boolean(product && normalizeVietnamese(product).includes(keyword));
}
