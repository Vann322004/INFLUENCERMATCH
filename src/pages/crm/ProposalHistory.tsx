import { useState } from 'react';
import { HistoryOutlined } from '@ant-design/icons';
import type { DealHistory } from '../../services/api/dealService';

const labels: Record<string, string> = {
  DEAL_CREATED: 'Chuẩn bị lời mời',
  CONNECT_REQUEST_SENT: 'Gửi lời mời kết nối',
  CONNECT_REQUEST_WITHDRAWN: 'Thu hồi lời mời kết nối',
  CONNECT_INTERESTED: 'Quan tâm lời mời kết nối',
  CONNECT_DECLINED: 'Từ chối lời mời kết nối',
  OFFER: 'Cập nhật đề xuất',
  COUNTEROFFER: 'Đề xuất thay đổi',
  PROPOSAL_ACCEPTED: 'Đồng ý đề xuất',
  DEAL_DECLINED: 'Từ chối đề xuất',
  INVITATION_CREATED: 'Phát hành lời mời',
  DEAL_CONFIRMED: 'Xác nhận hợp tác',
  DEAL_CANCEL: 'Hủy thỏa thuận',
  DEAL_START: 'Bắt đầu hợp tác',
  DEAL_CANCELLED: 'Hủy thỏa thuận',
};

const kocActions = new Set(['COUNTEROFFER', 'PROPOSAL_ACCEPTED', 'DEAL_DECLINED', 'CONNECT_INTERESTED', 'CONNECT_DECLINED']);
const kpiLabels: Record<string, string> = { VIEWS: 'Lượt xem', CLICKS: 'Lượt nhấp', LIKES: 'Lượt thích', COMMENTS: 'Bình luận', SHARES: 'Lượt chia sẻ' };

const formatShortTime = (iso: string) => {
  const d = new Date(iso);
  const dd = d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' });
  const hh = d.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
  return `${dd} · ${hh}`;
};

export default function ProposalHistory({ history }: { history: DealHistory }) {
  const [expanded, setExpanded] = useState(false);
  const events = [...history.events].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visibleEvents = expanded ? events : events.slice(0, 3);
  const proposalFeeByRevision = new Map(history.proposals.map(p => [p.revision, p.fee]));

  return (
    <section className="contact-history-card">
      <div className="contact-history-head">
        <span className="contact-history-title"><HistoryOutlined /> Lịch sử thương lượng</span>
        {events.length > 0 && (
          <button type="button" className="contact-history-toggle" onClick={() => setExpanded(prev => !prev)}>
            {expanded ? 'Thu gọn' : `Xem tất cả (${events.length})`}
          </button>
        )}
      </div>

      {visibleEvents.length > 0 ? (
        <ul className={`contact-history-list${expanded ? ' is-expanded' : ''}`}>
          {visibleEvents.map((event, index) => {
            const isKoc = kocActions.has(event.action);
            const fee = proposalFeeByRevision.get(event.revision);
            const actionText = labels[event.action] ?? 'Cập nhật thỏa thuận';
            return (
              <li key={index} className="contact-history-row">
                <div className="contact-history-row-main">
                  <span className={`contact-history-actor ${isKoc ? 'is-koc' : 'is-brand'}`}>
                    {isKoc ? 'KOC' : 'Brand'}
                  </span>
                  <span className="contact-history-desc">
                    {actionText} (Bản {event.revision})
                    {fee != null && ['OFFER', 'COUNTEROFFER', 'PROPOSAL_ACCEPTED'].includes(event.action)
                      ? ` · ${fee.toLocaleString('vi-VN')} ₫`
                      : ''}
                  </span>
                  <time className="contact-history-time">{formatShortTime(event.createdAt)}</time>
                </div>
                {expanded && (
                  <>
                    {event.metadata?.agreementSource && (
                      <p className="contact-history-sub">
                        {event.metadata.agreementSource === 'PORTAL' ? 'Nhà sáng tạo đồng ý trên InfluencerMatch' : 'Thỏa thuận ngoài hệ thống'}
                        {event.metadata.evidenceSource ? ` · ${event.metadata.evidenceSource}` : ''}
                      </p>
                    )}
                    {event.metadata?.evidenceDescription && <p className="contact-history-sub">{event.metadata.evidenceDescription}</p>}
                    {event.metadata?.evidenceUrl?.startsWith('https://') && (
                      <a className="contact-history-sub" href={event.metadata.evidenceUrl} target="_blank" rel="noopener noreferrer">
                        Xem bằng chứng thỏa thuận
                      </a>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="contact-history-empty">Chưa có sự kiện được lưu.</p>
      )}

      {expanded && history.proposals.length > 0 && (
        <div className="contact-history-proposals">
          {history.proposals.map(proposal => (
            <p key={proposal.revision}>
              Bản {proposal.revision} · {proposal.sentAt ? formatShortTime(proposal.sentAt) : proposal.sentAt === null ? 'Bản nháp' : formatShortTime(proposal.createdAt)} · {proposal.kind === 'COUNTEROFFER' ? 'Nhà sáng tạo đề xuất' : 'Thương hiệu đề xuất'} · {proposal.fee.toLocaleString('vi-VN')} ₫
              {proposal.kpiType && proposal.kpiTarget != null
                ? ` · KPI cam kết: ${kpiLabels[proposal.kpiType] ?? proposal.kpiType} ≥ ${proposal.kpiTarget.toLocaleString('vi-VN')}`
                : ' · Không cam kết KPI'}
              <br />{proposal.terms}
              {proposal.deliverables.map((item, index) => <span key={index}>
                <br />{item.quantity} × {item.contentType} · {formatShortTime(item.dueAt)} · {item.maxRevisionRounds} vòng sửa
                <br />{item.acceptanceChecklist?.join(' · ')}
              </span>)}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
