import { useCollectionState } from '../../../hooks/useCollectionState';
import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Card, Button, Space, Tabs, message } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import AutoHunterTab from './components/discovery/AutoHunterTab';
import JobsMonitorTab from './components/jobs/JobsMonitorTab';
import './CollectionJobsPage.css';
import { crawlerService } from '../../../services/api/crawlerService';
import { useLanguage } from '../../../contexts/languageHooks';

export default function CollectionJobsPage() {
  const { language } = useLanguage();
  const en = language === 'en';
  const [activeTab, setActiveTab] = useCollectionState<'hunter' | 'live' | 'jobs'>('activeTab', 'hunter');
  const [triggerLoading, setTriggerLoading] = useState(false);
  const location = useLocation();
  useEffect(() => {
    if (new URLSearchParams(location.search).get('username')) setActiveTab('live');
  }, [location.search]);
  const handleTriggerDbRefresh = async () => {
    setTriggerLoading(true);
    message.loading({ content: en ? 'Queueing creator data refresh…' : 'Đang gửi lệnh làm mới dữ liệu nhà sáng tạo...', key: 'db_refresh' });
    try {
      const res = await crawlerService.triggerDbRefresh(25);
      message.success({ content: res.message || (en ? 'Queued 25 creators for a data refresh.' : 'Đã đưa 25 nhà sáng tạo vào hàng đợi làm mới!'), key: 'db_refresh' });
      setActiveTab('jobs');
    } catch (err: any) {
      message.error({ content: err.message || (en ? 'Could not request a data refresh.' : 'Lỗi khi gửi yêu cầu làm mới dữ liệu'), key: 'db_refresh' });
    } finally {
      setTriggerLoading(false);
    }
  };

  return (
    <div className="collection-jobs-page">
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ color: '#0F172A', fontWeight: 800, fontSize: 22, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span>{en ? 'Data Collection Center' : 'Trung tâm thu thập dữ liệu'}</span>

          </div>
          <div style={{ color: '#64748B', fontSize: 13, marginTop: 4 }}>
            {en
              ? 'Discover creators by topic or hashtag, collect channel data, and track background jobs.'
              : 'Tự động tìm nhà sáng tạo mới theo chủ đề hoặc hashtag, thu thập dữ liệu trực tiếp và theo dõi các tác vụ nền.'}
          </div>
        </div>

        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            onClick={handleTriggerDbRefresh}
            loading={triggerLoading}
            style={{ borderRadius: 8, fontWeight: 600 }}
          >
            {en ? 'Refresh creator data' : 'Làm mới dữ liệu nhà sáng tạo'}
          </Button>

        </Space>
      </div>

      {/* Tabs */}
      <Card
        bordered={false}
        bodyStyle={{ padding: 0 }}
        style={{ borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.04)', overflow: 'hidden' }}
      >
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k as any)}
          size="middle"
          tabBarStyle={{
            padding: '0 20px',
            marginBottom: 0,
            borderBottom: '1px solid #EEF0F6',
            background: '#FAFAFD',
          }}
          items={[
            {
              key: 'hunter',
              label: <span style={{ fontWeight: 700, fontSize: 14 }}>{en ? 'Collect by niche' : 'Thu thập theo lĩnh vực'}</span>,
              children: (
                <div style={{ padding: '24px 24px 32px' }}>
                  <AutoHunterTab mode="category" />
                </div>
              ),
            },
            {
              key: 'live',
              label: <span style={{ fontWeight: 700, fontSize: 14 }}>{en ? 'Collect by account' : 'Thu thập theo tài khoản'}</span>,
              children: (
                <div style={{ padding: '24px 24px 32px' }}>
                  <AutoHunterTab mode="custom" />
                </div>
              ),
            },
            {
              key: 'jobs',
              label: <span style={{ fontWeight: 700, fontSize: 14 }}>{en ? 'Collection activity' : 'Nhật ký thu thập'}</span>,
              children: (
                <div style={{ padding: '20px 20px 24px' }}>
                  <JobsMonitorTab />
                </div>
              ),
            },
          ]}
        />
      </Card>

    </div>
  );
}
