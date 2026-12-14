import type { CooperationBudget, DealChannel, DealProposal } from '../../services/api/dealService';
import type { CreatorRateCardPackage } from '../../services/api/creatorPortalService';

const percent = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%';
const money = (n: number, currency: string) =>
  n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' ' + (currency === 'VND' ? '₫' : currency);

export function matchingPackages(channels: DealChannel[], proposal: DealProposal, cards: CreatorRateCardPackage[]) {
  const [channel] = channels;
  const [unit] = proposal.deliverables;
  if (channels.length !== 1 || proposal.deliverables.length !== 1 || unit.quantity !== 1 ||
      unit.creatorId !== channel.creatorId || proposal.currency !== 'VND') return [];
  return cards.filter(card => card.platform === channel.platform && card.format === unit.contentType &&
    Number.isFinite(card.priceVnd) && card.priceVnd >= 0);
}

export function analyzePrice(proposal: DealProposal, previous: DealProposal | null, budget: CooperationBudget | null,
  card?: CreatorRateCardPackage, forecast?: { engagements?: number; impressions?: number }) {
  const { fee, currency } = proposal;
  const amount = (value: number) => money(value, currency);
  let change = 'Chưa có bản chào giá trước để so sánh';
  if (previous && previous.currency === currency) {
    const diff = fee - previous.fee;
    const ratio = previous.fee > 0 ? ' (' + (diff > 0 ? '+' : '−') + percent(Math.abs(diff) * 100 / previous.fee) + ')' : '';
    change = diff === 0 ? 'Giữ nguyên giá' : (diff > 0 ? 'Tăng ' : 'Giảm ') + amount(Math.abs(diff)) + ratio;
  } else if (previous) change = 'Hai bản dùng đơn vị tiền tệ khác nhau';

  let rate = 'Chưa có gói tương đương';
  let advice = 'Ngân sách đáp ứng. Rà soát ấn phẩm và điều khoản trước khi xác nhận.';
  if (card) {
    const diff = fee - card.priceVnd;
    const gap = card.priceVnd > 0 ? percent(Math.abs(diff) * 100 / card.priceVnd) : amount(Math.abs(diff));
    const comparison = diff === 0 ? 'Bằng bảng giá' : (diff > 0 ? 'Cao hơn ' : 'Thấp hơn ') + gap;
    rate = card.name + ' · ' + amount(card.priceVnd) + ' · ' + comparison;
    advice = diff > 0 ? 'Đề xuất cao hơn gói ' + card.name + ' ' + gap + '. Nên thương lượng lại hoặc rà soát quyền sử dụng nội dung.'
      : 'Giá phù hợp bảng giá và ngân sách. Có thể xác nhận hợp tác.';
  }

  let balance = 'Chưa thể đối chiếu ngân sách';
  const available = budget?.availableToInvite === undefined ? budget?.remainingBudget : budget.availableToInvite;
  if (budget?.currency === currency && available != null && Number.isFinite(available)) {
    const left = available - fee;
    if (left < 0) {
      balance = 'Vượt ngân sách ' + amount(-left);
      advice = 'Đề nghị giảm ít nhất ' + amount(-left) + ' để phù hợp ngân sách còn lại.';
    } else balance = left === 0 ? 'Vừa đủ ngân sách' : 'Còn ' + amount(left) + ' sau xác nhận';
  } else advice = 'Kiểm tra ngân sách còn lại trước khi xác nhận.';

  const cost = (total: number | undefined, scale: number, missing: string) =>
    total != null && Number.isFinite(total) && total > 0 ? amount(fee * scale / total) : missing;
  return { change, rate, balance, advice, cpe: cost(forecast?.engagements, 1, 'Chưa đủ dữ liệu tương tác'),
    cpm: cost(forecast?.impressions, 1000, 'Chưa đủ dữ liệu lượt hiển thị') };
}
