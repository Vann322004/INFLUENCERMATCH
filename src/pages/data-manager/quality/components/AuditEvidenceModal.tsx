import { useEffect, useRef, useState } from 'react';
import { Alert, Avatar, Button, Card, Modal, Progress, Skeleton, Space, Tag, Typography } from 'antd';
import { GlobalOutlined } from '@ant-design/icons';
import LiveCrawlVideoGrid from '../../jobs/components/live/LiveCrawlVideoGrid';
import { crawlerService } from '../../../../services/api/crawlerService';
import { auditActionLabel, auditHttpUrl, auditProfileUrl, auditRecommendation } from '../../../../services/auditPresentation';
import { PLATFORM_COLOR_MAP } from '../types';
import type { AuditItem } from './BatchAuditTab';
import type { QualityItem } from '../types';
import AuditDecisionPanel from './AuditDecisionPanel';

const { Text } = Typography;

const REASON_LABELS: Record<string, string> = {
  BR01_REJECT_COMMERCIAL_STORE: 'Kênh bán hàng / Gian hàng thương mại',
  BR01_REJECT_ORGANIZATION: 'Cơ quan / Báo chí / Tổ chức không phải cá nhân',
  BR01_REJECT_SPAM_CATALOG: 'Nội dung quảng cáo / Sao chép video',
  TIER0_REJECT_LOW_FOLLOWERS: 'Lượng người theo dõi quá thấp - dưới 1.000',
  TIER0_STORE_HANDLE_REQUIRES_POST_EVIDENCE: 'Tên kênh chứa từ khóa bán hàng',
  BR08_INSUFFICIENT_DATA: 'Thiếu dữ liệu bài đăng để xác minh',
  AUDIT_REQUIRES_REVIEW: 'Cần người duyệt đối chiếu thêm',
  REJECTED_BY_DATA_MANAGER: 'Quản lý từ chối thủ công',
  DATA_MANAGER_REJECTED: 'Quản lý đã loại bỏ hồ sơ',
  TIER0_AUTO_ACCEPT_KOC: 'Đạt chuẩn KOC',
  TIER0_AUTO_ACCEPT_KOL: 'Đạt chuẩn KOL',
  TIER0_KOL_MET: 'Đạt tiêu chuẩn KOL có uy tín hoặc chứng nhận',
  BR05_AUTO_ACCEPT_KOC: 'Nội dung và tương tác có tín hiệu phù hợp KOC',
  BR05_AUTO_ACCEPT_KOL: 'Nội dung và độ phủ có tín hiệu phù hợp KOL',
  BR05_DUAL_KOC_KOL_AMBIGUITY: 'Chưa phân biệt rõ KOC và KOL',
  BR06_SELECTIVE_REVIEW_CREATOR_WITH_SHOP: 'Nhà sáng tạo có hoạt động bán hàng, cần đối chiếu nội dung',
  BR06_SELECTIVE_REVIEW_KOC_POTENTIAL: 'Có tiềm năng KOC, cần người quản lý xác minh',
  BR06_SELECTIVE_REVIEW_KOL_POTENTIAL: 'Có tiềm năng KOL, cần người quản lý xác minh',
  KOC_03_PASSED: 'Phần lớn bài đăng có nội dung trải nghiệm',
  KOC_04_PASSED: 'Có nhận xét ưu và nhược điểm cụ thể',
  KOC_05_PASSED: 'Có bằng chứng trải nghiệm độc lập',
  KOL_03_PASSED: 'Có nội dung chuyên môn nhất quán',
  KOL_MEGA_INFLUENCER: 'Có độ phủ người theo dõi lớn',
  KOL_EXPERTISE_PASSED: 'Có bằng chứng chuyên môn',
  KOL_INFLUENCE_PASSED: 'Có bằng chứng về tầm ảnh hưởng',
  INSUFFICIENT_POST_PREVIEWS: 'Chưa đủ bài đăng để tự động kết luận',
};

export function formatReason(code: string): string {
  return REASON_LABELS[code] || code;
}

