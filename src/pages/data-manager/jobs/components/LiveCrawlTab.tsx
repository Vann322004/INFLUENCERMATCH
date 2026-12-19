import { collectionOutcome, collectionOutcomeLabel, collectionWriteReceipt } from '../../../../services/collectionDecision';
import { saveCollectionResults } from '../../../../services/collectionResults';
import { mergeCrawledAvatar } from '../../../../services/crawledMedia';
import { useCollectionState } from '../../../../hooks/useCollectionState';
import React, { useRef, useState, useEffect } from 'react';
import { Alert, Card, Button, Input, Modal, Space, Tag, Typography, Spin, message, Empty, Select, Tooltip } from 'antd';
import { ReloadOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { crawlerService } from '../../../../services/api/crawlerService';
import type { CrawlPlatform, LiveCrawlResult } from '../../../../types/api/crawler.types';
import LiveCrawlInputBar from './live/LiveCrawlInputBar';
import LiveCrawlProfileCard from './live/LiveCrawlProfileCard';
import LiveCrawlVideoGrid from './live/LiveCrawlVideoGrid';
import { useLanguage } from '../../../../contexts/languageHooks';

const { Text } = Typography;

const DISMISS_REASONS = [
  { value: 'spam', label: 'Tài khoản spam / giả mạo' },
  { value: 'low_quality', label: 'Nội dung kém chất lượng / không phù hợp thương hiệu' },
  { value: 'off_niche', label: 'Không đúng ngành hàng / lĩnh vực' },
  { value: 'inactive', label: 'Kênh không hoạt động / đã ngừng đăng bài' },
  { value: 'duplicate', label: 'Trùng lặp với hồ sơ đã có trong hệ thống' },
  { value: 'other', label: 'Lý do khác' },
];

const PRIMARY_TYPE_LABELS: Record<string, string> = {
  KOC: 'KOC',
  KOL: 'KOL',
  BRAND: 'Nhãn hàng / Thương mại',
  SPAM: 'Rác / Spam',
  ORGANIZATION: 'Tổ chức / Báo chí',
};

interface LiveCrawlTabProps {
  onImportSuccess?: (result: LiveCrawlResult) => void;
  onDismiss?: (result: LiveCrawlResult, reason?: string) => void;
  defaultInput?: string;
  initialResult?: LiveCrawlResult;
}

export default function LiveCrawlTab({ onImportSuccess, onDismiss, defaultInput = '', initialResult }: LiveCrawlTabProps) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [inputUrl, setInputUrl] = useCollectionState(`live.${defaultInput}.input`, defaultInput);
  const [platform, setPlatform] = useCollectionState<CrawlPlatform>(`live.${defaultInput}.platform`, (initialResult?.platform as CrawlPlatform) || 'TIKTOK');
  const [loading, setLoading] = useCollectionState(`live.${defaultInput}.loading`, false, false);
  const [result, setResult] = useCollectionState<LiveCrawlResult | null>(`live.${defaultInput}.result`, initialResult || null);
  const [currentStep, setCurrentStep] = useCollectionState(`live.${defaultInput}.currentStep`, '', false);
  const [approving, setApproving] = useState(false);
  const submittingRef = useRef(false);
  const autoCrawledRef = useRef(false);
  const [dismissModalOpen, setDismissModalOpen] = useState(false);
  const [dismissReason, setDismissReason] = useState('');
  const [dismissReasonNote, setDismissReasonNote] = useState('');

  // Có dữ liệu chi tiết = đã cào thực tế: phải có followers hoặc bài viết
  const hasDetailedData = Boolean(
    result &&
    (result.followers != null ||
      (result.recent_posts && result.recent_posts.length > 0))
  );
  const writeReceipt = result ? collectionWriteReceipt(result, en) : null;

  const handleInputChange = (val: string) => {
    setInputUrl(val);
    const lower = val.toLowerCase();
    if (lower.includes('tiktok.com')) setPlatform('TIKTOK');
    else if (lower.includes('instagram.com')) setPlatform('INSTAGRAM');
    else if (lower.includes('facebook.com')) setPlatform('FACEBOOK');
  };

  const handleCrawl = async (crawlTarget?: string) => {
    if (loading) return;
    const target = (crawlTarget || inputUrl || defaultInput || initialResult?.username || '').trim();
    if (!target) {
      message.warning(en ? 'Enter a channel link or creator username to collect data.' : 'Vui lòng nhập đường dẫn kênh hoặc tên nhà sáng tạo để thu thập dữ liệu.');
      return;
    }

    setLoading(true);
    setCurrentStep(en ? 'Connecting to the data collection service…' : 'Đang kết nối tới dịch vụ thu thập dữ liệu...');

    try {
      setTimeout(() => setCurrentStep(en ? 'Reading creator profile details…' : 'Đang bóc tách thông tin hồ sơ nhà sáng tạo...'), 400);
      setTimeout(() => setCurrentStep(en ? 'Collecting recent posts…' : 'Đang trích xuất bài đăng gần nhất...'), 900);

      const res = await crawlerService.testScrape(target, platform);
      setResult(previous => mergeCrawledAvatar(res, previous));
      saveCollectionResults([res], 'manual');
      const latencySec = res.latency_ms ? (res.latency_ms / 1000).toFixed(1) : '0.5';
      const receipt = collectionWriteReceipt(res, en);
      if (res.status === 'error') message.error(res.error || (en ? 'Could not collect data.' : 'Không thu thập được dữ liệu'));
      else message.success(receipt ? `${receipt.title}${receipt.fresh ? ' · Fresh' : ''}`
        : (en ? `Data collected for @${res.username} in ${latencySec}s.` : `Thu thập thành công @${res.username}! (${latencySec} giây)`));
    } catch (err: any) {
      message.error(err.message || (en ? 'A server error occurred while collecting data.' : 'Lỗi khi thu thập dữ liệu từ máy chủ'));
    } finally {
      setLoading(false);
      setCurrentStep('');
    }
  };

  // Auto-crawl khi mở modal nếu chưa có dữ liệu followers / bài viết thực
  useEffect(() => {
    const target = (defaultInput || initialResult?.username || '').trim();
    if (!hasDetailedData && target && !autoCrawledRef.current) {
      autoCrawledRef.current = true;
      handleCrawl(target);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDismissConfirm = () => {
    if (!result) return;
    const reasonLabel = DISMISS_REASONS.find(r => r.value === dismissReason)?.label || dismissReason;
    const fullReason = [reasonLabel, dismissReasonNote].filter(Boolean).join(' — ');
    if (onDismiss) onDismiss(result, fullReason || undefined);
    setDismissModalOpen(false);
    setDismissReason('');
    setDismissReasonNote('');
  };

  // Quản trị viên thẩm định có toàn quyền Duyệt đưa kênh vào kiểm định (bỏ qua mọi rào cản AI)
  const canApprove = Boolean(result && result.username?.trim());

  const handleApproveForAudit = async () => {
    if (!result || submittingRef.current || !canApprove) return;
    submittingRef.current = true;
    setApproving(true);
    message.loading({ content: `Đang duyệt và đưa @${result.username} vào kiểm định...`, key: 'approve_audit' });
    try {
      const saved = await crawlerService.submitForReview(result);
      const queued: LiveCrawlResult = { ...result, candidate_id: saved.candidateId,
        decision: 'NEEDS_MANAGER_REVIEW',
        reason_codes: [...new Set([...(result.reason_codes || []), 'MANUAL_REVIEW_REQUESTED'])] };
      setResult(queued);
      saveCollectionResults([queued], 'manual');
      message.success({
        content: `Đã lưu @${result.username} vào danh sách chờ kiểm định.`,
        key: 'approve_audit',
      });
      if (onImportSuccess) onImportSuccess(queued);
    } catch (err: any) {
      message.error({ content: err.message || 'Lỗi khi đưa hồ sơ vào kiểm định', key: 'approve_audit' });
    } finally {
      submittingRef.current = false;
      setApproving(false);
    }
  };

  const calculateEngagementRate = () => {
    if (!result || !result.followers || !result.recent_posts || result.recent_posts.length === 0) return 0;
    const totalInteractions = result.recent_posts.reduce((acc, p) => acc + (p.likes || 0) + (p.comments || 0), 0);
    const avgInteractions = totalInteractions / result.recent_posts.length;
    return Number(((avgInteractions / result.followers) * 100).toFixed(2));
  };

  const engagementRate = calculateEngagementRate();

  const getDecisionTag = (dec?: string, primaryType?: string) => {
    const outcome = collectionOutcome(dec, primaryType);
    const label = collectionOutcomeLabel(outcome, en);
    return <Tag color={outcome === 'accepted' ? 'success' : outcome === 'rejected' ? 'error' : 'warning'}>{label}</Tag>;
  };

  // Nút loại bỏ hồ sơ — mở Modal có lý do
  const DismissButton = ({ size }: { size?: 'small' }) =>
    onDismiss ? (
      <Button
        danger
        size={size}
        style={{ borderRadius: 6, fontWeight: 500 }}
        onClick={() => setDismissModalOpen(true)}
      >
        Loại bỏ hồ sơ
      </Button>
    ) : null;

  return (
    <div>
      {/* Modal nhập lý do loại bỏ */}
      <Modal
        open={dismissModalOpen}
        title={<span style={{ color: '#DC2626', fontWeight: 700 }}>{en ? 'Remove profile' : 'Loại bỏ hồ sơ'} @{result?.username}</span>}
        okText={en ? 'Confirm removal' : 'Xác nhận loại bỏ'}
        cancelText={en ? 'Cancel' : 'Hủy'}
        okButtonProps={{ danger: true, disabled: !dismissReason }}
        onCancel={() => { setDismissModalOpen(false); setDismissReason(''); setDismissReasonNote(''); }}
        onOk={handleDismissConfirm}
        destroyOnClose
      >
        <div style={{ marginBottom: 16, color: '#475569', fontSize: 13 }}>
          Hồ sơ sẽ bị ẩn khỏi danh sách cần đối chiếu. Bạn có thể khôi phục lại trong mục <strong>Đã loại bỏ</strong>.
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontWeight: 600, fontSize: 13, display: 'block', marginBottom: 6 }}>
            Lý do loại bỏ <span style={{ color: '#EF4444' }}>*</span>
          </label>
          <Select
            style={{ width: '100%' }}
            placeholder="Chọn lý do..."
            value={dismissReason || undefined}
            onChange={setDismissReason}
            options={DISMISS_REASONS}
          />
        </div>
        <div>
          <label style={{ fontWeight: 600, fontSize: 13, display: 'block', marginBottom: 6 }}>
            Ghi chú thêm (tùy chọn)
          </label>
          <Input.TextArea
            rows={2}
            placeholder="Mô tả thêm nếu cần..."
            value={dismissReasonNote}
            onChange={(e) => setDismissReasonNote(e.target.value)}
            maxLength={200}
            showCount
          />
        </div>
      </Modal>

      {/* 1. Thanh tìm kiếm và chọn nền tảng (chỉ hiển thị khi mở chế độ thu thập thủ công, không có initialResult) */}
      {!initialResult && (
        <div style={{ marginBottom: 16 }}>
          <LiveCrawlInputBar
            inputUrl={inputUrl}
            platform={platform}
            loading={loading}
            onInputChange={handleInputChange}
            onPlatformChange={setPlatform}
            onCrawl={() => handleCrawl()}
          />
        </div>
      )}

      {/* 2. Trạng thái đang cào */}
      {loading && (
        <Card style={{ borderRadius: 12, textAlign: 'center', padding: '36px 20px', marginBottom: 20 }}>
          <Spin size="large" />
          <div style={{ marginTop: 16, fontSize: 14, fontWeight: 700, color: '#6D28D9' }}>
            {currentStep || (en ? `Collecting data for @${inputUrl || defaultInput}…` : `Đang trích xuất dữ liệu trực tiếp của @${inputUrl || defaultInput}...`)}
          </div>
          <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 4 }}>
            {en ? 'Collecting recent posts and channel metrics usually takes 5–15 seconds.' : 'Quá trình trích xuất trực tiếp bài đăng và thông số diễn ra trong khoảng 5 - 15 giây'}
          </div>
        </Card>
      )}

      {/* 3. Hồ sơ chưa có dữ liệu chi tiết */}
      {!loading && !hasDetailedData && (
        <Card style={{ borderRadius: 12, textAlign: 'center', padding: '36px 20px', marginBottom: 20 }}>
          <Empty
            description={
              <div>
                <p style={{ fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                  {en ? <>No post or channel data found for @{inputUrl || defaultInput || 'this account'}</> : <>Chưa có dữ liệu bài viết và thông số kênh cho @{inputUrl || defaultInput || 'tài khoản này'}</>}
                </p>
                <p style={{ color: '#64748B', fontSize: 13, margin: 0 }}>
                  {en ? 'Only the channel name has been recorded so far. Collect profile details and recent posts to review this creator.' : 'Hồ sơ mới chỉ được ghi nhận tên kênh từ quét tự động. Bấm nút dưới đây để trích xuất trực tiếp thông tin và bài đăng để đối chiếu.'}
                </p>
              </div>
            }
          >
            <Space size={12}>
              <Button
                type="primary"
                onClick={() => handleCrawl()}
                style={{ background: '#7C3AED', borderColor: '#7C3AED', fontWeight: 600 }}
              >
                {en ? 'Collect channel data' : 'Thu thập dữ liệu kênh'}
              </Button>
              {onDismiss && result && <DismissButton />}
            </Space>
          </Empty>
        </Card>
      )}

      {/* 4. Hiển thị kết quả thu thập khi đã có dữ liệu */}
      {result && !loading && hasDetailedData && (
        <div style={{ width: '100%', overflowX: 'hidden' }}>
          {writeReceipt && <Alert type="success" showIcon style={{ marginBottom: 16 }}
              title={<Space wrap>{writeReceipt.title}{writeReceipt.fresh && <Tag color="success">Fresh</Tag>}</Space>}
              description={<div>{writeReceipt.description}<div>ID hồ sơ: <code>{writeReceipt.creatorId}</code></div>
                {writeReceipt.fresh && <div>Dữ liệu mới nhất đã được đánh dấu Fresh. Phân loại kiểm định được giữ riêng.</div>}
              </div>} />
          }
          {/* Thanh công cụ quyết định thẩm định */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 16,
              padding: '12px 16px',
              background: '#FFFFFF',
              borderRadius: 10,
              border: '1px solid #E2E8F0',
            }}
          >
            <Space align="center" wrap>
              <Text strong style={{ fontSize: 14, color: '#0F172A' }}>
                {en ? 'Review channel:' : 'Đối chiếu kênh:'} @{result.username}
              </Text>
              <Tag color="geekblue" style={{ fontWeight: 600, borderRadius: 4 }}>
                {result.platform}
              </Tag>
              {result.primary_type && result.primary_type !== 'UNKNOWN' && (
                <Tag color="purple">
                  {PRIMARY_TYPE_LABELS[result.primary_type.toUpperCase()] || result.primary_type}
                </Tag>
              )}
              <Tooltip title={en ? 'Preliminary result from automated analysis' : 'Đánh giá sơ bộ tự động từ AI / Hệ thống quét'}>
                {getDecisionTag(result.decision, result.primary_type)}
              </Tooltip>
            </Space>

            <Space size={8} wrap>
              <Tooltip title={en ? 'Collect channel data again if details are incomplete' : 'Thu thập lại dữ liệu kênh nếu thông tin chưa đầy đủ'}>
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => handleCrawl()}
                  loading={loading}
                  disabled={approving}
                >
                  {en ? 'Collect again' : 'Thu thập lại'}
                </Button>
              </Tooltip>

              <DismissButton />

              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                onClick={handleApproveForAudit}
                loading={approving}
                disabled={!canApprove}
                style={{
                  background: '#16A34A',
                  borderColor: '#16A34A',
                  fontWeight: 600,
                  borderRadius: 6,
                  boxShadow: '0 2px 6px rgba(22, 163, 74, 0.25)',
                }}
              >
                Duyệt & Đưa vào kiểm định
              </Button>
            </Space>
          </div>

          {/* Hồ sơ KOC */}
          <LiveCrawlProfileCard result={result} engagementRate={engagementRate} />

          {/* Lưới bài đăng trích xuất */}
          <LiveCrawlVideoGrid result={result} />
        </div>
      )}
    </div>
  );
}
