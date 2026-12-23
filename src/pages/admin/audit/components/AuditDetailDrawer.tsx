import { Drawer } from 'antd';
import type { AuditLogItem } from '../../../../types/api/admin.types';
import { auditActionLabel, auditEntityLabel, auditTimestamp, safeAuditValue } from '../auditDisplay';

export default function AuditDetailDrawer({ log, open, onClose }: { log: AuditLogItem | null; open: boolean; onClose: () => void }) {
  const hasBefore = log?.oldValue != null;
  const hasAfter = log?.newValue != null;
  return <Drawer title="Chi tiết nhật ký kiểm toán" open={open} onClose={onClose} width="min(760px, 100vw)" className="audit-detail-drawer" destroyOnHidden>
    {log && <>
      <dl className="audit-detail-meta">
        {[
          ['Mã bản ghi', log.id], ['Người thực hiện (UUID)', log.actorId], ['Hành động', auditActionLabel(log.action)],
          ['Loại đối tượng', auditEntityLabel(log.entityType)], ['Đối tượng (UUID)', log.entityId], ['Địa chỉ IP', log.ip],
          ['Thời gian ghi nhận', auditTimestamp(log.createdAt)],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
      </dl>
      <p className="ad-note">Mã hành động: {log.action} · Mã loại đối tượng: {log.entityType}. Nhật ký chỉ trả về các trường được phép hiển thị; dữ liệu trống không có nghĩa là thao tác thất bại.</p>
      {hasBefore || hasAfter ? <div className="audit-diff-grid">
        {([['Giá trị trước', log.oldValue], ['Giá trị sau', log.newValue]] as const).map(([label, value]) => <section key={label}>
          <h3>{label}</h3><pre>{value == null ? 'Chưa có dữ liệu' : JSON.stringify(safeAuditValue(value), null, 2)}</pre>
        </section>)}
      </div> : <p className="audit-no-diff">Bản ghi này không có giá trị trước/sau được phép hiển thị.</p>}
    </>}
  </Drawer>;
}
