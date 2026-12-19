import { Alert, Button, Tag } from 'antd';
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

function renderFactsList(facts: CopilotFact[], en: boolean, title?: string | null) {
  const visibleFacts = facts.filter(f => f.id !== 'embedding_model');
  if (!visibleFacts.length) return null;
  return (
    <section className="im-copilot-facts-block">
      {title && <strong className="im-copilot-section-title">{presentCopilotText(title, en)}</strong>}
      <dl>
        {visibleFacts.map(f => (
          <div key={f.id}>
            <dt>{presentFactLabel(f, en)}</dt>
            <dd>
              <span>
                {presentFactValue(f, en) ?? (en ? 'Not available' : 'Chưa có dữ liệu')}
                {f.value != null && f.unit ? ` ${f.unit}` : ''}
              </span>
              <small>{en ? 'Source' : 'Nguồn'}: {presentFactSource(f.sourceRef, en)}</small>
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
        title={presentCopilotText(section.title || (en ? 'Data notice' : 'Lưu ý dữ liệu'), en)}
        description={
          items.length > 1 ? (
            <ul>
              {items.map((item, idx) => (
                <li key={idx}>{presentCopilotText(item, en)}</li>
              ))}
            </ul>
          ) : (
            description ? presentCopilotText(description, en) : undefined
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
        {section.title && <strong className="im-copilot-section-title">{presentCopilotText(section.title, en)}</strong>}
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
      {section.title && <strong className="im-copilot-section-title">{presentCopilotText(section.title, en)}</strong>}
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

  return (
    <div className="im-copilot-structured">
      <div className="im-copilot-mode-row">
        <Tag color={result.mode === 'AI' ? 'purple' : result.mode === 'DETERMINISTIC' ? 'blue' : 'default'}>
          {result.mode === 'AI' ? (en ? 'AI assistant' : 'Trợ lý AI') : result.mode === 'DETERMINISTIC' ? (en ? 'System information' : 'Thông tin hệ thống') : (en ? 'Unavailable' : 'Chưa khả dụng')}
        </Tag>
        {formatCopilotTimestamp(result.asOf, en) && <small>{en ? 'Updated' : 'Cập nhật'} {formatCopilotTimestamp(result.asOf, en)}</small>}
      </div>

      {result.sections.map((section, idx) => renderSection(section, idx, factsById, en))}

      {!hasFactsSection && result.facts.length > 0 && renderFactsList(result.facts, en, en ? 'Verified Facts' : 'Số liệu xác thực')}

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
            <Button
              key={action.code}
              size="small"
              onClick={() => onNavigate(action.path)}
            >
              {presentCopilotText(action.label, en)}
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
