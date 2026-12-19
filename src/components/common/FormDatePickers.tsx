import { useTranslation } from 'react-i18next';
import { DatePicker } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';

export function disablePastDate(current: Dayjs): boolean {
  return Boolean(current && current.isBefore(dayjs().startOf('day'), 'day'));
}

export function disableDateBeforeTodayOrStart(startDate?: Dayjs | string | null) {
  return (current: Dayjs): boolean => {
    if (!current) return false;
    const today = dayjs().startOf('day');
    const parsedStart = startDate && dayjs(startDate).isValid() ? dayjs(startDate).startOf('day') : null;
    const minAllowed = parsedStart && parsedStart.isAfter(today) ? parsedStart : today;
    return current.isBefore(minAllowed, 'day');
  };
}

export function disableBeforeFloorOrToday(floorIso?: string | null) {
  return (current: Dayjs): boolean => {
    if (!current) return false;
    const today = dayjs().startOf('day');
    const parsedFloor = floorIso && dayjs(floorIso).isValid() ? dayjs(floorIso).startOf('day') : null;
    const minAllowed = parsedFloor && parsedFloor.isBefore(today) ? parsedFloor : today;
    return current.isBefore(minAllowed, 'day');
  };
}

export function disableFutureDate(current: Dayjs): boolean {
  return Boolean(current && current.isAfter(dayjs().endOf('day'), 'day'));
}

export function disableBetweenFloorAndNow(floorIso?: string | null) {
  return (current: Dayjs): boolean => {
    if (!current) return false;
    const nowEnd = dayjs().endOf('day');
    if (current.isAfter(nowEnd, 'day')) return true;
    if (floorIso && dayjs(floorIso).isValid()) {
      return current.isBefore(dayjs(floorIso).startOf('day'), 'day');
    }
    return false;
  };
}

export function disablePastTime(current: Dayjs | null) {
  const now = dayjs();
  if (!current || !current.isSame(now, 'day')) return {};
  const curHour = now.hour();
  const curMinute = now.minute();
  return {
    disabledHours: () => Array.from({ length: curHour }, (_, i) => i),
    disabledMinutes: (selectedHour: number) =>
      selectedHour === curHour ? Array.from({ length: curMinute }, (_, i) => i) : [],
  };
}

export function disableFutureTime(current: Dayjs | null) {
  const now = dayjs();
  if (!current || !current.isSame(now, 'day')) return {};
  const curHour = now.hour();
  const curMinute = now.minute();
  return {
    disabledHours: () => Array.from({ length: Math.max(0, 23 - curHour) }, (_, i) => curHour + 1 + i),
    disabledMinutes: (selectedHour: number) =>
      selectedHour === curHour
        ? Array.from({ length: Math.max(0, 59 - curMinute) }, (_, i) => curMinute + 1 + i)
        : [],
  };
}

export const FUTURE_DATE_PRESETS: { label: string; value: () => Dayjs }[] = [
  { label: 'Hôm nay', value: () => dayjs().startOf('day') },
  { label: 'Ngày mai', value: () => dayjs().add(1, 'day').startOf('day') },
  { label: '+7 ngày', value: () => dayjs().add(7, 'day').startOf('day') },
  { label: '+14 ngày', value: () => dayjs().add(14, 'day').startOf('day') },
  { label: '+30 ngày', value: () => dayjs().add(30, 'day').startOf('day') },
];

export const FUTURE_DEADLINE_PRESETS: { label: string; value: () => Dayjs }[] = [
  { label: 'Ngày mai · 18:00', value: () => dayjs().add(1, 'day').hour(18).minute(0).second(0) },
  { label: '+3 ngày · 18:00', value: () => dayjs().add(3, 'day').hour(18).minute(0).second(0) },
  { label: '+7 ngày · 18:00', value: () => dayjs().add(7, 'day').hour(18).minute(0).second(0) },
  { label: '+14 ngày · 18:00', value: () => dayjs().add(14, 'day').hour(18).minute(0).second(0) },
];

export const MEASUREMENT_RANGE_PRESETS: { label: string; value: () => [Dayjs, Dayjs] }[] = [
  { label: 'Trong hôm nay', value: () => [dayjs().startOf('day'), dayjs()] },
  { label: '7 ngày gần nhất', value: () => [dayjs().subtract(7, 'day').startOf('day'), dayjs()] },
  { label: '14 ngày gần nhất', value: () => [dayjs().subtract(14, 'day').startOf('day'), dayjs()] },
  { label: '30 ngày gần nhất', value: () => [dayjs().subtract(30, 'day').startOf('day'), dayjs()] },
];

interface FormDateTimePickerProps {
  id?: string;
  value?: string;
  onChange?: (next: string) => void;
  disabled?: boolean;
  placeholder?: string;
  mode?: 'future' | 'past' | 'any';
  floorIso?: string | null;
  minStringValue?: string;
  withSeconds?: boolean;
  allowClear?: boolean;
}

export function FormDateTimePicker({
  id,
  value,
  onChange,
  disabled,
  placeholder = 'Chọn ngày & giờ',
  mode = 'any',
  floorIso,
  minStringValue,
  withSeconds = false,
  allowClear = true,
}: FormDateTimePickerProps) {
  const storageFormat = withSeconds ? 'YYYY-MM-DDTHH:mm:ss' : 'YYYY-MM-DDTHH:mm';
  const { i18n } = useTranslation();
  const dateFormat = i18n.language === 'en' ? 'MMM D, YYYY' : 'DD/MM/YYYY';
  const displayFormat = dateFormat + (withSeconds ? ' HH:mm:ss' : ' HH:mm');
  const parsed = value && dayjs(value).isValid() ? dayjs(value) : null;

  const disabledDate = (current: Dayjs): boolean => {
    if (!current) return false;
    if (mode === 'future') return disablePastDate(current);
    if (mode === 'past') return disableBetweenFloorAndNow(floorIso)(current);
    if (minStringValue && dayjs(minStringValue).isValid()) {
      if (current.isBefore(dayjs(minStringValue).startOf('day'), 'day')) return true;
    }
    return false;
  };

  const disabledTime = mode === 'future'
    ? disablePastTime
    : mode === 'past'
      ? disableFutureTime
      : undefined;

  return (
    <DatePicker
      id={id}
      className="im-unified-datepicker"
      style={{ width: '100%' }}
      value={parsed}
      disabled={disabled}
      allowClear={allowClear}
      showTime={{ format: withSeconds ? 'HH:mm:ss' : 'HH:mm' }}
      format={displayFormat}
      placeholder={placeholder}
      disabledDate={disabledDate}
      disabledTime={disabledTime}
      presets={mode === 'future' ? FUTURE_DEADLINE_PRESETS : undefined}
      onChange={next => onChange?.(next ? next.format(storageFormat) : '')}
    />
  );
}

