import React, { useState } from 'react';
import { Table, Tag, Button, Space, Typography, message, Alert } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { HistoryOutlined, DownloadOutlined, FileTextOutlined } from '@ant-design/icons';
import type { PaymentInvoice } from '../../../types/api/subscription.types';
import { downloadReceipt, type ReceiptCustomer } from '../downloadReceipt';
import { useLanguage } from '../../../contexts/languageHooks';

const { Text } = Typography;

/** Format currency helper (sử dụng non-breaking space để chữ đ không bao giờ bị rớt dòng) */
export const formatVND = (val: number, en = false) => {
  return `${val.toLocaleString(en ? 'en-US' : 'vi-VN')}\u00A0₫`;
};

interface HistoryTabProps extends ReceiptCustomer {
  invoices: PaymentInvoice[];
  loading: boolean;
  page: number;
  total: number;
  error: string;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onViewInvoice: (invoice: PaymentInvoice) => void;
  onRetryPayment?: (invoice: PaymentInvoice) => void;
}

export default function HistoryTab({ invoices, loading, onViewInvoice, onRetryPayment, page, total, error, onRetry, onPageChange, currentBrand, storedUser }: HistoryTabProps) {
  const { language } = useLanguage();
  const en = language === 'en';
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const invoiceColumns: ColumnsType<PaymentInvoice> = [
    {
      title: en ? 'Transaction ID' : 'Mã giao dịch',
      dataIndex: 'code',
      key: 'code',
      width: 145,
      render: (code: string) => (
        <span
          title={code}
          style={{
            fontWeight: 700,
            color: '#0F172A',
            fontFamily: 'monospace',
            display: 'inline-block',
            maxWidth: 125,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            verticalAlign: 'middle',
          }}
        >
          {code}
        </span>
      ),
    },
    {
      title: en ? 'Plan' : 'Gói dịch vụ',
      dataIndex: 'planName',
      key: 'planName',
      render: (name: string, record: PaymentInvoice) => (
        <div>
          <div style={{ fontWeight: 600, color: '#1E293B' }}>{name}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>{record.billingPeriod}</div>
        </div>
      ),
    },
    {
      title: en ? 'Date & payment method' : 'Thời gian & Phương thức',
      dataIndex: 'date',
      key: 'date',
      responsive: ['md'],
      render: (date: string, record: PaymentInvoice) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
          <span style={{ color: '#475569', fontSize: 12.5 }}>{date}</span>
          <Tag color="geekblue" style={{ borderRadius: 6, fontWeight: 500, margin: 0 }}>
            {record.method}
          </Tag>
        </div>
      ),
    },
    {
      title: en ? 'Amount' : 'Số tiền',
      dataIndex: 'amount',
      key: 'amount',
      render: (amount: number) => (
        <span style={{ fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap' }}>
          {formatVND(amount, en)}
        </span>
      ),
    },
    {
      title: en ? 'Status' : 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status: string, record: PaymentInvoice) => (
        <Tag
          color={status === 'success' ? 'success' : status === 'pending' ? 'warning' : 'error'}
          style={{ borderRadius: 999, padding: '2px 10px', fontWeight: 600, margin: 0, whiteSpace: 'nowrap' }}
        >
          {record.statusText}
        </Tag>
      ),
    },
    {
      title: en ? 'Actions' : 'Thao tác',
      key: 'actions',
      align: 'right',
      render: (_, record: PaymentInvoice) => {
        // Retry a pending payment.
        if (record.status === 'pending') {
          return (
            <Button
              size="small"
              type="primary"
              style={{ background: '#7C3AED', fontSize: 12, borderRadius: 6, fontWeight: 600 }}
              onClick={() => onRetryPayment?.(record)}
            >
              {en ? 'Pay again' : 'Thanh toán lại'}
            </Button>
          );
        }

        // Only successful payments have receipts.
        if (record.status !== 'success') {
          return <span style={{ color: '#94A3B8', fontSize: 13 }}>—</span>;
        }

        return (
          <Space size={8}>
            <Button
              size="small"
              icon={<FileTextOutlined />}
              onClick={() => onViewInvoice(record)}
            >
              {en ? 'View receipt' : 'Xem biên lai'}
            </Button>
            <Button
              size="small"
              type="text"
              icon={<DownloadOutlined />}
              title={en ? 'Download PDF receipt' : 'Tải biên lai PDF'}
              aria-label={en ? 'Download PDF receipt' : 'Tải biên lai PDF'}
              loading={downloadingId === record.id}
              disabled={downloadingId !== null}
              onClick={async () => {
                setDownloadingId(record.id);
                try {
                  await downloadReceipt(record, { currentBrand, storedUser, language });
                } catch (err) {
                  console.error('Could not download PDF receipt:', err);
                  message.error(en ? 'Could not download the PDF receipt. Please try again.' : 'Không thể tải biên lai PDF. Vui lòng thử lại.');
                } finally {
                  setDownloadingId(null);
                }
              }}
            />
          </Space>
        );
      },
    },
  ];

  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ marginBottom: 16 }}>
        <Text type="secondary" style={{ fontSize: 13 }}>
          {en ? 'Payment history comes from the server and includes pending and failed transactions.' : 'Lịch sử giao dịch được lấy từ máy chủ, gồm cả thanh toán đang chờ và thất bại.'}
        </Text>
      </div>

      {error && <Alert type="error" showIcon title={error} action={<Button onClick={onRetry}>{en ? 'Retry' : 'Thử lại'}</Button>} style={{ marginBottom: 16 }} />}
      <Table
        columns={invoiceColumns}
        dataSource={invoices}
        rowKey="id"
        loading={loading}
        pagination={{ current: page + 1, pageSize: 10, total, showSizeChanger: false, onChange: value => onPageChange(value - 1) }}
        className="styled-table"
        locale={{
          emptyText: (
            <div style={{ padding: '32px 0', textAlign: 'center', color: '#64748B' }}>
              <HistoryOutlined style={{ fontSize: 32, color: '#CBD5E1', marginBottom: 8 }} />
              <div style={{ fontWeight: 600, color: '#334155' }}>{en ? 'No payment transactions yet' : 'Chưa có giao dịch thanh toán nào phát sinh'}</div>
              <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 4 }}>
                {en ? 'PayOS and VNPay transactions will appear here after checkout.' : 'Các giao dịch qua PayOS và VNPay sẽ hiển thị tại đây sau khi tạo thanh toán.'}
              </div>
            </div>
          ),
        }}
      />
    </div>
  );
}