function formatMatchedSignal(signal: string): string {
  const labels: Record<string, string> = {
    BIO_HAS_COMMERCIAL_SELLER: 'Thông tin kênh có dấu hiệu bán hàng',
    BIO_HAS_STATE_MEDIA: 'Thông tin kênh có dấu hiệu cơ quan hoặc báo chí',
    HAS_OWN_SHOP_OR_SELLING: 'Có hoạt động bán hàng',
    CREATOR_PERSONA_DETECTED: 'Có dấu hiệu tài khoản cá nhân',
    BIO_HAS_KOC_REVIEW_KEYWORDS: 'Tiểu sử có nội dung đánh giá sản phẩm',
    HAS_AFFILIATE_LINK: 'Có liên kết tiếp thị',
    BIO_HAS_KOL_EXPERTISE_TITLE: 'Có chức danh hoặc chuyên môn trong tiểu sử',
    BIO_HAS_INFLUENCE_SIGNAL: 'Có dấu hiệu hoạt động chuyên môn hoặc ảnh hưởng',
    HAS_WORK_CONTACT: 'Có thông tin liên hệ công việc',
    TIER0_KOL_MET: 'Đạt điều kiện nhận diện KOL',
    TIER0_KOC_MET: 'Đạt điều kiện nhận diện KOC',
  };
  if (labels[signal]) return labels[signal];
  const counted = signal.match(/^(POSTS_HAS_COMMERCIAL|POSTS_HAS_STATE_MEDIA|POSTS_HAS_SPAM_CATALOG|KOC_REVIEW_POSTS|KOC_OPINION_POSTS|KOL_EXPERTISE_POSTS)_(\d+)$/);
  if (!counted) return signal;
  const count = counted[2];
  const descriptions: Record<string, string> = {
    POSTS_HAS_COMMERCIAL: 'bài có dấu hiệu bán hàng',
    POSTS_HAS_STATE_MEDIA: 'bài có dấu hiệu cơ quan hoặc báo chí',
    POSTS_HAS_SPAM_CATALOG: 'bài có dấu hiệu quảng cáo hàng loạt',
    KOC_REVIEW_POSTS: 'bài có nội dung đánh giá',
    KOC_OPINION_POSTS: 'bài có nhận xét cụ thể',
    KOL_EXPERTISE_POSTS: 'bài có nội dung chuyên môn',
  };
  return `${count} ${descriptions[counted[1]]}`;
}

