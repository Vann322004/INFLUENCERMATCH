import React from 'react';
import { useTranslation } from 'react-i18next';


export const DiscoveryHeader: React.FC = () => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en');

  return (
    <>
      {/* 2. Tiêu đề trang */}
      <div className="cdiscovery-header-section">
        <h1 className="cdiscovery-header-title">{isEn ? 'Discover Creators' : 'Khám phá Nhà sáng tạo'}</h1>
        <p className="cdiscovery-header-sub">
          {isEn
            ? 'Find matching creators by name, niche, engagement, and content style.'
            : 'Tìm kiếm Nhà sáng tạo phù hợp theo tên, ngành hàng, tương tác và phong cách nội dung.'}
        </p>
      </div>
    </>
  );
};

export default DiscoveryHeader;

