import { useEffect, useRef, useState } from 'react';
import { Alert, App, Button, Card, Empty, Form, Grid, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag } from 'antd';
import { BulbOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { mergeNicheKeywords } from '../../../../services/nicheKeywords';
import { nicheService, type Niche, type NicheInput } from '../../../../services/api/nicheService';
import { useLanguage } from '../../../../contexts/languageHooks';

function errorText(error: any, en: boolean): string {
  if (error?.response?.status === 401) return en ? 'Your session is invalid or has expired. Sign in again with a manager account.' : 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại bằng tài khoản manager.';
  if (error?.response?.status === 403) return en ? 'Your account does not have permission to manage niches.' : 'Tài khoản chưa được cấp quyền quản lý danh mục ngành hàng.';
  return error?.response?.data?.detail || error?.response?.data?.message || error?.message || (en ? 'Could not update the niche. Please try again.' : 'Không thể cập nhật ngành hàng. Vui lòng thử lại.');
}

export default function NicheManagementPanel() {
  const { message } = App.useApp();
  const { language } = useLanguage();
  const en = language === 'en';
  const screens = Grid.useBreakpoint();
  const isMobile = screens.md === false;
  const [items, setItems] = useState<Niche[]>(() => nicheService.list.peek()?.value ?? []);
  const [loading, setLoading] = useState(() => !nicheService.list.peek());
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Niche | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestionNote, setSuggestionNote] = useState('');
  const suggestionRequest = useRef<AbortController | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form] = Form.useForm<NicheInput>();

  useEffect(() => () => {
    suggestionRequest.current?.abort();
    suggestionRequest.current = null;
  }, []);

  const cancelSuggestion = () => {
    suggestionRequest.current?.abort();
    suggestionRequest.current = null;
    setSuggesting(false);
  };
  const suggestKeywords = async () => {
    if (suggestionRequest.current || saving) return;
    try { await form.validateFields(['name', 'description']); }
    catch { return; }
    if (suggestionRequest.current) return;
    const name = form.getFieldValue('name').trim();
    const description = (form.getFieldValue('description') || '').trim();
    const current = form.getFieldValue('keywords') || [];
    if (current.length >= 30) { message.info(en ? 'You already have 30 keywords. Remove some before generating more.' : 'Đã đủ 30 từ khóa. Xóa bớt từ khóa trước khi gợi ý thêm.'); return; }
    const controller = new AbortController();
    suggestionRequest.current = controller;
    setSuggesting(true);
    setSuggestionNote('');
    try {
      const keywords = await nicheService.suggestKeywords({ name, description }, controller.signal);
      if (controller.signal.aborted || suggestionRequest.current !== controller) return;
      const existing = form.getFieldValue('keywords') || [];
      const merged = mergeNicheKeywords(existing, keywords);
      const added = merged.length - mergeNicheKeywords(existing, []).length;
      form.setFieldsValue({ keywords: merged });
      setSuggestionNote(added > 0
        ? (en ? `Added ${added} AI-suggested keywords and kept your existing ones. Review them before saving.` : `Đã thêm ${added} từ khóa AI, giữ các từ khóa có sẵn. Bạn có thể chỉnh sửa trước khi lưu.`)
        : (en ? 'All suggested keywords are already listed. You can edit them or add your own.' : 'Các gợi ý AI đã có trong ô từ khóa. Bạn có thể chỉnh sửa hoặc thêm từ khóa thủ công.'));
    } catch (err) {
      if (!controller.signal.aborted) message.error(errorText(err, en));
    } finally {
      if (suggestionRequest.current === controller) {
        suggestionRequest.current = null;
        setSuggesting(false);
      }
    }
  };

  const load = async () => {
    nicheService.list.invalidate();
    setLoading(true);
    setError('');
    try { setItems(await nicheService.list()); }
    catch (err) { setError(errorText(err, en)); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    let active = true;
    nicheService.list()
      .then(rows => { if (active) setItems(rows); })
      .catch(err => { if (active) setError(errorText(err, en)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [en]);

  const showEditor = (item: Niche | null) => {
    cancelSuggestion();
    setSuggestionNote('');
    setEditing(item);
    form.setFieldsValue(item ? { ...item, keywords: item.keywords || [] } : { name: '', description: '', active: true, keywords: [] });
    setOpen(true);
  };
  const save = async (values: NicheInput) => {
    if (saving || suggesting) return;
    setSaving(true);
    const input = { ...values, name: values.name.trim(), description: values.description?.trim() || '', keywords: [...new Set((values.keywords || []).map(word => word.trim().replace(/^#+/, '').trim()).filter(Boolean))] };
    if (!input.keywords.length) {
      setSaving(false);
      message.warning(en ? 'Add at least one keyword for this niche.' : 'Nhập ít nhất một từ khóa cho ngành hàng.');
      return;
    }
    try {
      const saved = editing ? await nicheService.update(editing.id, input) : await nicheService.create(input);
      setItems(prev => editing ? prev.map(item => item.id === saved.id ? saved : item) : [...prev, saved]);
      setOpen(false);
      message.success(editing ? (en ? 'Niche updated.' : 'Đã cập nhật ngành hàng.') : (en ? 'Niche added.' : 'Đã thêm ngành hàng.'));
    } catch (err) { message.error(errorText(err, en)); }
    finally { setSaving(false); }
  };
  const remove = async (item: Niche) => {
    setDeletingId(item.id);
    try {
      await nicheService.remove(item.id);
      setItems(prev => prev.filter(row => row.id !== item.id));
      message.success(en ? 'Niche removed from the list.' : 'Đã xóa ngành hàng khỏi danh mục.');
    } catch (err) { message.error(errorText(err, en)); }
    finally { setDeletingId(null); }
  };

  const search = query.trim().toLocaleLowerCase('vi-VN');
  const filteredItems = items.filter(item => `${item.name} ${item.description || ''}`.toLocaleLowerCase('vi-VN').includes(search));

  return (
    <div style={{ color: '#0f172a', minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <div style={{ color: '#0F172A', fontWeight: 800, fontSize: 22, lineHeight: 1.35 }}>{en ? 'Niche Management' : 'Quản lý lĩnh vực'}</div>
          <div style={{ color: '#64748B', fontSize: 13, marginTop: 4 }}>
            {en ? 'Manage the niches and suggested keywords used for creator discovery and classification.' : 'Thiết lập danh mục ngành hàng và bộ từ khóa gợi ý phục vụ tìm kiếm, phân loại và Khám phá Nhà sáng tạo tự động.'}
          </div>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => showEditor(null)}
          style={{ background: '#7C3AED', borderColor: '#7C3AED', borderRadius: 8, fontWeight: 600 }}
        >
          {en ? 'Add niche' : 'Thêm ngành hàng'}
        </Button>
      </div>

      {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} title={en ? 'Could not load niches' : 'Không tải được danh mục ngành hàng'} description={error} action={<Button onClick={load}>{en ? 'Retry' : 'Thử lại'}</Button>} />}

      <Card
        variant="borderless"
        style={{ borderRadius: 14, border: '1px solid #e1e7f0', boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 18,
            padding: '14px 16px',
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: 10,
          }}
        >
          <Input.Search
            allowClear
            placeholder={en ? 'Search niche name or description' : 'Tìm tên hoặc mô tả ngành hàng'}
            value={query}
            onChange={event => setQuery(event.target.value)}
            style={{ width: isMobile ? '100%' : 380 }}
          />
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load} style={{ borderRadius: 8, fontWeight: 600 }}>
            {en ? 'Refresh' : 'Làm mới'}
          </Button>
        </div>

        {isMobile ? (
          filteredItems.length === 0 ? (
            <Empty description={error ? (en ? 'Niches could not be loaded' : 'Danh mục chưa tải được') : search ? (en ? 'No matching niches found' : 'Không tìm thấy ngành hàng phù hợp') : (en ? 'No niches yet. Add your first niche.' : 'Chưa có ngành hàng. Hãy thêm ngành hàng đầu tiên.')} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filteredItems.map(item => (
                <div key={item.id} style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: 14, background: '#FAF8FF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 6 }}>
                    <strong style={{ fontSize: 14, color: '#0F172A', wordBreak: 'break-word' }}>{item.name}</strong>
                    <Tag color={item.active ? 'green' : 'default'} style={{ marginInlineEnd: 0, flexShrink: 0 }}>
                      {item.active ? (en ? 'Active' : 'Đang sử dụng') : (en ? 'Inactive' : 'Ngừng sử dụng')}
                    </Tag>
                  </div>
                  {item.description && (
                    <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 8, lineHeight: 1.5 }}>{item.description}</div>
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                    {(item.keywords || []).map(keyword => (
                      <Tag key={keyword} color="purple" style={{ marginInlineEnd: 0, borderRadius: 6 }}>#{keyword}</Tag>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 8, borderTop: '1px solid #EDE9FE' }}>
                    <Button size="small" onClick={() => showEditor(item)}>{en ? 'Edit' : 'Sửa'}</Button>
                    <Popconfirm title={en ? `Remove niche “${item.name}”?` : `Xóa ngành hàng “${item.name}”?`} description={en ? 'Existing creator profiles and saved data will be kept.' : 'Hồ sơ và dữ liệu đã lưu vẫn được giữ nguyên.'} okText={en ? 'Remove' : 'Xóa'} cancelText={en ? 'Cancel' : 'Hủy'} onConfirm={() => remove(item)}>
                      <Button size="small" danger loading={deletingId === item.id} disabled={deletingId !== null}>{en ? 'Remove' : 'Xóa'}</Button>
                    </Popconfirm>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <Table<Niche>
            rowKey="id"
            loading={loading}
            dataSource={filteredItems}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
            size="middle"
            columns={[
              {
                title: en ? 'Niche' : 'Tên ngành hàng',
                dataIndex: 'name',
                width: 180,
                sorter: (a, b) => a.name.localeCompare(b.name, 'vi'),
                render: name => <strong style={{ color: '#0F172A' }}>{name}</strong>,
              },
              {
                title: en ? 'Description' : 'Mô tả',
                dataIndex: 'description',
                render: description => <span style={{ color: '#475569', fontSize: 13 }}>{description || '—'}</span>,
              },
              {
                title: en ? 'Suggested keywords' : 'Từ khóa gợi ý',
                dataIndex: 'keywords',
                render: (keywords: string[] = []) => (
                  <Space size={[4, 4]} wrap>
                    {keywords.map(keyword => <Tag key={keyword} color="purple" style={{ marginInlineEnd: 0, borderRadius: 6 }}>#{keyword}</Tag>)}
                  </Space>
                ),
              },
              {
                title: en ? 'Status' : 'Trạng thái',
                dataIndex: 'active',
                width: 130,
                render: active => <Tag color={active ? 'green' : 'default'} style={{ marginInlineEnd: 0 }}>{active ? (en ? 'Active' : 'Đang sử dụng') : (en ? 'Inactive' : 'Ngừng sử dụng')}</Tag>,
              },
              {
                title: en ? 'Actions' : 'Thao tác',
                key: 'actions',
                width: 130,
                align: 'right',
                render: (_, item) => (
                  <Space size={6}>
                    <Button size="small" onClick={() => showEditor(item)}>{en ? 'Edit' : 'Sửa'}</Button>
                    <Popconfirm title={en ? `Remove niche “${item.name}”?` : `Xóa ngành hàng “${item.name}”?`} description={en ? 'Existing creator profiles and saved data will be kept.' : 'Hồ sơ và dữ liệu đã lưu vẫn được giữ nguyên.'} okText={en ? 'Remove' : 'Xóa'} cancelText={en ? 'Cancel' : 'Hủy'} onConfirm={() => remove(item)}>
                      <Button size="small" danger loading={deletingId === item.id} disabled={deletingId !== null}>{en ? 'Remove' : 'Xóa'}</Button>
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
            locale={{ emptyText: error ? (en ? 'Niches could not be loaded' : 'Danh mục chưa tải được') : search ? (en ? 'No matching niches found' : 'Không tìm thấy ngành hàng phù hợp') : (en ? 'No niches yet. Add your first niche.' : 'Chưa có ngành hàng. Hãy thêm ngành hàng đầu tiên.') }}
          />
        )}
      </Card>

      <Modal
        centered
        width={540}
        title={<span style={{ fontWeight: 700, fontSize: 16 }}>{editing ? (en ? 'Edit niche' : 'Sửa ngành hàng') : (en ? 'Add niche' : 'Thêm ngành hàng')}</span>}
        open={open}
        onCancel={() => { if (!saving) { cancelSuggestion(); setOpen(false); } }}
        onOk={() => form.submit()}
        confirmLoading={saving}
        okText={en ? 'Save niche' : 'Lưu ngành hàng'}
        cancelText={en ? 'Cancel' : 'Hủy'}
        okButtonProps={{ disabled: suggesting, style: { background: '#7C3AED', borderColor: '#7C3AED', fontWeight: 600 } }}
        closable={!saving}
        maskClosable={!saving}
        cancelButtonProps={{ disabled: saving }}
      >
        <Form form={form} layout="vertical" onFinish={save} disabled={saving} style={{ marginTop: 12 }}>
          <Form.Item
            name="name"
            label={en ? 'Niche name' : 'Tên ngành hàng'}
            style={{ marginBottom: 12 }}
            rules={[{ required: true, whitespace: true, message: en ? 'Enter a niche name.' : 'Vui lòng nhập tên ngành hàng.' }, { max: 100, message: en ? 'Niche names must be 100 characters or fewer.' : 'Tên ngành hàng tối đa 100 ký tự.' }]}
          >
            <Input disabled={saving || suggesting} maxLength={100} placeholder={en ? 'Example: Beauty & skincare' : 'Ví dụ: Làm đẹp và mỹ phẩm'} />
          </Form.Item>
          <Form.Item
            name="description"
            label={en ? 'Description' : 'Mô tả'}
            style={{ marginBottom: 12 }}
            rules={[{ max: 500, message: en ? 'Descriptions must be 500 characters or fewer.' : 'Mô tả tối đa 500 ký tự.' }]}
          >
            <Input.TextArea disabled={saving || suggesting} rows={2} maxLength={500} showCount style={{ resize: 'none' }} />
          </Form.Item>
          <Form.Item
            name="keywords"
            label={<Space wrap>{en ? 'Suggested keywords & hashtags' : 'Từ khóa & hashtag gợi ý'}
              <Button type="link" size="small" icon={<BulbOutlined />} loading={suggesting}
                disabled={saving} onClick={suggestKeywords}>{en ? 'Suggest keywords' : 'AI gợi ý từ khóa'}</Button>
            </Space>}
            style={{ marginBottom: 12 }}
            extra={<span style={{ fontSize: 12 }}>{en ? 'Enter a keyword, then press Enter or a comma (,).' : 'Nhập từ khóa rồi nhấn Enter hoặc dấu phẩy (,).'}</span>}
            rules={[
              { required: true, type: 'array', min: 1, message: en ? 'Add at least one keyword.' : 'Nhập ít nhất một từ khóa.' },
              { type: 'array', max: 30, message: en ? 'You can add up to 30 keywords.' : 'Tối đa 30 từ khóa.' },
              { validator: (_, values: string[] = []) => values.some(value => value.trim().replace(/^#+/, '').trim().length === 0 || value.length > 100) ? Promise.reject(new Error(en ? 'Each keyword must contain text and be 100 characters or fewer.' : 'Mỗi từ khóa phải có nội dung và tối đa 100 ký tự.')) : Promise.resolve() },
            ]}
          >
            <Select mode="tags" open={false} placeholder={en ? 'Example: beauty review, skincare' : 'Ví dụ: review mỹ phẩm, skincare review'} tokenSeparators={[',']} />
          </Form.Item>
          {suggestionNote && <Alert type="success" showIcon title={suggestionNote} style={{ marginBottom: 12 }} />}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 12px', background: '#F8FAFC', borderRadius: 8, border: '1px solid #E2E8F0' }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: '#334155' }}>
              {en ? 'Include in automatic creator discovery' : 'Hiển thị trong Khám phá Nhà sáng tạo tự động'}
            </span>
            <Form.Item name="active" valuePropName="checked" style={{ marginBottom: 0 }}>
              <Switch checkedChildren={en ? 'On' : 'Bật'} unCheckedChildren={en ? 'Off' : 'Tắt'} />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
