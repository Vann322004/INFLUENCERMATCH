import { presentFactValue, presentFactLabel } from './copilotPresentation';
import { Alert, Button } from 'antd';
import { CustomerServiceOutlined } from '@ant-design/icons';
import {
  safeActionPath,
  type CopilotFact,
  type CopilotResponse,
  type CopilotSection,
} from '../types/contracts';

interface Props {
  result: CopilotResponse;
  en: boolean;
  onNavigate: (path: string) => void;
  onCopy: () => void;
  onOpenSupport?: () => void;
}

const VI_ENUM_LABELS: Record<string, string> = {
  READY_FOR_DISCOVERY: 'Sẵn sàng tìm Creator',
  DRAFT: 'Bản nháp',
  ACTIVE: 'Đang chạy',
  IN_PROGRESS: 'Đang thực hiện',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  READY: 'Đã sẵn sàng',
  PENDING: 'Đang chờ xử lý',
  PROCESSING: 'Đang xử lý',
  FAILED: 'Thất bại',
  UNAVAILABLE: 'Chưa có dữ liệu',
};

function formatFriendlyValue(value: string | null, en: boolean): string {
  if (value == null) return en ? 'Not available' : 'Chưa có dữ liệu';
  if (!en && value in VI_ENUM_LABELS) return VI_ENUM_LABELS[value];
  return value;
}

export function sanitizeFriendlyText(text: string, en: boolean): string {
  if (en) return text;
  let out = text;
  for (const [code, label] of Object.entries(VI_ENUM_LABELS)) {
    out = out.replace(new RegExp(`\\b${code}\\b`, 'g'), label);
  }
  return out
    .replace(/\bAI Recommendation\b/gi, 'Gợi ý Creator')
    .replace(/\bShortlist\b/gi, 'Danh sách chọn lọc')
    .replace(/\bEmbedding\b/gi, 'Phân tích nội dung');
}

function formatFriendlyActionLabel(label: string, en: boolean): string {
  if (en) return label;
  return label
    .replace(/Mở Shortlist/gi, 'Xem danh sách chọn lọc')
    .replace(/Mở AI Recommendations?/gi, 'Xem gợi ý Creator')
    .replace(/\bAI Recommendations?\b/gi, 'Gợi ý Creator')
    .replace(/\bShortlist\b/gi, 'Danh sách chọn lọc');
}

const HIDDEN_FACT_LABELS = new Set([
  'mô hình embedding',
  'embedding model',
]);

function isVisibleFact(fact: CopilotFact): boolean {
  return !HIDDEN_FACT_LABELS.has(fact.label.trim().toLowerCase());
}

