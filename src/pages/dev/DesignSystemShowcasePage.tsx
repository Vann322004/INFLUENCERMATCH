import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Skeleton,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import { motion, MotionConfig } from 'motion/react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../contexts/languageHooks';
import { useRechartsTheme, useThemePreference } from '../../contexts/themeHooks';
import { LanguageSwitcher, ThemeSwitcher } from '../../components/common/PreferenceControls';
import { formatCurrency, formatViNumber } from '../../utils/formatters';
import MatchScorePlate from '../../components/common/MatchScorePlate';
import './DesignSystemShowcasePage.css';

const { Title, Text, Paragraph } = Typography;

const SAMPLE_CREATORS = [
  {
    key: '1',
    name: 'Minh Anh (Sample Fixture)',
    platform: 'TikTok',
    followers: 285000,
    rateCardVnd: 12000000,
    score: 91,
    verified: true,
  },
  {
    key: '2',
    name: 'Linh Chi Studio (Sample Fixture)',
    platform: 'Instagram',
    followers: 192000,
    rateCardVnd: 10500000,
    score: 88,
    verified: true,
  },
  {
    key: '3',
    name: 'Tuấn Kiệt Daily (Sample Fixture)',
    platform: 'TikTok',
    followers: 140000,
    rateCardVnd: null,
    score: 76,
    verified: false,
  },
];

const SAMPLE_CHART = [
  { label: 'TikTok', value: 62 },
  { label: 'Instagram', value: 26 },
  { label: 'Facebook', value: 12 },
];

const SWATCH_TOKENS = [
  { name: 'Canvas', cssVar: '--im-canvas' },
  { name: 'Surface', cssVar: '--im-surface' },
  { name: 'Primary Text', cssVar: '--im-text' },
  { name: 'Secondary Text', cssVar: '--im-text-2' },
  { name: 'Accent Action', cssVar: '--im-accent-action' },
  { name: 'Accent Text', cssVar: '--im-accent-text' },
  { name: 'Soft Accent', cssVar: '--im-accent-soft' },
  { name: 'Success', cssVar: '--im-success' },
];

