import { Form, Input } from 'antd';

export const brandFields = {
  client_name: 'Tên doanh nghiệp', client_address: 'Địa chỉ doanh nghiệp', client_tax_code: 'Mã số thuế',
  client_rep: 'Người đại diện', client_rep_title: 'Chức vụ người đại diện', sign_place: 'Địa điểm ký',
};
export const creatorFields = {
  contractor_name: 'Họ và tên', contractor_birth_date: 'Ngày sinh', contractor_id_no: 'Số giấy tờ định danh',
  contractor_id_issue: 'Ngày và nơi cấp', contractor_address: 'Địa chỉ', contractor_bank_account: 'Số tài khoản và ngân hàng',
  contractor_tax_code: 'Mã số thuế cá nhân',
};
export default function ContractProfileFields({ brand, register = false }: { brand: boolean; register?: boolean }) {
  return <>
    {register && <h3>Thông tin hợp đồng</h3>}
    {Object.entries(brand ? brandFields : creatorFields).map(([key, label]) => {
      const sameAsName = register && (key === 'client_rep' || key === 'contractor_name');
      return !sameAsName && <Form.Item key={key} label={label}
        name={register ? ['contractProfile', key] : key}
        rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập ' + label.toLowerCase() + '.' }]}>
        <Input maxLength={500} type={key === 'contractor_birth_date' ? 'date' : 'text'} />
      </Form.Item>;
    })}
  </>;
}
