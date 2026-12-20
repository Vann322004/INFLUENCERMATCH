import { Alert, Button } from 'antd';
import {
  safeActionPath,
  type CopilotFact,
  type CopilotResponse,
  type CopilotSection,
} from '../types/contracts';
import {
  formatCopilotTimestamp,
  presentCopilotText,
  presentFactLabel,
  presentFactSource,
  presentFactValue,
} from './copilotPresentation';

interface Props {
  result: CopilotResponse;
  en: boolean;
  onNavigate: (path: string) => void;
  onCopy: () => void;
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

function renderFactsList(
  facts: CopilotFact[],
  en: boolean,
  asOf?: string,
  title?: string | null,
  compact = false,
) {
  if (!facts.length) return null;
  return (
    <section className="im-copilot-facts-block">
      {title && <strong className="im-copilot-section-title">{presentCopilotText(title, en)}</strong>}
      <dl>
        {facts.map(f => {
          const formattedTime =
            f.observedAt && f.observedAt !== asOf
              ? formatCopilotTimestamp(f.observedAt, en)
              : null;
          return (
            <div key={f.id}>
              <dt>{presentFactLabel(f, en)}</dt>
              <dd>
                <span>{displayFact(f, en)}</span>
                {!compact && (
                  <small>
                    {presentFactSource(f.sourceRef, en)}
                    {formattedTime ? ` · ${formattedTime}` : ''}
                  </small>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function renderSection(
  section: CopilotSection,
  index: number,
  factsById: Map<string, CopilotFact>,
  en: boolean,
  asOf?: string,
  compact = false,
) {
  const type = section.type.toUpperCase();

  if (type === 'WARNING') {
    const items = (section.items?.filter(Boolean) ?? []).map(item => presentCopilotText(item, en));
    const text = section.text ? presentCopilotText(section.text, en) : undefined;
    const description = text || (items.length ? items.join(' · ') : undefined);
    if (!description && !section.title) return null;
    return (
      <Alert
        key={index}
        type="warning"
        showIcon
        className="im-copilot-warning-block"
        title={section.title ? presentCopilotText(section.title, en) : (en ? 'Notice' : 'Lưu ý')}
        description={
          items.length > 1 ? (
            <ul>
              {items.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            description
          )
        }
      />
    );
  }

  if (type === 'FACTS') {
    const ids = section.factIds ?? [];
    const matched = ids.map(id => factsById.get(id)).filter((f): f is CopilotFact => Boolean(f));
    return <div key={index}>{renderFactsList(matched, en, asOf, section.title, compact)}</div>;
  }

  if (type === 'TABLE' && section.columns?.length) {
    return (
      <section key={index} className="im-copilot-section">
        {section.title && (
          <strong className="im-copilot-section-title">{presentCopilotText(section.title, en)}</strong>
        )}
        <div className="im-copilot-table">
          <table>
            <thead>
              <tr>
                {section.columns.map((col, colIdx) => (
                  <th key={colIdx}>{presentCopilotText(col, en)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(section.rows ?? []).map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {row.map((cell, cellIdx) => (
                    <td key={cellIdx}>{presentCopilotText(cell, en)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  return (
    <section key={index} className="im-copilot-section">
      {section.title && (
        <strong className="im-copilot-section-title">{presentCopilotText(section.title, en)}</strong>
      )}
      {section.text && <p>{presentCopilotText(section.text, en)}</p>}
      {section.items?.length ? (
        <ul>
          {section.items.map((item, itemIdx) => (
            <li key={itemIdx}>{presentCopilotText(item, en)}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function CopilotResponseRenderer({ result, en, onNavigate, onCopy }: Props) {
  const factsById = new Map(result.facts.map(f => [f.id, f]));
  const hasFactsSection = result.sections.some(s => s.type.toUpperCase() === 'FACTS');
  const safeActions = result.actions.filter(a => safeActionPath(a.path));

  const display = result.domain === 'COMMERCIAL' ? result.detailDisplay : undefined;
  const compact = Boolean(display);
  const warnings = compact ? result.sections.filter(s => s.type.toUpperCase() === 'WARNING') : [];
  const sections = result.sections.filter(s => !warnings.includes(s));
  const timestamp = result.asOf && (
    <div className="im-copilot-mode-row">
      <small>
        {en ? 'Updated' : 'Cập nhật'}:{' '}
        {new Date(result.asOf).toLocaleString(en ? 'en-US' : 'vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          ...(compact ? ({ dateStyle: 'short', timeStyle: 'short' } as const) : {}),
        })}
      </small>
    </div>
  );
  const content = (
    <>
      {!compact && timestamp}
      {sections.map((section, idx) =>
        renderSection(section, idx, factsById, en, result.asOf, compact),
      )}
      {!hasFactsSection &&
        result.facts.length > 0 &&
        renderFactsList(
          result.facts,
          en,
          result.asOf,
          en ? 'Key Information' : 'Thông tin chi tiết',
          compact,
        )}
      {compact && timestamp}
    </>
  );

  return (
    <div className="im-copilot-structured">
      {warnings.map((section, idx) => renderSection(section, idx, factsById, en, result.asOf))}
      {!compact
        ? content
        : display !== 'NONE' &&
          (sections.length > 0 || result.facts.length > 0) && (
            <details className="im-crm-details" open={display === 'EXPANDED'}>
              <summary>
                <span>{en ? 'View details' : 'Xem chi tiết'}</span>
                <span>{en ? 'Collapse' : 'Thu gọn'}</span>
              </summary>
              {content}
            </details>
          )}

      {result.limitations.length > 0 && (
        <ul className="im-copilot-limitations">
          {result.limitations.map((lim, idx) => (
            <li key={idx}>{presentCopilotText(lim, en)}</li>
          ))}
        </ul>
      )}

      {safeActions.length > 0 && (
        <div className="im-copilot-actions">
          {safeActions.map(action => (
            <Button key={action.code} size="small" onClick={() => onNavigate(action.path)}>
              {action.label}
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