export default function DesignSystemShowcasePage() {
  const { t } = useTranslation(['common', 'discovery', 'ai', 'billing']);
  const { language } = useLanguage();
  const { preference, resolvedMode } = useThemePreference();
  const chartTheme = useRechartsTheme();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [motionPulse, setMotionPulse] = useState(false);

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <div className="im-showcase-shell">
        <div className="im-showcase-inner">
          {/* Header Bar with Real Global Controls */}
          <header className="im-showcase-bar">
            <div>
              <Tag color="purple">DEV ONLY · /__dev/design-system</Tag>
              <Title level={3} style={{ margin: '6px 0 2px' }}>
                InfluencerMatch 2.0 — Design System, i18n &amp; Theme Showcase
              </Title>
              <Text type="secondary">
                Active Language: <strong>{language.toUpperCase()}</strong> · Appearance: <strong>{preference}</strong> (resolved: {resolvedMode})
              </Text>
            </div>
            <Space wrap size="middle">
              <LanguageSwitcher />
              <ThemeSwitcher />
              <Space>
                <Text>Reduced Motion</Text>
                <Switch checked={reducedMotion} onChange={setReducedMotion} aria-label="Toggle reduced motion" />
              </Space>
            </Space>
          </header>

          {/* 1. Semantic Tokens */}
          <Card title="1. Semantic Color Tokens (Light / Dark / System)">
            <div className="im-showcase-swatches">
              {SWATCH_TOKENS.map((token) => (
                <div key={token.cssVar} className="im-showcase-swatch">
                  <div className="im-showcase-swatch-color" style={{ background: `var(${token.cssVar})` }} />
                  <div className="im-showcase-swatch-meta">
                    <div style={{ fontWeight: 700 }}>{token.name}</div>
                    <code style={{ color: 'var(--im-text-2)' }}>{token.cssVar}</code>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* 2. Typography, Locale Formatting & Long-Text Stress Case */}
          <div className="im-showcase-grid-2">
            <Card title="2. Typography, Locale Formatting & Translation Expansion">
              <Title level={2}>{t('discovery:title')}</Title>
              <Paragraph>{t('ai:evidenceDisclaimer')}</Paragraph>
              <Paragraph type="secondary">{t('billing:currencyNote')}</Paragraph>
              <div
                className="im-tabular"
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--im-radius-sm)',
                  background: 'var(--im-surface-2)',
                  fontWeight: 600,
                }}
              >
                {formatViNumber(285000, language)} followers · {formatCurrency(12000000, 'VND', language)} · {formatCurrency(480, 'USD', language)}
              </div>
              <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Button type="primary">{t('ai:runRecommendation')}</Button>
                <Button>{t('common:actions.viewDetail')}</Button>
                <Button onClick={() => setModalOpen(true)}>Modal</Button>
                <Button onClick={() => setDrawerOpen(true)}>Drawer</Button>
              </div>
            </Card>

            {/* 3. Theme-Aware Recharts */}
            <Card title="3. Theme-Aware Recharts & Form Controls">
              <div style={{ width: '100%', height: 180 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={SAMPLE_CHART} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: chartTheme.axisTick }} axisLine={{ stroke: chartTheme.axisStroke }} tickLine={false} />
                    <YAxis unit="%" tick={{ fontSize: 12, fill: chartTheme.axisTick }} axisLine={false} tickLine={false} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: chartTheme.tooltipBg,
                        borderColor: chartTheme.tooltipBorder,
                        color: chartTheme.tooltipText,
                      }}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={44}>
                      <Cell fill={chartTheme.primarySeries} />
                      <Cell fill={chartTheme.secondarySeries} />
                      <Cell fill={chartTheme.tertiarySeries} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <Form layout="inline" style={{ marginTop: 12, rowGap: 8 }}>
                <Form.Item>
                  <Input placeholder={t('common:actions.search')} />
                </Form.Item>
                <Form.Item>
                  <Select defaultValue="TIKTOK" style={{ width: 130 }} options={[{ value: 'TIKTOK', label: 'TikTok' }, { value: 'INSTAGRAM', label: 'Instagram' }]} />
                </Form.Item>
                <Form.Item>
                  <DatePicker />
                </Form.Item>
              </Form>
            </Card>
          </div>

          {/* 4. Data Table & Status Indicators */}
          <Card
            title={`4. ${t('discovery:listView')} (Sample Fixture Data)`}
            extra={
              <Space>
                <Tag color="success">{t('discovery:oauthVerified')}</Tag>
                <Tag color="default">{t('discovery:publicData')}</Tag>
                <Badge count={3} />
              </Space>
            }
          >
            <Table
              pagination={false}
              dataSource={SAMPLE_CREATORS}
              columns={[
                { title: 'Creator (Fixture)', dataIndex: 'name', key: 'name' },
                { title: 'Platform', dataIndex: 'platform', key: 'platform' },
                {
                  title: 'Followers',
                  dataIndex: 'followers',
                  key: 'followers',
                  align: 'right',
                  render: (v: number) => <span className="im-tabular">{formatViNumber(v, language)}</span>,
                },
                {
                  title: 'Rate Card',
                  dataIndex: 'rateCardVnd',
                  key: 'rateCardVnd',
                  align: 'right',
                  render: (v: number | null) =>
                    v ? <span className="im-tabular">{formatCurrency(v, 'VND', language)}</span> : <Text type="secondary">—</Text>,
                },
                {
                  title: t('common:scorePlate.matchScore'),
                  dataIndex: 'score',
                  key: 'score',
                  align: 'right',
                  render: (v: number) => <strong className="im-tabular" style={{ color: 'var(--im-accent-text)' }}>{v}/100</strong>,
                },
              ]}
            />
          </Card>

          {/* 5. Signature Match-Score Plate Variants */}
          <Card title="5. Localized Signature Match-Score Plate (Sample Fixture)">
            <div className="im-showcase-plates">
              <MatchScorePlate variant="compact" score={91} confidenceLabel={t('discovery:oauthVerified')} />
              <MatchScorePlate variant="margin" score={94} confidenceLabel={t('discovery:oauthVerified')} rankLabel="#1 TOPSIS" />
              <MatchScorePlate variant="fallback" score={76} confidenceLabel={t('discovery:publicData')} />
              <MatchScorePlate
                variant="expanded"
                score={91}
                confidenceLabel={t('discovery:oauthVerified')}
                rankLabel="#1"
                rationale={t('ai:evidenceDisclaimer')}
                signals={{ m1: 88, m2: 93, m3: 90, m4: 92 }}
              />
            </div>
          </Card>

          {/* 6. Loading, Empty, Error & Motion */}
          <div className="im-showcase-grid-2">
            <Card title="6. Shared Loading, Empty & Error States">
              <Space orientation="vertical" style={{ width: '100%' }} size="middle">
                <Space>
                  <Spin />
                  <Text type="secondary">{t('common:states.loading')}</Text>
                </Space>
                <Skeleton active paragraph={{ rows: 2 }} />
                <Empty description={t('common:states.empty')} />
                <Alert type="error" showIcon title={t('common:states.errorTitle')} description={t('common:states.errorDesc')} />
              </Space>
            </Card>

            <Card
              title="7. Motion Principles"
              extra={<Button size="small" onClick={() => setMotionPulse((p) => !p)}>Toggle</Button>}
            >
              <motion.div
                animate={{ x: motionPulse ? 24 : 0, scale: motionPulse ? 1.02 : 1 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  padding: 16,
                  borderRadius: 'var(--im-radius-md)',
                  background: 'var(--im-accent-soft)',
                  border: '1px solid var(--im-accent-soft-border)',
                  fontWeight: 600,
                }}
              >
                Motion Card ({reducedMotion ? 'Reduced Motion ON' : 'Normal Motion'})
              </motion.div>
            </Card>
          </div>
        </div>

        <Modal title="Modal Token Preview" open={modalOpen} onOk={() => setModalOpen(false)} onCancel={() => setModalOpen(false)}>
          <Paragraph>{t('ai:evidenceDisclaimer')}</Paragraph>
        </Modal>

        <Drawer title="Drawer Token Preview" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
          <Paragraph>{t('billing:currencyNote')}</Paragraph>
        </Drawer>
      </div>
    </MotionConfig>
  );
}
