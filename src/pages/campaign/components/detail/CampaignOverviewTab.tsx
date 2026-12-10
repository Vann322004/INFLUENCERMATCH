import { Avatar, Button } from 'antd';
import type { MenuProps } from 'antd';
import { Calendar, Check, Clock, FileText, Info, Layers, Play, PlaySquare, Tag, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import CampaignImage from '../../../../components/common/CampaignImage';
import type { CampaignResponse } from '../../../../types/api/campaign.types';
import type { CampaignStatusType, CampaignCreatorRow } from './campaignDetailTypes';
import { PlatformBrandChip, translateNiche, translateObjective } from './campaignDetailUtils';

const fmtMilestoneDate = (iso?: string | null, isEn = false) => {
  if (!iso) return isEn ? 'Unscheduled' : 'Chưa đặt lịch';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? (isEn ? 'Unscheduled' : 'Chưa đặt lịch') : d.toLocaleDateString(isEn ? 'en-US' : 'vi-VN');
};

interface Props {
  rawCampaign: CampaignResponse | null;
  currentStatus: CampaignStatusType;
  participatingCreators: CampaignCreatorRow[];
  handleNavigateToEdit: () => void;
  moreMenuItems: MenuProps['items'];
  onViewRequirements: () => void;
}

export const CampaignOverviewTab = ({ rawCampaign: c, participatingCreators, handleNavigateToEdit, onViewRequirements }: Props) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const unset = isEn ? 'Not set' : 'Chưa thiết lập';
  const briefCopy = c?.brief?.trim() || c?.productService?.trim() || '';

  const now = Date.now();
  const startMs = c?.startDate ? new Date(c.startDate).getTime() : NaN;
  const started =
    c?.status === 'ACTIVE' ||
    c?.status === 'COMPLETED' ||
    (!Number.isNaN(startMs) && startMs <= now && c?.status !== 'DRAFT');
  const ended = c?.status === 'COMPLETED';
  const milestones = [
    {
      key: 'created',
      label: isEn ? 'Campaign created' : 'Khởi tạo chiến dịch',
      date: fmtMilestoneDate(c?.createdAt, isEn),
      done: true,
    },
    {
      key: 'start',
      label: isEn ? 'Content rollout' : 'Triển khai nội dung',
      date: fmtMilestoneDate(c?.startDate, isEn),
      done: started,
    },
    {
      key: 'end',
      label: isEn ? 'Wrap-up & acceptance' : 'Tổng kết & nghiệm thu',
      date: fmtMilestoneDate(c?.endDate, isEn),
      done: ended,
    },
  ];

  return (
    <div className="cdetail-ov-grid">
      {/* Left Card: Brief & Deliverables */}
      <section className="cdetail-ov-card" aria-label={isEn ? 'Brief & Content Requirements' : 'Brief & yêu cầu nội dung'}>
        <div className="cdetail-ov-head">
          <span className="cdetail-ov-title-row">
            <span className="cdetail-ov-icon" aria-hidden="true"><FileText size={15} /></span>
            <h2>{isEn ? 'Brief & Content Requirements' : 'Brief & yêu cầu nội dung'}</h2>
          </span>
          <div className="cdetail-ov-head-actions">
            {c?.brief && (
              <button type="button" className="cdetail-dm-link-btn" onClick={onViewRequirements}>
                {isEn ? 'Full brief →' : 'Xem đầy đủ →'}
              </button>
            )}
            {c?.status === 'DRAFT' && (
              <Button size="small" onClick={handleNavigateToEdit}>{isEn ? 'Edit' : 'Chỉnh sửa'}</Button>
            )}
          </div>
        </div>

        <div className="cdetail-ov-brief-panel">
          <div className="cdetail-ov-brief-body">
            <div className="cdetail-ov-brief-thumb" aria-hidden="true">
              <CampaignImage src={c?.imageUrl} alt={c?.productService || c?.name || ''} className="cdetail-ov-brief-img" />
            </div>
            <div className="cdetail-ov-brief-copy">
              {c?.productService && c?.brief && c.productService.trim() !== c.brief.trim() && (
                <div className="cdetail-ov-product-name">{c.productService}</div>
              )}
              <p className="cdetail-ov-brief-text">
                {briefCopy || (isEn ? 'No campaign brief or product details yet.' : 'Chưa có mô tả brief hoặc sản phẩm cho chiến dịch này.')}
              </p>
            </div>
          </div>
          {!!c?.niches?.length && (
            <div className="cdetail-ov-niche-row">
              {c.niches.map((n) => (
                <span key={n} className="cdetail-ov-niche-pill">{translateNiche(n, isEn)}</span>
              ))}
            </div>
          )}
        </div>

        <div className="cdetail-ov-deliv-block">
          <div className="cdetail-ov-subhead">
            <span className="cdetail-ov-title-row">
              <span className="cdetail-ov-icon" aria-hidden="true"><PlaySquare size={15} /></span>
              <h3>{isEn ? 'Deliverables' : 'Ấn phẩm bàn giao'}</h3>
            </span>
            <span className="cdetail-ov-count im-tabular">
              {c?.deliverables?.length
                ? (isEn ? `${c.deliverables.length} items` : `${c.deliverables.length} hạng mục`)
                : (isEn ? '0 items' : '0 hạng mục')}
            </span>
          </div>

          {c?.deliverables?.length ? (
            <div className="cdetail-ov-deliv-list">
              {c.deliverables.map((d, index) => (
                <div className="cdetail-ov-deliv-row" key={index}>
                  <div className="cdetail-dm-deliverable-left">
                    <span className="cdetail-ov-deliv-thumb" aria-hidden="true">
                      <Play size={13} fill="currentColor" />
                    </span>
                    <PlatformBrandChip platform={d.platform} showLabel={false} />
                    <span className="cdetail-dm-deliverable-name">{d.contentType}</span>
                  </div>
                  <span className="cdetail-dm-qty-badge im-tabular">× {d.quantity}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="cdetail-dm-empty-note">{isEn ? 'No deliverables configured yet' : 'Chưa thiết lập ấn phẩm bàn giao'}</p>
          )}
        </div>
      </section>

      {/* Right Card: Campaign Info + Key Milestones */}
      <aside className="cdetail-ov-card is-right" aria-label={isEn ? 'Campaign Info & Milestones' : 'Thông tin chiến dịch'}>
        <div className="cdetail-ov-info-block">
          <div className="cdetail-ov-head">
            <span className="cdetail-ov-title-row">
              <span className="cdetail-ov-icon" aria-hidden="true"><Info size={15} /></span>
              <h3>{isEn ? 'Campaign Info' : 'Thông tin chiến dịch'}</h3>
            </span>
          </div>

          <div className="cdetail-ov-kv-list">
            <div className="cdetail-ov-kv-row">
              <span className="cdetail-ov-kv-k"><Tag size={13} aria-hidden="true" /> {isEn ? 'Objective' : 'Mục tiêu'}</span>
              <span className="cdetail-dm-obj-pill">{translateObjective(c?.objective, isEn)}</span>
            </div>
            <div className="cdetail-ov-kv-row">
              <span className="cdetail-ov-kv-k"><Layers size={13} aria-hidden="true" /> {isEn ? 'Platform' : 'Nền tảng'}</span>
              {c?.platforms?.length ? (
                <div className="cdetail-dm-chip-list">
                  {c.platforms.map((p) => <PlatformBrandChip key={p} platform={p} />)}
                </div>
              ) : <strong>{unset}</strong>}
            </div>
            <div className="cdetail-ov-kv-row">
              <span className="cdetail-ov-kv-k"><Users size={13} aria-hidden="true" /> {isEn ? 'Audience' : 'Khán giả'}</span>
              <strong className="cdetail-ov-kv-v">
                {c?.targetAudiences?.length ? c.targetAudiences.join(' · ') : unset}
              </strong>
            </div>
            <div className="cdetail-ov-kv-row">
              <span className="cdetail-ov-kv-k"><Calendar size={13} aria-hidden="true" /> {isEn ? 'Creators' : 'Nhà sáng tạo'}</span>
              <div className="cdetail-ov-creators-val">
                {participatingCreators.length > 0 && (
                  <Avatar.Group max={{ count: 3 }} size={22}>
                    {participatingCreators.map((cr) => (
                      <Avatar key={cr.id} src={cr.avatar || undefined} alt={cr.name}>
                        {(cr.name || 'K').slice(0, 1).toUpperCase()}
                      </Avatar>
                    ))}
                  </Avatar.Group>
                )}
                <strong className="cdetail-ov-kv-v im-tabular">
                  {c?.targetCreatorCount != null ? (isEn ? `${c.targetCreatorCount} creators` : `${c.targetCreatorCount} kênh`) : unset}
                </strong>
              </div>
            </div>
          </div>
        </div>

        <div className="cdetail-ov-mile-block">
          <div className="cdetail-ov-head">
            <span className="cdetail-ov-title-row">
              <span className="cdetail-ov-icon" aria-hidden="true"><Clock size={15} /></span>
              <h3>{isEn ? 'Key Milestones' : 'Tiến trình chính'}</h3>
            </span>
          </div>

          <div className="cdetail-dm-milestone-list">
            {milestones.map((m) => (
              <div key={m.key} className={`cdetail-dm-milestone-item ${m.done ? 'is-done' : ''}`}>
                <span className="cdetail-dm-milestone-dot" aria-hidden="true">
                  {m.done ? <Check size={10} strokeWidth={3} /> : null}
                </span>
                <div className="cdetail-dm-milestone-text">
                  <span className="cdetail-dm-milestone-name">{m.label}</span>
                  <span className="cdetail-dm-milestone-date im-tabular">{m.date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
