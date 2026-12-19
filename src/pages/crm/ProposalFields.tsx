import { Button, Form, Input, InputNumber, Select } from 'antd';
import type { FormInstance } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { FormDateTimePicker } from '../../components/common/FormDatePickers';
import type { Deal } from '../../services/api/dealService';
import type { ProposalForm } from './proposalForm';
export default function ProposalFields({ form, deal, initialValues, mutable, busy, onDirty, onFinish }: {
  form: FormInstance<ProposalForm>;
  deal: Deal;
  initialValues: Partial<ProposalForm>;
  mutable: boolean;
  busy: boolean;
  onDirty: () => void;
  onFinish: (values: ProposalForm) => void;
  compose?: boolean;
}) {
  return (<Form scrollToFirstError={{ block: 'center', focus: true }} form={form} layout="vertical" initialValues={initialValues} disabled={!mutable || busy} onValuesChange={onDirty} onFinish={onFinish}>
      <div className="contact-step-block">
        <div className="contact-step-head"><h4>1. Chi phí &amp; KPI cam kết</h4></div>
        <div className="contact-form-grid-3">
          <Form.Item name="fee" label="Tổng phí (VNĐ)" rules={[{ required: true, message: 'Vui lòng nhập tổng phí thỏa thuận.' }]}><InputNumber<number | string> min={1} max={Number.MAX_SAFE_INTEGER} precision={0} controls={false} suffix="₫" style={{ width: '100%' }} formatter={value => value == null ? '' : `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')} parser={value => (value ?? '').replace(/\./g, '')} /></Form.Item>
          <Form.Item name="kpiType" label="KPI cam kết">
            <Select allowClear placeholder="Không cam kết KPI" onChange={value => { if (!value) form.setFieldValue('kpiTarget', null); }} options={[
              { value: 'VIEWS', label: 'Lượt xem' },
              { value: 'CLICKS', label: 'Lượt nhấp' },
              { value: 'LIKES', label: 'Lượt thích' },
              { value: 'COMMENTS', label: 'Bình luận' },
              { value: 'SHARES', label: 'Lượt chia sẻ' },
            ]} />
          </Form.Item>
          <Form.Item name="kpiTarget" label="Mục tiêu KPI" dependencies={['kpiType']} rules={[({ getFieldValue }) => ({
            validator(_, value) {
              const type = getFieldValue('kpiType');
              if (!type && value == null) return Promise.resolve();
              if (type && Number.isSafeInteger(value) && value > 0) return Promise.resolve();
              return Promise.reject(new Error('Chọn loại KPI và nhập mục tiêu số nguyên dương.'));
            },
          })]}>
            <InputNumber min={1} max={Number.MAX_SAFE_INTEGER} precision={0} controls={false} style={{ width: '100%' }} />
          </Form.Item>
        </div>
        <p className="contact-kpi-hint">Chỉ số KPI trở thành cam kết khi hai bên xác nhận; nếu không chọn sẽ lưu là không áp dụng.</p>
      </div>

      <div className="contact-step-block">
        <Form.List name="units">{(fields, { add, remove }) => <>
          <div className="contact-step-head">
            <h4>2. Ấn phẩm bàn giao</h4>
            {mutable && <Button size="small" disabled={busy || fields.length >= 100} onClick={() => add({ quantity: 1, maxRevisionRounds: 1 })}>+ Thêm hạng mục</Button>}
          </div>
          {fields.map(field => <div className="contact-proposal-unit" key={field.key}>
            <div className="contact-form-grid">
              <Form.Item name={[field.name, 'creatorId']} label="Kênh" rules={[{ required: true }]}><Select options={deal.channels.map(channel => ({ value: channel.creatorId, label: `${channel.platform} · @${channel.username}` }))} /></Form.Item>
              <Form.Item name={[field.name, 'contentType']} label="Định dạng nội dung" rules={[{ required: true, whitespace: true }]}><Input maxLength={100} placeholder="Ví dụ: Video đánh giá" /></Form.Item>
            </div>
            <div className="contact-form-grid-unit-meta">
              <Form.Item name={[field.name, 'quantity']} label="Số lượng" rules={[{ required: true }]}><InputNumber min={1} max={100} precision={0} style={{ width: '100%' }} /></Form.Item>
              <Form.Item
                name={[field.name, 'dueAt']}
                label="Hạn bàn giao"
                rules={[
                  { required: true, message: 'Chọn hạn bàn giao.' },
                  {
                    validator: (_, value: string | undefined) => {
                      if (!value) return Promise.resolve();
                      const parsed = dayjs(value);
                      if (!parsed.isValid()) return Promise.reject(new Error('Hạn bàn giao không hợp lệ.'));
                      if (parsed.isBefore(dayjs().subtract(1, 'minute'))) {
                        return Promise.reject(new Error('Hạn bàn giao không được nằm trong quá khứ.'));
                      }
                      return Promise.resolve();
                    },
                  },
                ]}
              >
                <FormDateTimePicker mode="future" placeholder="Chọn ngày & giờ" />
              </Form.Item>
              <Form.Item name={[field.name, 'maxRevisionRounds']} label="Số vòng sửa" rules={[{ required: true }]}><InputNumber min={0} max={10} precision={0} style={{ width: '100%' }} /></Form.Item>
            </div>
            <Form.Item name={[field.name, 'checklist']} label="Tiêu chí duyệt nội dung (mỗi dòng một tiêu chí)" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={3} maxLength={25049} placeholder="Ví dụ: Quay rõ sản phẩm&#10;Nhắc đúng tên thương hiệu" /></Form.Item>
            {mutable && fields.length > 1 && <div className="contact-unit-remove"><Button type="text" size="small" danger disabled={busy} onClick={() => remove(field.name)}>Bỏ hạng mục</Button></div>}
          </div>)}
        </>}</Form.List>
      </div>

      <div className="contact-step-block">
        <div className="contact-step-head"><h4>3. Điều khoản hợp tác</h4></div>
        <Form.Item name="terms" rules={[{ required: true, whitespace: true, message: 'Nhập điều khoản hợp tác.' }]}><Input.TextArea aria-label="Điều khoản hợp tác" rows={mutable ? 3 : 4} maxLength={4000} placeholder="Phạm vi công việc, thanh toán, quyền sử dụng nội dung…" /></Form.Item>
      </div>
    </Form>); }
