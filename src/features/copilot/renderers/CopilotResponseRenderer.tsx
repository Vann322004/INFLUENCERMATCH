import { Alert, Button } from 'antd';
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
}

function displayFact(f: CopilotFact, en: boolean) {
  if (f.value == null) return en ? 'No data available' : 'Chưa có dữ liệu';
  if (f.id === 'budget_status') return f.value === 'AVAILABLE' ? (en ? 'Available' : 'Có dữ liệu') : (en ? 'Unavailable' : 'Chưa đủ dữ liệu');
  if (f.unit === 'VND' && /^-?\d+$/.test(f.value)) {
    const number = BigInt(f.value).toLocaleString(en ? 'en-US' : 'vi-VN');
    return en ? '₫' + number : number + ' ₫';
  }
  return [f.value, f.unit].filter(Boolean).join(' ');
}

function renderFactsList(facts: CopilotFact[], en: boolean, title?: string | null) {
  if (!facts.length) return null;
  return (
    <section className="im-copilot-facts-block">
      {title && <strong className="im-copilot-section-title">{title}</strong>}
      <dl>
        {facts.map(f => (
          <div key={f.id}>
            <dt>{f.label}</dt>
            <dd>
              <span>
                {displayFact(f, en)}
              </span>
              <small>
                {f.sourceRef === 'cooperation.budget_summary' ? (en ? 'Campaign budget' : 'Ngân sách chiến dịch') : f.sourceRef}
                {f.observedAt ? ` · ${f.observedAt}` : ''}
              </small>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function renderSection(section: CopilotSection, index: number, factsById: Map<string, CopilotFact>, en: boolean) {
  const type = section.type.toUpperCase();

  if (type === 'WARNING') {
    const items = section.items?.filter(Boolean) ?? [];
    const description = section.text || (items.length ? items.join(' · ') : undefined);
    if (!description && !section.title) return null;
    return (
      <Alert
        key={index}
        type="warning"
        showIcon
        className="im-copilot-warning-block"
        title={section.title || (en ? 'Data notice' : 'Lưu ý dữ liệu')}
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
    return <div key={index}>{renderFactsList(matched, en, section.title)}</div>;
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

  return (
    <section key={index} className="im-copilot-section">
      {section.title && <strong className="im-copilot-section-title">{section.title}</strong>}
      {section.text && <p>{section.text}</p>}
      {section.items?.length ? (
        <ul>
          {section.items.map((item, itemIdx) => (
            <li key={itemIdx}>{item}</li>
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

  return (
    <div className="im-copilot-structured">
      {result.asOf && (
        <div className="im-copilot-mode-row">
          <small>{en ? 'Updated' : 'Cập nhật'}: {new Date(result.asOf).toLocaleString(en ? 'en-US' : 'vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</small>
        </div>
      )}

      {result.sections.map((section, idx) => renderSection(section, idx, factsById, en))}

      {!hasFactsSection && result.facts.length > 0 && renderFactsList(result.facts, en, en ? 'Verified Facts' : 'Số liệu xác thực')}

      {result.limitations.length > 0 && (
        <ul className="im-copilot-limitations">
          {result.limitations.map((lim, idx) => (
            <li key={idx}>{lim}</li>
          ))}
        </ul>
      )}

      {safeActions.length > 0 && (
        <div className="im-copilot-actions">
          {safeActions.map(action => (
            <Button
              key={action.code}
              size="small"
              onClick={() => onNavigate(action.path)}
            >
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
