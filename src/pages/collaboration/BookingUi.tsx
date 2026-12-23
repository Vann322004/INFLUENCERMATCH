import type { ReactNode } from 'react';
import { Button, Dropdown, Tooltip } from 'antd';
import { FacebookFilled, InstagramOutlined, MoreOutlined, TikTokOutlined, YoutubeFilled } from '@ant-design/icons';
import { wf } from '../../i18n/workflow';
import './BookingUi.css';

type Tone = 'purple' | 'orange' | 'blue' | 'gray' | 'green' | 'red';
export function BookingMetric({ label, value, caption, icon, tone, active, onClick }: {
  label: string; value: ReactNode; caption: string; icon: ReactNode; tone: Tone;
  active?: boolean; onClick?: () => void;
}) {
  return <button type="button" className="bk-metric" data-tone={tone} aria-pressed={active}
    disabled={!onClick} onClick={onClick}>
    <span><i>{icon}</i>{label}</span><strong>{value}</strong><small>{caption}</small>
  </button>;
}

export function BookingIdentity({ title, brand, image, platform, meta }: {
  title: string; brand: string; image?: string | null; platform?: string; meta?: ReactNode;
}) {
  const logo = { TIKTOK: <TikTokOutlined />, INSTAGRAM: <InstagramOutlined />,
    FACEBOOK: <FacebookFilled />, YOUTUBE: <YoutubeFilled /> }[platform?.toUpperCase() ?? ''];
  return <div className="bk-identity">
    <div className="bk-avatar" aria-hidden="true">
      {brand.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}
      {image && <img key={image} alt="" src={image} onError={event => { event.currentTarget.hidden = true; }} />}
      {logo && <span title={platform}>{logo}</span>}
    </div>
    <div><Tooltip title={title}><strong>{title}</strong></Tooltip><small>{brand}{meta}</small></div>
  </div>;
}

export function BookingStatus({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className="bk-status" data-tone={tone}>{children}</span>;
}

export function BookingActions({ label, onClick, primary, onViewContract, more = [] }: {
  label: string; onClick: () => void; primary?: boolean;
  onViewContract?: () => void;
  more?: { label: string; onClick: () => void }[];
}) {
  return <div className="bk-actions">
    <Button type={primary ? 'primary' : 'default'} onClick={onClick}>{label}</Button>
    {onViewContract && <Button className="bk-contract" onClick={onViewContract}>{wf('viewContract')}</Button>}
    {more.length > 0 && <Dropdown trigger={['click']} menu={{
      items: more.map(item => ({ ...item, key: item.label })),
    }}>
      <Button type="text" icon={<MoreOutlined />} aria-label={wf('bkMore')} />
    </Dropdown>}
  </div>;
}

export function BookingTable({ work, children }: { work?: boolean; children: ReactNode }) {
  return <div className={work ? "bk-table bk-work" : "bk-table"} role="table" aria-label={work ? wf('brandCollaborations') : wf('bkList')}>
    <div className="bk-row bk-columns" role="row">
      {[wf('campaign'), work ? wf('channel') : wf('status'), work ? wf('status') : wf('bkDelivery'),
        wf('bkFee'), wf('actions')].map(label => <div role="columnheader" key={label}>{label}</div>)}
    </div>
    {children}
  </div>;
}

export function BookingRow({ identity, second, third, fee, actions }: {
  identity: ReactNode; second: ReactNode; third: ReactNode; fee: ReactNode; actions: ReactNode;
}) {
  return <div className="bk-row" role="row">
    <div role="cell">{identity}</div>
    <div role="cell">{second}</div>
    <div role="cell">{third}</div>
    <div role="cell" className="bk-fee">{fee}</div>
    <div role="cell">{actions}</div>
  </div>;
}
