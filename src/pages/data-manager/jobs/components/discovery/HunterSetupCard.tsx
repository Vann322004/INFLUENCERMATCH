import React from 'react';
import { Link } from 'react-router-dom';
import { Alert, Select, Tag, Input, Slider, Button } from 'antd';
import type { Niche } from '../../../../../services/api/nicheService';
import { useLanguage } from '../../../../../contexts/languageHooks';

const { Option } = Select;
const { TextArea } = Input;

const PLATFORM_LABELS: Record<string, string> = {
  ALL: 'TikTok, Facebook & Instagram',
  TIKTOK: 'TikTok',
  FACEBOOK: 'Facebook',
  INSTAGRAM: 'Instagram',
};

export interface HunterSetupCardProps {
  topics: Niche[];
  topicsLoading: boolean;
  topicsError: string;
  topicsManagementPath: string;
  onReloadTopics: () => void;
  mode: 'category' | 'custom';
  platform: string;
  selectedTopic: string;
  activeKeywords: string[];
  customUsernames: string;
  onCustomUsernamesChange: (val: string) => void;
  maxKocs: number;
  loading: boolean;
  onPlatformChange: (p: string) => void;
  onSelectTopic: (topicId: string) => void;
  onKeywordsChange: (keywords: string[]) => void;
  onMaxKocsChange: (val: number) => void;
  onStartHunting: () => void;
}

