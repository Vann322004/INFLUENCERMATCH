import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Skeleton, Typography, Button, Pagination, Select } from 'antd';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Creator, BrandCampaignItem } from './types';
import CreatorCard from './CreatorCard';
import CreatorListItem from './CreatorListItem';

const { Title, Paragraph } = Typography;

interface CreatorGridListProps {
  loading: boolean;
  loadingMessage?: string;
  isMatching: boolean;
  creators: Creator[];
  paginatedCreators: Creator[];
  totalCount: number;
  viewMode: 'grid' | 'list';
  matchedCampaign: BrandCampaignItem | null;
  safeCurrentPage: number;
  pageSize: number;
  selectedCreatorIds: Set<string>;
  onToggleSelectCreator: (id: string) => void;
  onOpenCreator: (creator: Creator) => void;
  onOpenShortlist: (creator: Creator, e?: React.MouseEvent) => void;
  onShare: (creator: Creator) => void;
  onMessage: () => void;
  onResetFilters: () => void;
  onRequestCollection: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export const CreatorGridList: React.FC<CreatorGridListProps> = ({
  loading,
  loadingMessage,
  isMatching,
  paginatedCreators,
  totalCount,
  viewMode,
  matchedCampaign,
  safeCurrentPage,
  pageSize,
  selectedCreatorIds,
  onToggleSelectCreator,
  onOpenCreator,
  onOpenShortlist,
  onShare,
  onMessage,
  onResetFilters,
  onRequestCollection,
  onPageChange,
  onPageSizeChange,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const prefersReducedMotion = useReducedMotion();

  if (loading || isMatching) {
    const skeletonCount = viewMode === 'grid' ? 6 : 4;
    return (
      <div className="cdiscovery-skeleton-wrap" role="status" aria-live="polite">
        <div className="cdiscovery-skeleton-status">
          {loadingMessage || (isEn ? 'Loading creators from system…' : 'Đang tải danh sách Nhà sáng tạo từ hệ thống…')}
        </div>
        <div className={viewMode === 'grid' ? 'cdiscovery-cards-grid' : 'cdiscovery-skeleton-list'}>
          {Array.from({ length: skeletonCount }).map((_, idx) => (
            <Card key={idx} className="cdiscovery-skeleton-card" variant="borderless">
              <Skeleton active avatar={{ size: 48, shape: 'circle' }} paragraph={{ rows: viewMode === 'grid' ? 3 : 2 }} />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (totalCount === 0) {
    return (
      <Card
        variant="borderless"
        style={{
          borderRadius: 16,
          border: '1px solid #E2E8F0',
          textAlign: 'center',
          padding: '60px 20px',
          background: '#FFFFFF',
        }}
      >
        <div style={{ fontSize: 44, marginBottom: 12 }}>🔍</div>
        <Title level={4} style={{ color: '#0F172A', marginBottom: 6 }}>
          {matchedCampaign ? (isEn ? 'No verified matching channels found yet' : 'Chưa tìm thấy kênh phù hợp đã được xác minh') : (isEn ? 'Select a campaign to find matching creators' : 'Chọn chiến dịch để tìm nhà sáng tạo phù hợp')}
        </Title>
        <Paragraph style={{ color: '#64748B', maxWidth: 500, margin: '0 auto 16px auto', fontSize: 13.5 }}>
          {isEn
            ? 'Check your keywords or filters. If you know the exact channel, enter its link or username to collect and add it to the campaign.'
            : 'Kiểm tra lại từ khóa hoặc bộ lọc. Nếu bạn biết chính xác kênh cần thêm, hãy nhập link hoặc username để cào và thêm vào chiến dịch.'}
        </Paragraph>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Button onClick={onResetFilters}>{isEn ? 'Reset filters' : 'Đặt lại bộ lọc'}</Button>
          {matchedCampaign && <Button type="primary" onClick={onRequestCollection}
            style={{ background: '#6D28D9', borderRadius: 10, height: 40, fontWeight: 500 }}>
            {isEn ? 'Add external creator' : 'Thêm nhà sáng tạo ngoài hệ thống'}
          </Button>}
        </div>
      </Card>
    );
  }

  const startItem = totalCount === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endItem = Math.min(safeCurrentPage * pageSize, totalCount);

  const groups = [
    { key: 'matched', title: matchedCampaign ? (isEn ? 'Matching criteria' : 'Phù hợp yêu cầu') : (isEn ? 'Creators' : 'Nhà sáng tạo'), items: paginatedCreators.filter(creator => !creator.isSimilarFallback) },
    { key: 'expanded', title: isEn ? 'Extended results' : 'Kết quả mở rộng', items: paginatedCreators.filter(creator => creator.isSimilarFallback) },
  ];
  return (
    <>
      {groups.map(group => group.items.length > 0 && <section key={group.key} className="cdiscovery-result-group">
      <header className="cdiscovery-result-group-heading">
        <h3>{group.title}</h3><span>{isEn ? `Showing ${startItem}–${endItem} of ${totalCount} channels` : `Hiển thị ${startItem}–${endItem} / ${totalCount} kênh`}</span>
      </header>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={viewMode}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {viewMode === 'grid' ? (
            <div className="cdiscovery-cards-grid">
              {group.items.map((creator, index) => (
                <CreatorCard
                  key={creator.id}
                  creator={creator}
                  index={index}
                  isSelected={selectedCreatorIds.has(creator.id)}
                  matchedCampaign={matchedCampaign}
                  safeCurrentPage={safeCurrentPage}
                  onToggleSelect={onToggleSelectCreator}
                  onOpenCreator={onOpenCreator}
                  onOpenShortlist={onOpenShortlist}
                  onMessage={onMessage}
                />
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {group.items.map((creator, index) => (
                <CreatorListItem
                  key={creator.id}
                  creator={creator}
                  index={index}
                  isSelected={selectedCreatorIds.has(creator.id)}
                  matchedCampaign={matchedCampaign}
                  onToggleSelect={onToggleSelectCreator}
                  onOpenCreator={onOpenCreator}
                  onOpenShortlist={onOpenShortlist}
                />
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      </section>)}
      {/* Phân trang chân trang */}
      <div className="cdiscovery-pagination-row">
        <div className="cdiscovery-pagination-count">
          {isEn
            ? <>Showing <strong style={{ color: '#0F172A' }}>{startItem}–{endItem}</strong> of <strong style={{ color: '#0F172A' }}>{totalCount}</strong> results</>
            : <>Hiển thị <strong style={{ color: '#0F172A' }}>{startItem}–{endItem}</strong> / <strong style={{ color: '#0F172A' }}>{totalCount}</strong> kết quả</>}
        </div>

        <Pagination
          current={safeCurrentPage}
          pageSize={pageSize}
          total={totalCount}
          onChange={onPageChange}
          showSizeChanger={false}
        />

        <div className="cdiscovery-page-size-wrap">
          <span>{isEn ? 'Show:' : 'Hiển thị:'}</span>
          <Select
            value={pageSize}
            onChange={onPageSizeChange}
            options={[
              { value: 6, label: isEn ? '6 / page' : '6 / trang' },
              { value: 9, label: isEn ? '9 / page' : '9 / trang' },
              { value: 12, label: isEn ? '12 / page' : '12 / trang' },
              { value: 18, label: isEn ? '18 / page' : '18 / trang' },
            ]}
            style={{ width: 112 }}
          />
        </div>
      </div>
    </>
  );
};

export default CreatorGridList;

