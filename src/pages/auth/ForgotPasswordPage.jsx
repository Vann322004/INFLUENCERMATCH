import React, { useRef, useState } from 'react';
import { Alert, Form, Input, Button, Typography } from 'antd';
import { ArrowLeftOutlined, MailOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';
import { authService } from '../../services/api/authService';

const { Title, Text } = Typography;

export default function ForgotPasswordPage() {
  const { t } = useTranslation(['auth', 'validation']);
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const pending = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function onFinish({ email }) {
    if (pending.current) return;
    pending.current = true;
    const normalizedEmail = email.trim().toLowerCase();
    setSubmitting(true);
    setError('');
    try {
      await authService.requestPasswordReset(normalizedEmail);
      navigate(ROUTES.AUTH.RESET_PASSWORD, {
        state: { email: normalizedEmail, resendAt: Date.now() + 60_000 },
      });
    } catch {
      setError(t('auth:forgot.error'));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="al-recovery-form">
      <div className="card-title-group">
        <Title level={3}>{t('auth:forgot.title')}</Title>
        <Text type="secondary">{t('auth:forgot.subtitle')}</Text>
      </div>

      <Form
        form={form}
        onFinish={onFinish}
        name="forgot_form"
        layout="vertical"
        requiredMark={false}
        size="large"
      >
        <Form.Item
          name="email"
          label={t('auth:forgot.emailLabel')}
          rules={[
            { required: true, message: t('validation:emailRequired') },
            { type: 'email', transform: (value) => value?.trim(), message: t('validation:emailInvalid') },
          ]}
        >
          <Input
            maxLength={255}
            prefix={<MailOutlined />}
            placeholder={t('auth:forgot.emailPlaceholder')}
            autoComplete="email"
          />
        </Form.Item>

        <Form.Item className="al-recovery-submit">
          <Button
            type="primary"
            htmlType="submit"
            block
            size="large"
            loading={submitting}
          >
            {t('auth:forgot.submit')}
          </Button>
        </Form.Item>
      </Form>

      {error && <Alert className="al-recovery-note" type="error" showIcon title={error} />}

      <div className="card-footer-text">
        <Link to={ROUTES.AUTH.LOGIN}>
          <ArrowLeftOutlined aria-hidden="true" /> {t('auth:forgot.backToLogin')}
        </Link>
      </div>
    </div>
  );
}