export default function HunterSetupCard({
  topics,
  topicsLoading,
  topicsError,
  topicsManagementPath,
  onReloadTopics,
  mode,
  platform,
  selectedTopic,
  activeKeywords,
  customUsernames,
  onCustomUsernamesChange,
  maxKocs,
  loading,
  onPlatformChange,
  onSelectTopic,
  onKeywordsChange,
  onMaxKocsChange,
  onStartHunting,
}: HunterSetupCardProps) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [customInput, setCustomInput] = React.useState('');
  const platforms = mode === 'category' ? ['ALL', 'TIKTOK', 'FACEBOOK', 'INSTAGRAM'] : ['TIKTOK', 'FACEBOOK', 'INSTAGRAM'];
  const effectivePlatform = platforms.includes(platform) ? platform : mode === 'category' ? 'ALL' : 'TIKTOK';
  React.useEffect(() => {
    if (effectivePlatform !== platform) onPlatformChange(effectivePlatform);
  }, [effectivePlatform, platform, onPlatformChange]);

  const handleAddKeyword = () => {
    const kw = customInput.trim().replace(/^#/, '');
    if (!loading && kw && activeKeywords.length < 30 && !activeKeywords.includes(kw)) {
      onKeywordsChange([...activeKeywords, kw]);
      setCustomInput('');
    }
  };

  const handleRemoveKeyword = (kw: string) => {
    onKeywordsChange(activeKeywords.filter((k) => k !== kw));
  };

  const accounts = customUsernames.split(/[\n,]+/).map(value => value.trim()).filter(Boolean);
  const selected = topics.find(topic => topic.id === selectedTopic);
  const platformLabel = PLATFORM_LABELS[effectivePlatform] || effectivePlatform;
  const blockedReason = loading ? '' : mode === 'category'
    ? topicsLoading ? (en ? 'Loading niches…' : 'Đang tải danh sách lĩnh vực…')
      : topicsError ? (en ? 'Reload the niches to continue.' : 'Tải lại lĩnh vực để tiếp tục.')
      : !selected ? (en ? 'Choose a niche to get started.' : 'Chọn một lĩnh vực để bắt đầu.')
      : !activeKeywords.length ? (en ? 'Add at least one keyword to get started.' : 'Thêm ít nhất một từ khóa để bắt đầu.') : ''
    : !accounts.length ? (en ? 'Enter at least one account to get started.' : 'Nhập ít nhất một tài khoản để bắt đầu.') : '';

  return <section className="collection-hunter-setup">
    <div className="collection-config-main">
      <header className="collection-config-title">
        <h2>{mode === 'category' ? (en ? 'Set up creator discovery' : 'Thiết lập tìm kiếm') : (en ? 'Add accounts to collect' : 'Thêm tài khoản cần thu thập')}</h2>
        <p>{mode === 'category' ? (en ? 'Find new channels by niche and keywords.' : 'Tìm kênh mới theo lĩnh vực và từ khóa bạn chọn.') : (en ? 'Enter one or more channels on the same platform.' : 'Nhập một hoặc nhiều kênh trên cùng nền tảng.')}</p>
      </header>

      <div className="collection-platform-field">
        <label htmlFor={`platform-${mode}`}>{en ? 'Platform' : 'Nền tảng'}</label>
        <Select id={`platform-${mode}`} aria-label={en ? 'Platform' : 'Nền tảng'} disabled={loading} value={effectivePlatform}
          onChange={onPlatformChange} size="large">
          {mode === 'category' && <Option value="ALL">{en ? 'All platforms (TikTok, Facebook, Instagram)' : 'Tất cả nền tảng (TikTok, Facebook, Instagram)'}</Option>}
          <Option value="TIKTOK">TikTok</Option>
          <Option value="FACEBOOK">Facebook</Option>
          <Option value="INSTAGRAM">Instagram</Option>
        </Select>
      </div>

      {mode === 'category' ? <>
        <section className="collection-field-section">
          <div className="collection-field-heading"><h3>{en ? 'Niche' : 'Lĩnh vực'}</h3><Link to={topicsManagementPath}>{en ? 'Manage niches ↗' : 'Quản lý lĩnh vực ↗'}</Link></div>
          {topicsLoading ? <p className="collection-field-help">{en ? 'Loading niches…' : 'Đang tải lĩnh vực…'}</p>
            : topicsError ? <Alert type="error" showIcon title={en ? 'Could not load niches' : 'Không tải được lĩnh vực'} description={topicsError}
              action={<Button disabled={loading} onClick={onReloadTopics}>{en ? 'Retry' : 'Thử lại'}</Button>} />
            : !topics.length ? <Alert type="info" showIcon title={en ? 'No active niches' : 'Chưa có lĩnh vực đang bật'}
              description={<Link to={topicsManagementPath}>{en ? 'Add or activate a niche to search' : 'Thêm hoặc bật lĩnh vực để tìm kiếm'}</Link>} />
            : <div className="collection-topic-grid">{topics.map(topic =>
              <Button key={topic.id} className={topic.id === selectedTopic ? 'is-selected' : ''}
                aria-pressed={topic.id === selectedTopic} disabled={loading} onClick={() => onSelectTopic(topic.id)}>
                <span className="collection-topic-indicator" aria-hidden="true">{topic.id === selectedTopic ? '✓' : ''}</span>
                <span>{topic.name}</span>
              </Button>)}</div>}
        </section>

        <section className="collection-field-section collection-keywords">
          <div className="collection-field-heading"><h3>{en ? 'Search keywords' : 'Từ khóa tìm kiếm'}</h3><span>{activeKeywords.length}/30</span></div>
          <p className="collection-field-help">{en ? 'Keywords are suggested for the selected niche. You can adjust them for this run.' : 'Từ khóa được gợi ý theo lĩnh vực. Có thể chỉnh cho lượt này.'}</p>
          <div className="collection-keyword-editor">
            <div className="collection-keyword-tags">
              {activeKeywords.map(kw => <Tag key={kw} closable={!loading} onClose={() => handleRemoveKeyword(kw)}>#{kw}</Tag>)}
              {!activeKeywords.length && <span className="collection-keyword-empty">{en ? 'No keywords yet. Add one below.' : 'Chưa có từ khóa. Thêm từ khóa bên dưới.'}</span>}
            </div>
            <div className="collection-keyword-entry">
              <Input aria-label={en ? 'Add keyword' : 'Thêm từ khóa'} variant="borderless" placeholder={en ? 'Enter a keyword or hashtag…' : 'Nhập từ khóa hoặc hashtag…'}
                value={customInput} disabled={loading || activeKeywords.length >= 30}
                onChange={event => setCustomInput(event.target.value)} onPressEnter={handleAddKeyword} />
              <Button type="text" onClick={handleAddKeyword}
                disabled={loading || !customInput.trim().replace(/^#/, '') || activeKeywords.length >= 30}>{en ? '+ Add' : '+ Thêm'}</Button>
            </div>
          </div>
        </section>
      </> : <section className="collection-field-section">
        <div className="collection-field-heading"><h3>{en ? 'Account names or channel links' : 'Tài khoản hoặc đường dẫn kênh'}</h3><span>{en ? `${accounts.length} accounts` : `${accounts.length} kênh`}</span></div>
        <p className="collection-field-help">{en ? 'Enter one account per line or separate accounts with commas.' : 'Mỗi dòng một tài khoản, hoặc ngăn cách bằng dấu phẩy.'}</p>
        <TextArea aria-label={en ? 'Account list' : 'Danh sách tài khoản'} rows={7} disabled={loading} value={customUsernames}
          placeholder={'@schannelvn\n@duytham\nhttps://www.tiktok.com/@linh.beauty'}
          onChange={event => onCustomUsernamesChange(event.target.value)} />
      </section>}
    </div>

    <aside className="collection-config-sidebar">
      <div className="collection-sidebar-body">
        <div className="collection-sidebar-heading">
          <h3>{en ? 'Collection scope' : 'Phạm vi thu thập'}</h3>
          <p className="collection-sidebar-copy">
            {mode === 'category' ? (en ? 'Choose the maximum number of channels for this run.' : 'Chọn số kênh tối đa cho lượt này.') : (en ? 'Process all accounts you entered.' : 'Xử lý toàn bộ các tài khoản đã nhập.')}
          </p>
        </div>

        {mode === 'category' && (
          <div className="collection-scope-card">
            <div className="collection-channel-row">
              <span className="collection-channel-label">{en ? 'Maximum channels' : 'Số kênh tối đa'}</span>
              <div className="collection-channel-count"><strong>{maxKocs}</strong><span>{en ? 'channels / run' : 'kênh / lượt'}</span></div>
            </div>
            <Slider
              aria-label={en ? 'Maximum channels to collect' : 'Số kênh thu thập tối đa'}
              min={1}
              max={20}
              step={1}
              marks={{ 1: '1', 5: '5', 10: '10', 15: '15', 20: '20' }}
              value={maxKocs}
              disabled={loading}
              onChange={onMaxKocsChange}
            />
          </div>
        )}

        <div className="collection-summary-list">
          <div className="collection-summary-row">
            <span>{en ? 'Platform' : 'Nền tảng'}</span>
            <strong>{platformLabel}</strong>
          </div>
          {mode === 'category' ? <>
            <div className="collection-summary-row">
              <span>{en ? 'Niche' : 'Lĩnh vực'}</span>
              <strong>{selected?.name || (en ? 'Not selected' : 'Chưa chọn')}</strong>
            </div>
            <div className="collection-summary-row">
              <span>{en ? 'Keywords' : 'Từ khóa'}</span>
              <strong>{en ? `${activeKeywords.length} keywords` : `${activeKeywords.length} từ khóa`}</strong>
            </div>
          </> : <>
            <div className="collection-summary-row">
              <span>{en ? 'Entered' : 'Đã nhập'}</span>
              <strong>{en ? `${accounts.length} accounts` : `${accounts.length} tài khoản`}</strong>
            </div>
            <div className="collection-summary-row">
              <span>{en ? 'To process' : 'Sẽ xử lý'}</span>
              <strong>{en ? `${accounts.length} channels` : `${accounts.length} kênh`}</strong>
            </div>
          </>}
        </div>

        <p className="collection-limit-note">{mode === 'category'
          ? (en ? 'The number found depends on matching search results.' : 'Số kênh thực tế phụ thuộc vào kết quả tìm kiếm phù hợp.')
          : (en ? 'All entered accounts will be collected.' : 'Sẽ thu thập toàn bộ các tài khoản đã nhập.')}</p>
      </div>

      <div className="collection-start-section">
        <Button type="primary" size="large" block loading={loading} disabled={!!blockedReason} onClick={onStartHunting}>
          {loading ? (en ? 'Collecting…' : 'Đang thu thập…') : (en ? 'Start collection' : 'Bắt đầu thu thập')}
        </Button>
        <p className={blockedReason ? 'collection-start-hint' : 'collection-ready-hint'} aria-live="polite">
          {blockedReason || (loading ? (en ? 'Results will appear below when complete.' : 'Kết quả sẽ hiển thị bên dưới khi hoàn tất.') : (en ? 'Ready to start.' : 'Đã đủ thông tin để bắt đầu.'))}
        </p>
      </div>
    </aside>
  </section>;
}