export function displayFact(f: CopilotFact, en: boolean): string {
  if (f.value == null) return en ? 'No data yet' : 'Chưa có dữ liệu';
  const raw = f.value.trim();

  if (f.unit === 'VND' && /^-?\d+$/.test(raw)) {
    const number = BigInt(raw).toLocaleString(en ? 'en-US' : 'vi-VN');
    return en ? '₫' + number : number + ' ₫';
  }
  if (f.unit === 'VND' && /^-?\d+\.\d+$/.test(raw)) {
    const num = Number(raw);
    if (Number.isFinite(num)) {
      const formatted = num.toLocaleString(en ? 'en-US' : 'vi-VN', { maximumFractionDigits: 2 });
      return en ? '₫' + formatted : formatted + ' ₫';
    }
  }
  if (f.unit === 'RATIO' && /^-?\d+(?:\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    if (Number.isFinite(num)) {
      if (f.id.endsWith('_roi')) {
        return `${(num * 100).toLocaleString(en ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 })}%`;
      }
      return `${num.toLocaleString(en ? 'en-US' : 'vi-VN', { maximumFractionDigits: 2 })}×`;
    }
  }
  if ((!f.unit || f.unit === 'COUNT') && /^\d+$/.test(raw)) {
    return BigInt(raw).toLocaleString(en ? 'en-US' : 'vi-VN');
  }

  const presented = presentFactValue(f, en) ?? raw;
  const displayUnit = f.unit && !['COUNT', 'RATIO', 'VND'].includes(f.unit) ? f.unit : undefined;
  return [presented, displayUnit].filter(Boolean).join(' ');
}

function renderFactsList(facts: CopilotFact[], en: boolean, title?: string | null, commercial = false) {
  const visible = facts.filter(isVisibleFact);
  if (!visible.length) return null;
  return (
    <section className="im-copilot-facts-block">
      {title && <strong className="im-copilot-section-title">{title}</strong>}
      <dl>
        {visible.map(f => (
          <div key={f.id}>
            <dt>{commercial ? presentFactLabel(f, en) : en ? f.label : sanitizeFriendlyText(f.label, en)}</dt>
            <dd>
              <span>
                {commercial ? displayFact(f, en) : formatFriendlyValue(f.value, en)}
                {!commercial && f.value != null && f.unit ? ` ${f.unit}` : ''}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function isNoiseLine(line: string): boolean {
  return (
    line.includes('Phạm vi chỉ đọc') ||
    line.toLowerCase().includes('read-only scope') ||
    line.includes('AI diễn giải tạm thời không khả dụng') ||
    line.includes('domain adapter') ||
    line.includes('Lõi Copilot dùng chung') ||
    line.includes('Lõi Trợ lý Match dùng chung')
  );
}

function renderSection(section: CopilotSection, index: number, factsById: Map<string, CopilotFact>, en: boolean, commercial = false) {
  const type = section.type.toUpperCase();

  if (type === 'WARNING') {
    const items = (section.items?.filter(Boolean) ?? []).filter(item => !isNoiseLine(item));
    const rawText = section.text?.trim() ?? '';
    const isGenericReadOnly = rawText ? isNoiseLine(rawText) : false;
    const description = !isGenericReadOnly ? rawText : '';
    if (!description && items.length === 0) return null;
    const noteText = description || items.join(' · ');
    return (
      <p key={index} className="im-copilot-inline-note" style={{ fontSize: 12, color: '#64748b', margin: '6px 0 0' }}>
        {sanitizeFriendlyText(noteText, en)}
      </p>
    );
  }

  if (type === 'FACTS') {
    const ids = section.factIds ?? [];
    const matched = ids.map(id => factsById.get(id)).filter((f): f is CopilotFact => Boolean(f));
    return <div key={index}>{renderFactsList(matched, en, section.title, commercial)}</div>;
  }

  if (type === 'TABLE' && section.columns?.length) {
    return (
      <section key={index} className="im-copilot-section">
        {section.title && <strong className="im-copilot-section-title">{section.title}</strong>}
        <div className="im-copilot-table">
          <table>
            <thead>
              <tr>
                {section.columns.map((col, colIdx) => (
                  <th key={colIdx}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(section.rows ?? []).map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {row.map((cell, cellIdx) => (
                    <td key={cellIdx}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  const cleanText = section.text && !isNoiseLine(section.text) ? section.text : '';
  const cleanItems = (section.items ?? []).filter(item => item && !isNoiseLine(item));
  if (!cleanText && cleanItems.length === 0) return null;

  return (
    <section key={index} className="im-copilot-section">
      {section.title && <strong className="im-copilot-section-title">{sanitizeFriendlyText(section.title, en)}</strong>}
      {cleanText && <p>{sanitizeFriendlyText(cleanText, en)}</p>}
      {cleanItems.length ? (
        <ul>
          {cleanItems.map((item, itemIdx) => (
            <li key={itemIdx}>{sanitizeFriendlyText(item, en)}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function CopilotResponseRenderer({ result, en, onNavigate, onCopy, onOpenSupport }: Props) {
  const factsById = new Map(result.facts.map(f => [f.id, f]));
  const hasFactsSection = result.sections.some(s => s.type.toUpperCase() === 'FACTS');
  const safeActions = result.actions.filter(a => safeActionPath(a.path));

  const display = result.domain === 'COMMERCIAL' ? result.detailDisplay : undefined;
  const visibleSections = result.sections.filter(s => {
    const type = s.type.toUpperCase();
    const rawText = s.text?.trim() ?? '';
    if (type === 'TEXT' && rawText === result.answer.trim()) return false;
    if (!display && type === 'FACTS' && result.answer.trim().length > 0) return false;
    if (rawText.includes('domain adapter') || rawText.includes('Lõi Copilot dùng chung')) return false;
    return true;
  });

  const details = visibleSections.filter(s => s.type.toUpperCase() !== 'WARNING');
  const visibleLimitations = display ? result.limitations : Array.from(
    new Set(
      result.limitations
        .map(l => l.trim())
        .filter(
          l =>
            Boolean(l) &&
            !l.includes('AI diễn giải tạm thời không khả dụng') &&
            !l.includes('Phạm vi chỉ đọc') &&
            !l.includes('domain adapter') &&
            !l.includes('Lõi Copilot dùng chung') &&
            !l.toLowerCase().includes('read-only scope'),
        ),
    ),
  );

  return (
    <div className="im-copilot-structured">
      {display ? (
        <>
          {visibleSections.filter(s => !details.includes(s)).map((s, i) => renderSection(s, i, factsById, en))}
          {display !== 'NONE' && (details.length > 0 || result.facts.length > 0) && (
            <details className="im-crm-details" open={display === 'EXPANDED'}>
              <summary>
                <span>{en ? 'View details' : 'Xem chi tiết'}</span>
                <span>{en ? 'Collapse' : 'Thu gọn'}</span>
              </summary>
              {details.map((s, i) => renderSection(s, i, factsById, en, true))}
              {!hasFactsSection && renderFactsList(result.facts, en, null, true)}
              {result.asOf && <div className="im-copilot-mode-row">
                <small>{en ? 'Updated' : 'Cập nhật'} · {new Date(result.asOf).toLocaleString(en ? 'en-US' : 'vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
                })}</small>
              </div>}
            </details>
          )}
        </>
      ) : (
        <>
          {visibleSections.map((section, idx) => renderSection(section, idx, factsById, en))}

          {visibleSections.length === 0 && !hasFactsSection && result.facts.length > 0 && renderFactsList(result.facts.slice(0, 4), en, en ? 'Key details' : 'Thông tin chính')}
        </>
      )}

      {visibleLimitations.length > 0 && (
        <ul className="im-copilot-limitations">
          {visibleLimitations.map((lim, idx) => (
            <li key={idx}>{sanitizeFriendlyText(lim, en)}</li>
          ))}
        </ul>
      )}

      {(safeActions.length > 0 || ((result.status === 'UNSUPPORTED' || result.status === 'UNAVAILABLE') && onOpenSupport)) && (
        <div className="im-copilot-actions">
          {(result.status === 'UNSUPPORTED' || result.status === 'UNAVAILABLE') && onOpenSupport && (
            <Button
              type="primary"
              size="small"
              icon={<CustomerServiceOutlined />}
              onClick={onOpenSupport}
            >
              {en ? 'Report to Admin' : 'Báo với Admin'}
            </Button>
          )}
          {safeActions.map(action => (
            <Button
              key={action.code}
              size="small"
              onClick={() => onNavigate(action.path)}
            >
              {formatFriendlyActionLabel(action.label, en)}
            </Button>
          ))}
        </div>
      )}

      <div className="im-copilot-copy-row">
        <Button type="text" size="small" onClick={onCopy}>
          {en ? 'Copy' : 'Sao chép'}
        </Button>
      </div>
    </div>
  );
}
