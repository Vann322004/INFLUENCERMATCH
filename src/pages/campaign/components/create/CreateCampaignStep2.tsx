import React from 'react';
import { Row, Col, Select, InputNumber, Input, Segmented } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  TikTokBrandIcon,
  InstagramBrandIcon,
  FacebookBrandIcon,
  AGE_GROUPS,
  GENDERS,
} from './createCampaignConstants';

const { TextArea } = Input;

interface CreateCampaignStep2Props {
  creatorMode?: 'SINGLE' | 'MULTI';
  setCreatorMode?: (val: 'SINGLE' | 'MULTI') => void;
  selectedPlatforms: string[];
  togglePlatform: (p: string) => void;
  creatorQuantity: number;
  setCreatorQuantity: (val: number) => void;
  minFollowers: string;
  handleMinFollowersChange: (val?: string | string[]) => void;
  locationState: string;
  setLocationState: (val: string) => void;
  provinceOptions: { value: string; label: string }[];
  loadingProvinces: boolean;
  selectedAges: string[];
  toggleAge: (age: string) => void;
  selectedGender: string;
  setSelectedGender: (val: string) => void;
  creatorBrief: string;
  setCreatorBrief: (val: string) => void;
  isAiAutofilled: boolean;
}

export const CreateCampaignStep2: React.FC<CreateCampaignStep2Props> = ({
  creatorMode = 'SINGLE',
  setCreatorMode,
  selectedPlatforms,
  togglePlatform,
  creatorQuantity,
  setCreatorQuantity,
  minFollowers,
  handleMinFollowersChange,
  locationState,
  setLocationState,
  provinceOptions,
  loadingProvinces,
  selectedAges,
  toggleAge,
  selectedGender,
  setSelectedGender,
  creatorBrief,
  setCreatorBrief,
  isAiAutofilled,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');

  return (
    <div className={`ccreate-card ${isAiAutofilled ? 'ai-highlight-card' : ''}`}>
      <div className="ccreate-card-header">
        <div className="ccreate-card-badge">2</div>
        <div>
          <div className="ccreate-card-title">{isEn ? 'Creator Requirements & Audience Profile' : 'Yêu cầu Nhà sáng tạo & Chân dung khán giả'}</div>
          <div className="ccreate-card-subtitle">
            {isEn
              ? 'Define creator selection criteria and target audience demographics.'
              : 'Thiết lập các tiêu chí tuyển chọn Nhà sáng tạo và đặc điểm nhân khẩu học tệp người theo dõi.'}
          </div>
        </div>
      </div>

      {/* Phần 1: Nền tảng hoạt động */}
      <div className="ccreate-sub-section">
        <div className="ccreate-field-label">
          <span>{isEn ? 'Preferred Platforms' : 'Nền tảng ưu tiên quảng bá'} <span className="req">*</span></span>
        </div>
        <div className="ccreate-platform-strip">
          {[
            {
              key: 'tiktok',
              name: 'TikTok',
              icon: <TikTokBrandIcon size={16} color={selectedPlatforms.includes('tiktok') ? '#0F172A' : '#475569'} />,
            },
            {
              key: 'instagram',
              name: 'Instagram',
              icon: <InstagramBrandIcon size={16} color={selectedPlatforms.includes('instagram') ? '#E1306C' : '#64748B'} />,
            },
            {
              key: 'facebook',
              name: 'Facebook',
              icon: <FacebookBrandIcon size={16} color={selectedPlatforms.includes('facebook') ? '#1877F2' : '#64748B'} />,
            },
          ].map((p) => {
            const isSelected = selectedPlatforms.includes(p.key);
            return (
              <button
                key={p.key}
                type="button"
                className={`ccreate-platform-card ${isSelected ? 'selected' : ''}`}
                onClick={() => togglePlatform(p.key)}
              >
                {p.icon}
                <span>{p.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Phần 2: Tiêu chí Creator */}
      <div className="ccreate-sub-section" style={{ marginBottom: 16 }}>
        <div className="ccreate-field-label">
          <span>{isEn ? 'Creator Collaboration Model' : 'Mô hình tuyển Creator'} <span className="req">*</span></span>
        </div>
        <Segmented
          value={creatorMode}
          onChange={(val) => {
            const nextMode = val as 'SINGLE' | 'MULTI';
            if (setCreatorMode) setCreatorMode(nextMode);
            if (nextMode === 'SINGLE') {
              setCreatorQuantity(1);
            } else if (creatorQuantity < 2) {
              setCreatorQuantity(2);
            }
          }}
          options={[
            { label: isEn ? 'Single creator (1 ambassador)' : 'Một nhà sáng tạo (1 đại sứ)', value: 'SINGLE' },
            { label: isEn ? 'Multiple creators (2 or more)' : 'Nhiều nhà sáng tạo (từ 2 người trở lên)', value: 'MULTI' },
          ]}
          block
          style={{ borderRadius: 10, padding: 4 }}
        />
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12}>
          <div className="ccreate-field-label">
            <span>{isEn ? 'Target Creator Count' : 'Số lượng Creator cần tuyển'} <span className="req">*</span></span>
          </div>
          <InputNumber
            min={creatorMode === 'SINGLE' ? 1 : 2}
            max={creatorMode === 'SINGLE' ? 1 : 500}
            disabled={creatorMode === 'SINGLE'}
            value={creatorMode === 'SINGLE' ? 1 : Math.max(2, creatorQuantity)}
            onChange={(val) => setCreatorQuantity(val || (creatorMode === 'SINGLE' ? 1 : 2))}
            style={{ width: '100%', borderRadius: 10, height: 40, lineHeight: '38px' }}
          suffix={<span style={{ color: '#94A3B8', fontSize: 12 }}>{isEn ? 'creators' : 'nhà sáng tạo'}</span>}
          />
          {creatorMode === 'SINGLE' && (
            <div style={{ fontSize: 11, color: '#64748B', marginTop: 4 }}>
              {isEn ? 'Fixed at 1 creator for SINGLE mode.' : 'Cố định 1 Creator theo chuẩn chế độ SINGLE.'}
            </div>
          )}
        </Col>

        <Col xs={24} sm={12}>
          <div className="ccreate-field-label">
          <span>{isEn ? 'Channel Size / Follower Tiers (optional)' : 'Chất lượng nội dung và số người theo dõi (tùy chọn)'}</span>
          </div>
          <Select
            mode="multiple"
            allowClear
            value={minFollowers ? minFollowers.split(',').map((s) => s.trim()).filter(Boolean) : []}
            onChange={handleMinFollowersChange}
            placeholder={isEn ? 'All tiers (Unlimited) — select one or more' : 'Tất cả mức độ (Không giới hạn) — chọn 1 hoặc nhiều mức'}
            style={{ width: '100%', minHeight: 40 }}
            options={[
              { value: '10k', label: isEn ? 'Nano (10,000 – 50,000)' : 'Nano (10.000 – 50.000)' },
              { value: '50k', label: isEn ? 'Micro (50,000 – 200,000)' : 'Micro (50.000 – 200.000)' },
              { value: '100k', label: isEn ? 'Macro (100,000 – 1,000,000)' : 'Macro (100.000 – 1.000.000)' },
              { value: '500k', label: isEn ? 'Mega (500,000+)' : 'Mega (Từ 500.000+)' },
            ]}
          />
        </Col>

        <Col xs={24} sm={12}>
          <div className="ccreate-field-label">
            <span>{isEn ? 'Preferred Region / Province (optional)' : 'Khu vực / Tỉnh thành ưu tiên (tùy chọn)'}</span>
          </div>
          <Select
            showSearch
            loading={loadingProvinces}
            value={locationState}
            onChange={setLocationState}
            style={{ width: '100%', height: 40 }}
            filterOption={(input, option) =>
              (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())
            }
            options={provinceOptions}
          />
        </Col>
      </Row>

      {/* Phần 3: Chân dung tệp khán giả */}
      <Row gutter={[16, 16]}>
        <Col xs={24} md={14}>
          <div className="ccreate-field-label">
            <span>{isEn ? 'Target Audience Age (optional)' : 'Độ tuổi người theo dõi mục tiêu (tùy chọn)'}</span>
            <span style={{ fontSize: 11.5, color: '#6D28D9', fontWeight: 600 }}>
              {selectedAges.length > 0
                ? (isEn ? `${selectedAges.length} selected` : `Đã chọn ${selectedAges.length} nhóm`)
                : (isEn ? '(Optional)' : '(Tùy chọn)')}
            </span>
          </div>
          <div className="ccreate-chips-group">
            {AGE_GROUPS.map((age) => {
              const isSelected = selectedAges.includes(age);
              return (
                <button
                  key={age}
                  type="button"
                  className={`ccreate-chip-btn ${isSelected ? 'selected' : ''}`}
                  onClick={() => toggleAge(age)}
                >
                  {age}
                </button>
              );
            })}
          </div>
        </Col>

        <Col xs={24} md={10}>
          <div className="ccreate-field-label">
            <span>{isEn ? 'Audience Gender (optional)' : 'Giới tính khán giả (tùy chọn)'}</span>
          </div>
          <div className="ccreate-chips-group">
            {GENDERS.map((g) => {
              const isSelected = selectedGender === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  className={`ccreate-chip-btn ${isSelected ? 'selected' : ''}`}
                  onClick={() => setSelectedGender(g.key)}
                >
                  {isEn ? g.labelEn : g.label}
                </button>
              );
            })}
          </div>
        </Col>
      </Row>

      {/* Phần 4: Creator Brief */}
      <div>
        <div className="ccreate-field-label">
          <span>{isEn ? 'Creator Brief' : 'Tóm tắt yêu cầu sáng tạo (Creator Brief)'} <span className="req">*</span></span>
          <span style={{ fontSize: 11.5, color: '#94A3B8', fontWeight: 500 }}>
            {isEn ? 'Script, key message & guidelines (Required)' : 'Kịch bản, thông điệp chính & quy định (Bắt buộc)'}
          </span>
        </div>
        <TextArea
          rows={3}
          value={creatorBrief}
          onChange={(e) => setCreatorBrief(e.target.value)}
          placeholder={isEn
            ? 'Describe product key messages, visual guidelines, required hashtags, video length, and creator perks...'
            : 'Mô tả thông điệp sản phẩm, hình ảnh chủ đạo, hashtag bắt buộc, thời lượng video và quyền lợi dành cho nhà sáng tạo...'}
          style={{ borderRadius: 10, fontSize: 13, lineHeight: 1.5 }}
        />
      </div>
    </div>
  );
};

export default CreateCampaignStep2;

