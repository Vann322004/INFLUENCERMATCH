// This describes the latest run, not how an account was originally discovered.
export function crawlTriggerSource(source?: string) {
  switch (source) {
    case 'manual':
      return { label: 'Thu thập thủ công', color: 'blue' };
    case 'scheduled':
      return { label: 'Thu thập theo lịch', color: 'purple' };
    case 'workflow':
      return { label: 'Cập nhật khi lưu', color: 'cyan' };
    case 'discovery':
      return { label: 'Kiểm tra trước gợi ý', color: 'geekblue' };
    default:
      return { label: 'Chưa ghi nhận', color: 'default' };
  }
}
