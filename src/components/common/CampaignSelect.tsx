import { Select, type SelectProps } from 'antd';
import { Check, ChevronDown, Layers } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  buildCampaignSelectOptions,
  filterCampaignOption,
  type CampaignOptionSource,
  type CampaignSelectOption,
} from '../../utils/campaignSelect';
import { DOWNWARD_SELECT_PLACEMENTS } from '../../utils/selectPlacements';
import './CampaignSelect.css';

const MONOGRAM_PALETTES = [
  { bg: '#F3E8FF', border: '#D8B4FE', text: '#6D28D9' },
  { bg: '#E0E7FF', border: '#C7D2FE', text: '#4338CA' },
  { bg: '#DCFCE7', border: '#A7F3D0', text: '#047857' },
  { bg: '#FEF3C7', border: '#FDE68A', text: '#B45309' },
  { bg: '#FFE4E6', border: '#FECDD3', text: '#BE123C' },
  { bg: '#E0F2FE', border: '#BAE6FD', text: '#0369A1' },
] as const;

function pickPalette(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return MONOGRAM_PALETTES[Math.abs(hash) % MONOGRAM_PALETTES.length];
}

function initialLetter(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'C';
  const match = cleaned.match(/[\p{L}\p{N}]/u);
  return (match ? match[0] : cleaned[0]).toUpperCase();
}

function formatPlatformName(raw: string): string {
  switch (raw.toUpperCase()) {
    case 'TIKTOK':
      return 'TikTok';
    case 'INSTAGRAM':
      return 'Instagram';
    case 'FACEBOOK':
      return 'Facebook';
    default:
      return raw;
  }
}

function formatStatusMeta(status: string | null | undefined, isEn: boolean): { text: string; tone: 'emerald' | 'violet' | 'amber' | 'slate' } | null {
  if (!status) return null;
  switch (status.toUpperCase()) {
    case 'ACTIVE':
      return { text: isEn ? 'Active' : 'Đang triển khai', tone: 'emerald' };
    case 'READY_FOR_DISCOVERY':
      return { text: isEn ? 'Ready for discovery' : 'Đang tuyển kênh', tone: 'violet' };
    case 'DRAFT':
      return { text: isEn ? 'Draft' : 'Bản nháp', tone: 'amber' };
    case 'COMPLETED':
      return { text: isEn ? 'Completed' : 'Đã hoàn tất', tone: 'slate' };
    case 'ARCHIVED':
    case 'CLOSED':
      return { text: isEn ? 'Closed' : 'Đã đóng', tone: 'slate' };
    default:
      return null;
  }
}

function CampaignThumb({
  imageUrl,
  label,
  isAggregate,
  size,
}: {
  imageUrl?: string | null;
  label: string;
  isAggregate?: boolean;
  size: 'xs' | 'sm' | 'md';
}) {
  const [failedSrc, setFailedSrc] = useState('');
  const validSrc = Boolean(imageUrl && imageUrl.trim() && imageUrl !== failedSrc);

  if (isAggregate) {
    return (
      <span className={`im-camp-thumb im-camp-thumb--${size} is-aggregate`} aria-hidden="true">
        <Layers size={size === 'md' ? 16 : size === 'xs' ? 12 : 14} strokeWidth={2.1} />
      </span>
    );
  }

  if (validSrc) {
    return (
      <span className={`im-camp-thumb im-camp-thumb--${size} has-photo`} aria-hidden="true">
        <img
          src={imageUrl!}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(imageUrl!)}
        />
      </span>
    );
  }

  const palette = pickPalette(label);
  return (
    <span
      className={`im-camp-thumb im-camp-thumb--${size} is-monogram`}
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        color: palette.text,
      }}
      aria-hidden="true"
    >
      {initialLetter(label)}
    </span>
  );
}

export interface CampaignSelectProps extends Omit<SelectProps<string, CampaignSelectOption>, 'options'> {
  campaigns?: readonly CampaignOptionSource[];
  options?: CampaignSelectOption[];
  extraFirstOption?: CampaignSelectOption;
  variantStyle?: 'default' | 'dock';
}

