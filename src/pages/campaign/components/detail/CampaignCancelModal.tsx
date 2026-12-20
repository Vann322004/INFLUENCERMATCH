import React from 'react';
import { Modal } from 'antd';
import { useTranslation } from 'react-i18next';

interface CampaignCancelModalProps {
  isOpen: boolean;
  campaignTitle: string;
  cancelReason: string;
  setCancelReason: (reason: string) => void;
  onConfirmCancel: () => void;
  onClose: () => void;
}

export const CampaignCancelModal: React.FC<CampaignCancelModalProps> = ({
  isOpen,
  campaignTitle,
  onConfirmCancel,
  onClose,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  return (
    <Modal
      title={<span style={{ fontWeight: 700, color: '#EF4444' }}>{isEn ? 'Archive campaign' : 'Lưu trữ chiến dịch'}</span>}
      open={isOpen}
      onOk={onConfirmCancel}
      onCancel={onClose}
      okText={isEn ? 'Archive' : 'Lưu trữ'}
      cancelText={isEn ? 'Close' : 'Đóng'}
      okButtonProps={{ danger: true }}
    >
      <div style={{ padding: '8px 0' }}>
        <p style={{ color: '#475569', fontSize: 13 }}>
          {isEn ? (
            <>Are you sure you want to archive campaign <strong>{campaignTitle}</strong>? The system will check eligibility before proceeding.</>
          ) : (
            <>Bạn có chắc chắn muốn lưu trữ chiến dịch <strong>{campaignTitle}</strong>? Hệ thống sẽ kiểm tra điều kiện trước khi thực hiện.</>
          )}
        </p>
      </div>
    </Modal>
  );
};