export default function AuditEvidenceModal({
  item,
  runId,
  onClose,
  dryRun = false,
  onReviewed,
}: {
  item: AuditItem | null;
  runId: string;
  onClose: () => void;
  dryRun?: boolean;
  onReviewed?: (value: QualityItem) => void;
}) {
  const [evidence, setEvidence] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [decisionOpen, setDecisionOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [decisionOpen, item?.creatorId]);

  useEffect(() => {
    if (!item) return;
    let active = true;
    setEvidence(null);
    setDecisionOpen(false);
    setError('');
    setLoading(true);

    const request =
      item.posts !== undefined
        ? Promise.resolve({ ...item, evidenceSource: 'AUDIT_SNAPSHOT' })
        : crawlerService.getAuditEvidence(item.creatorId, item.platform, item.username, runId);

    request
      .then((value) => {
        if (active) setEvidence(value);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Không tải được dữ liệu hồ sơ đã lưu.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [item, runId]);

  if (!item) return null;

  const profileUrl = auditProfileUrl({ ...item, profileUrl: evidence?.profileUrl || item?.profileUrl });
  const recommendation = auditRecommendation(item);
  const isJunk = recommendation === 'excluded';
  const isValid = recommendation === 'valid';
  const ruleTrace = evidence?.ruleTrace || item.ruleTrace;
  const confidenceBreakdown = evidence?.dataConfidenceBreakdown || item.dataConfidenceBreakdown;

  return (
    <Modal
      rootClassName="audit-evidence-dialog"
      centered
      styles={{
        container: { height: 'min(840px, calc(100dvh - 32px))', display: 'flex', flexDirection: 'column', overflow: 'hidden' },
        header: { flexShrink: 0 },
        body: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' },
        footer: { flexShrink: 0 },
      }}
      open={!!item}
      title={
        <Space align="center" size={10}>
          <Avatar
            style={{
              backgroundColor: isJunk ? '#ff4d4f' : isValid ? '#52c41a' : '#faad14',
              color: '#fff',
              fontWeight: 'bold',
            }}
          >
            {(item.displayName || item.username || '?').charAt(0).toUpperCase()}
          </Avatar>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>
              {item.displayName || item.username}{' '}
              <Tag color={PLATFORM_COLOR_MAP[item.platform?.toLowerCase() || ''] || 'blue'}>
                {item.platform}
              </Tag>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', fontWeight: 400 }}>@{item.username}</div>
          </div>
        </Space>
      }
      onCancel={onClose}
      width={980}
      footer={
        <Space wrap>
          {profileUrl && (
            <Button
              icon={<GlobalOutlined />}
              href={profileUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Mở kênh gốc
            </Button>
          )}
          {onReviewed && <Button type="primary" onClick={() => setDecisionOpen(value => !value)}>
            {decisionOpen ? 'Quay lại bằng chứng' : 'Xử lý hồ sơ'}
          </Button>}
          <Button onClick={onClose}>
            Đóng
          </Button>
        </Space>
      }
    >
      <div ref={scrollRef} className="audit-modal-scroll">
      <div style={{ marginTop: 12, display: decisionOpen ? 'none' : undefined }}>
        {isJunk ? (
          <Alert
            type="error"
            showIcon
            message="Đề xuất loại hồ sơ: có dấu hiệu bán hàng hoặc nội dung không phù hợp"
            description={
              <div>
                <p style={{ margin: '4px 0' }}>
                  Lý do vi phạm:{' '}
                  <strong>
                    {item.reasonCodes?.length
                      ? item.reasonCodes.map(formatReason).join(', ')
                      : 'Phát hiện tín hiệu bán hàng / spam hoặc không đạt chuẩn cá nhân sáng tạo.'}
                  </strong>
                </p>
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  Đây là đề xuất từ nội dung đã lưu. Đối chiếu kênh gốc trước khi quyết định loại hồ sơ.
                </span>
              </div>
            }
            style={{ marginBottom: 16 }}
          />
        ) : isValid ? (
          <Alert
            type="success"
            showIcon
            message="Đề xuất giữ lại hồ sơ nhà sáng tạo"
            description="Nội dung đã lưu có tín hiệu phù hợp. Đề xuất này chưa phải quyết định duyệt hồ sơ."
            style={{ marginBottom: 16 }}
          />
        ) : (
          <Alert
            type="warning"
            showIcon
            message="Hồ sơ cần người quản lý đối chiếu thêm"
            description={
              item.reasonCodes?.length
                ? `Lý do: ${item.reasonCodes.map(formatReason).join(', ')}`
                : 'Chưa đủ bài đăng để hệ thống tự động kết luận an toàn. Vui lòng kiểm tra các mẫu bài viết bên dưới.'
            }
            style={{ marginBottom: 16 }}
          />
        )}

        <div className="audit-profile-summary">
          <div className="audit-profile-status">
            <span className="audit-profile-status-label">Đánh giá hiện tại</span>
            <Tag color={isJunk ? 'red' : isValid ? 'green' : 'orange'}>
              {auditActionLabel(item, dryRun)}
            </Tag>
          </div>
          <div className="audit-profile-facts">
            <div className="audit-profile-fact">
              <span>Nền tảng</span>
              <Tag color={PLATFORM_COLOR_MAP[item.platform?.toLowerCase() || ''] || 'blue'}>{item.platform}</Tag>
            </div>
            <div className="audit-profile-fact">
              <span>Người theo dõi</span>
              <strong>{Number(item.followers || 0).toLocaleString('vi-VN')}</strong>
            </div>
            <div className="audit-profile-fact">
              <span>Bài đăng đã xem</span>
              <strong>{item.postsChecked || 0}</strong>
            </div>
            <div className="audit-profile-fact">
              <span>Điểm chất lượng dữ liệu</span>
              <strong style={{ color: item.newConfidence >= 0.7 ? '#15803d' : item.newConfidence >= 0.4 ? '#b45309' : '#b91c1c' }}>
                {Math.round((item.newConfidence || 0) * 100)}%
              </strong>
            </div>
          </div>
        </div>

        {(ruleTrace || confidenceBreakdown) && (
          <Card className="audit-explanation-card" size="small" title="Vì sao hệ thống đưa ra gợi ý này?">
            {ruleTrace && <div className="audit-rule-explanation">
              <div className="audit-explanation-heading">
                <Text strong>Căn cứ kiểm tra</Text>
                <Tag color="purple">Bộ quy tắc {ruleTrace.version}</Tag>
              </div>
              <div className="audit-rule-facts">
                <div><span>Bài có nội dung đánh giá</span><strong>{Number(ruleTrace.observed.review_post_count || 0)} / {Number(ruleTrace.observed.posts_count || 0)}</strong></div>
                <div><span>Bài có nhận xét cụ thể</span><strong>{Number(ruleTrace.observed.opinion_post_count || 0)}</strong></div>
                <div><span>Bài có nội dung chuyên môn</span><strong>{Number(ruleTrace.observed.expertise_post_count || 0)}</strong></div>
                <div><span>Bài có dấu hiệu bán hàng</span><strong>{Number(ruleTrace.observed.commercial_post_count || 0)}</strong></div>
              </div>
              <Text type="secondary" className="audit-threshold-note">
                Với nhánh đánh giá KOC/KOL, hệ thống cần tối thiểu {ruleTrace.thresholds.minimumPostsForKocKol} bài để xét tỷ lệ nội dung; tỷ lệ bài đánh giá KOC tham khảo từ {Math.round(ruleTrace.thresholds.minimumKocReviewRatio * 100)}%.
              </Text>
              {!!ruleTrace.matchedSignals?.length && <div className="audit-matched-signals">
                <span>Dấu hiệu tìm thấy</span>
                <div>{ruleTrace.matchedSignals.map(signal => <Tag key={signal}>{formatMatchedSignal(signal)}</Tag>)}</div>
              </div>}
            </div>}
            {confidenceBreakdown && <div className="audit-confidence-explanation">
              <div className="audit-explanation-heading">
                <Text strong>Điểm chất lượng dữ liệu: {confidenceBreakdown.scorePercent}%</Text>
                <Text type="secondary">Không phải xác suất phân loại đúng</Text>
              </div>
              <div className="audit-confidence-components">
                {confidenceBreakdown.components.map(component => <div className="audit-confidence-component" key={component.key}>
                  <div><span>{component.label} <Text type="secondary">({Math.round(component.weight * 100)}%)</Text></span><strong>{Math.round(component.score * 100)}%</strong></div>
                  <Progress percent={Math.round(component.score * 100)} showInfo={false} size="small" />
                </div>)}
              </div>
            </div>}
          </Card>
        )}

        {(
          <Card
            size="small"
            title="Tiểu sử kênh"
            className="audit-profile-bio"
            style={{ marginTop: 16 }}
          >
            <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 13 }}>
              {evidence?.bio || item.bio || <Text type="secondary">Chưa có tiểu sử kênh trong dữ liệu đã lưu.</Text>}
            </Typography.Paragraph>
          </Card>
        )}

        <div className="audit-post-evidence" style={{ marginTop: 20 }}>
          {loading ? (
            <Skeleton active paragraph={{ rows: 3 }} />
          ) : error ? (
            <Alert type="error" message={error} />
          ) : (
            <LiveCrawlVideoGrid context="audit" result={{ status: 'success', platform: item.platform,
              username: item.username, recent_posts: (evidence?.posts || []).map((post: any) => ({
                ...post,
                coverUrl: auditHttpUrl(post.coverUrl || post.thumbnailUrl),
                postUrl: auditHttpUrl(post.postUrl) || '',
              })) }} />
          )}
        </div>
      </div>
      {(evidence?.duplicateAccounts || item.duplicateAccounts)?.length > 1 && <Alert type="warning" showIcon
        style={{ marginTop: 12 }} title="Có nhiều hồ sơ cùng kênh nhưng khác external ID"
        description={<div>Đối chiếu kênh gốc và thời điểm thu thập trước khi giữ hoặc loại từng hồ sơ.
          {(evidence?.duplicateAccounts || item.duplicateAccounts).map((account: { creatorId: string; externalId: string }) =>
            <div key={account.creatorId}><Text copyable>{account.externalId}</Text> · <Text copyable>{account.creatorId}</Text></div>)}
        </div>} />}
      {onReviewed && decisionOpen && <AuditDecisionPanel key={item.creatorId} item={item} onReviewed={onReviewed} />}
      </div>
    </Modal>
  );
}