export default function CampaignSelect({
  campaigns,
  options: providedOptions,
  extraFirstOption,
  variantStyle = 'default',
  className,
  size,
  showSearch = true,
  placement = 'bottomLeft',
  popupMatchSelectWidth = false,
  ...rest
}: CampaignSelectProps) {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;

  const resolvedOptions = useMemo(
    () => providedOptions ?? buildCampaignSelectOptions(campaigns ?? [], extraFirstOption),
    [providedOptions, campaigns, extraFirstOption],
  );

  const optionByValue = useMemo(() => {
    const map = new Map<string, CampaignSelectOption>();
    for (const item of resolvedOptions) {
      map.set(String(item.value), item);
    }
    return map;
  }, [resolvedOptions]);

  const isDock = variantStyle === 'dock';
  const thumbTriggerSize: 'xs' | 'sm' = isDock || size === 'small' ? 'xs' : 'sm';
  const staticClassNames = typeof rest.classNames === 'function' ? undefined : rest.classNames;

  return (
    <Select<string, CampaignSelectOption>
      {...rest}
      size={size}
      showSearch={showSearch}
      optionFilterProp="label"
      filterOption={rest.filterOption ?? filterCampaignOption}
      placement={placement}
      builtinPlacements={rest.builtinPlacements ?? DOWNWARD_SELECT_PLACEMENTS}
      popupMatchSelectWidth={popupMatchSelectWidth}
      virtual={false}
      listHeight={320}
      options={resolvedOptions}
      suffixIcon={<ChevronDown size={isDock ? 13 : 15} strokeWidth={2.2} className="im-camp-select-chevron" />}
      className={[
        'im-campaign-select',
        isDock ? 'im-campaign-select--dock' : '',
        className ?? '',
      ].filter(Boolean).join(' ')}
      classNames={{
        ...staticClassNames,
        popup: {
          ...staticClassNames?.popup,
          root: [
            'im-campaign-select-popup',
            staticClassNames?.popup?.root ?? '',
          ].filter(Boolean).join(' '),
        },
      }}
      labelRender={labelProps => {
        const key = String(labelProps.value ?? '');
        const matched = optionByValue.get(key);
        const text = matched?.label
          ?? (typeof labelProps.label === 'string' && labelProps.label.trim() ? labelProps.label : key);
        return (
          <span className="im-camp-trigger-item" title={text}>
            <CampaignThumb
              imageUrl={matched?.imageUrl}
              label={text}
              isAggregate={matched?.isAggregate}
              size={thumbTriggerSize}
            />
            <span className="im-camp-trigger-label">{text}</span>
          </span>
        );
      }}
      optionRender={oriOption => {
        const data = oriOption.data;
        const statusMeta = formatStatusMeta(data.status, isEn);
        const platformSummary = data.platforms?.length
          ? data.platforms.map(formatPlatformName).join(' · ')
          : null;
        const subParts: string[] = [];
        if (data.isAggregate) {
          subParts.push(isEn ? 'Aggregated overview across all campaigns' : 'Tổng hợp dữ liệu tất cả chiến dịch');
        } else {
          if (platformSummary) subParts.push(platformSummary);
          else if (data.productService?.trim()) subParts.push(data.productService.trim());
        }
        const isSelected = String(rest.value ?? '') === String(data.value);

        return (
          <div className="im-camp-option-row">
            <CampaignThumb
              imageUrl={data.imageUrl}
              label={data.label}
              isAggregate={data.isAggregate}
              size="md"
            />
            <div className="im-camp-option-body">
              <div className="im-camp-option-title" title={data.label}>
                {data.label}
              </div>
              {(statusMeta || subParts.length > 0) && (
                <div className="im-camp-option-meta">
                  {statusMeta && (
                    <span className={`im-camp-status-pill is-${statusMeta.tone}`}>
                      <span className="im-camp-status-dot" aria-hidden="true" />
                      <span>{statusMeta.text}</span>
                    </span>
                  )}
                  {statusMeta && subParts.length > 0 && (
                    <span className="im-camp-meta-sep" aria-hidden="true">·</span>
                  )}
                  {subParts.length > 0 && (
                    <span className="im-camp-option-sub">{subParts.join(' · ')}</span>
                  )}
                </div>
              )}
            </div>
            {isSelected && (
              <span className="im-camp-option-check" aria-hidden="true">
                <Check size={15} strokeWidth={2.5} />
              </span>
            )}
          </div>
        );
      }}
    />
  );
}
