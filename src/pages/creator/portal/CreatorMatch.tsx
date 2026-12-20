import { RobotOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { useCopilotContext, useRegisterCopilotContext } from '../../../features/copilot';

const prompts = {
  CREATOR_OFFERS: [
    ['Lời mời và công việc', 'Invitations and tasks'],
    ['Hôm nay tôi cần ưu tiên việc gì?', 'What should I prioritize today?'],
    ['Tổng giá trị hợp tác của tôi?', 'What is my total value of collaborations?'],
    ['Tuần này tôi cần bàn giao bao nhiêu ấn phẩm?', 'What is due this week?'],
    ['Lời mời nào sắp hết hạn?', 'Which offers are expiring?'],
  ],
  CREATOR_DEAL: [
    ['Phân tích lời mời', 'Invitation analysis'],
    ['Lời mời này có gì cần lưu ý?', 'What should I consider about this offer?'],
    ['So sánh với bảng giá của tôi', 'Compare with my rate card'],
    ['Nếu nhận thêm tôi có trùng lịch không?', 'Any schedule conflicts if I accept?'],
    ['Brand vừa thay đổi những gì?', 'What changed in the latest proposal?'],
  ],
  COLLABORATION: [
    ['Hợp đồng hợp tác', 'Contract status'],
    ['Điều gì đang cản trở việc bàn giao?', 'What is blocking delivery?'],
    ['Ai cần ký tiếp theo?', 'Who needs to sign next?'],
  ],
  RATE_CARD: [
    ['Bảng giá cá nhân', 'My rate card'],
    ['Tôi đã lưu những gói dịch vụ nào?', 'Which packages have I saved?'],
    ['So sánh bảng giá với một lời mời thế nào?', 'How can I compare my rate card to an offer?'],
  ],
  CHANNEL: [
    ['Xác minh quyền sở hữu', 'Channel verification'],
    ['Tại sao tôi chưa xác minh được?', 'Why is verification incomplete?'],
    ['Tôi cần chuẩn bị bằng chứng gì?', 'What evidence should I prepare?'],
  ],
  CHANNEL_CLAIM: [
    ['Yêu cầu xác minh', 'Verification claim'],
    ['Hồ sơ của tôi đang ở bước nào?', 'What is the status of my claim?'],
    ['Tôi cần bổ sung thông tin gì?', 'What evidence should I add?'],
  ],
};

export function CreatorMatch({ type, id, title, hint }: {
  type: keyof typeof prompts; id?: string; title?: string; hint?: string;
}) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const [label, ...questions] = prompts[type].map(pair => pair[en ? 1 : 0]);
  useRegisterCopilotContext({
    domain: 'COMMERCIAL', workflow: type.startsWith('CHANNEL') ? 'WF-04' : 'WF-02',
    entityType: type, entityId: id, pageKey: 'creator/' + type + '/' + (hint ?? ''),
    contextTitle: title, label,
    suggestedQuestions: hint ? [hint, ...questions] : questions,
    welcome: en ? 'Ask about this record or your next step.' : 'Bạn muốn kiểm tra thông tin nào hoặc cần làm gì tiếp theo?',
    limitations: [en ? 'Read only. Saved records only.' : 'Chỉ đọc thông tin đã ghi nhận.'],
  });
  return null;
}

export function AskMatch({ select }: { select?: () => void }) {
  const host = useCopilotContext();
  const { i18n } = useTranslation();
  return host ? <Button type="link" size="small" icon={<RobotOutlined />} onClick={event => {
    select?.();
    host.launch(event.currentTarget);
  }}>{i18n.language.startsWith('en') ? 'Ask Match' : 'Hỏi Match'}</Button> : null;
}
