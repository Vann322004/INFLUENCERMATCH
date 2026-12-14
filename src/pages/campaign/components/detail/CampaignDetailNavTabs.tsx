import React from 'react';
import { Calendar, FileText, LayoutGrid, Users, Wallet } from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';

export type CampaignDetailTabKey = 'overview' | 'creators' | 'budget' | 'timeline' | 'guidelines';

interface CampaignDetailNavTabsProps {
  activeTab: CampaignDetailTabKey;
  setActiveTab: (tab: CampaignDetailTabKey) => void;
  creatorsCount: number;
}

export const CampaignDetailNavTabs: React.FC<CampaignDetailNavTabsProps> = ({
  activeTab,
  setActiveTab,
  creatorsCount,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const tabs: { key: CampaignDetailTabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: isEn ? 'Overview' : 'Tổng quan', icon: <LayoutGrid size={14} aria-hidden="true" /> },
    { key: 'creators', label: isEn ? `Creators · ${creatorsCount}` : `Nhà sáng tạo · ${creatorsCount}`, icon: <Users size={14} aria-hidden="true" /> },
    { key: 'budget', label: isEn ? 'Budget & Deals' : 'Ngân sách & thỏa thuận', icon: <Wallet size={14} aria-hidden="true" /> },
    { key: 'timeline', label: isEn ? 'Timeline' : 'Lộ trình', icon: <Calendar size={14} aria-hidden="true" /> },
    { key: 'guidelines', label: isEn ? 'Content Brief' : 'Yêu cầu nội dung', icon: <FileText size={14} aria-hidden="true" /> },
  ];

  return (
    <div className="cdetail-nav-tabs-wrap">
      <LayoutGroup id="cdetail-tabs">
        <div className="cdetail-segmented-tabs" role="tablist" aria-label={isEn ? 'Campaign details' : 'Chi tiết chiến dịch'}>
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`cdetail-seg-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {isActive && (
                  <motion.span
                    layoutId="cdetail-tab-indicator"
                    className="cdetail-seg-tab-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="cdetail-seg-tab-inner">
                  {tab.icon}
                  <span>{tab.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </div>
  );
};
