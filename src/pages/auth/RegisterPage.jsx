import React, { useState } from 'react';
import { Form, Input, Button, Checkbox, Row, Col, message } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';
import { authService } from '../../services/api/authService';
import { getErrorMessage } from '../../services/apiClient';
import './RegisterPage.css';

export default function RegisterPage() {
  const { t } = useTranslation(['auth', 'validation']);
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const pendingPasswordRef = React.useRef('');

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timeout = setTimeout(() => setResendCooldown(value => value - 1), 1000);
    return () => clearTimeout(timeout);
  }, [resendCooldown]);

  const onFinish = async (values) => {
    if (loading) return;
    setLoading(true);
    try {
      const policies = await authService.getPolicies();
      await authService.register({
        fullName: values.fullName?.trim(),
        email: values.email?.trim(),
        phoneNumber: values.phone?.trim(),
        password: values.password,
        policyAcceptance: {
          acceptedTerms: values.agreement === true,
          acceptedPrivacy: values.agreement === true,
          termsVersion: policies.termsVersion,
          privacyVersion: policies.privacyVersion,
        },
      });

      pendingPasswordRef.current = values.password || '';
      setVerificationEmail(values.email.trim());
      setResendCooldown(60);
      message.success('Đã tạo tài khoản. Vui lòng nhập mã xác minh được gửi đến email.');
    } catch (error) {
      message.error(getErrorMessage(error, 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.'));
    } finally {
      setLoading(false);
    }
  };

  const verifyEmail = async ({ otp }) => {
    if (loading) return;
    setLoading(true);
    try {
      await authService.verifyEmail(verificationEmail, otp);
      const savedPassword = pendingPasswordRef.current;
      pendingPasswordRef.current = '';
      if (savedPassword) {
        try {
          const loginData = await authService.login({
            email: verificationEmail,
            password: savedPassword,
          });
          const user = loginData?.user;
          if (user?.role === 'BRAND') {
            const target = user.onboardingStatus === 'COMPLETED' ? (ROUTES.DASHBOARD || '/dashboard') : '/brand-onboarding';
            message.success('Xác minh email thành công! Đang chuyển đến thiết lập hồ sơ thương hiệu.');
            navigate(target, { replace: true });
            return;
          }
          message.success('Xác minh email thành công!');
          navigate(ROUTES.DASHBOARD || '/dashboard', { replace: true });
          return;
        } catch {
          // Fallback to login page if auto-login fails
        }
      }
      message.success('Xác minh email thành công! Bạn có thể đăng nhập.');
      navigate(ROUTES.AUTH.LOGIN || '/login');
    } catch (error) {
      message.error(getErrorMessage(error, 'Không xác minh được email. Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  };

  const resendVerification = async () => {
    if (loading || resendCooldown > 0) return;
    setLoading(true);
    try {
      await authService.resendVerification(verificationEmail);
      setResendCooldown(60);
      message.success('Yêu cầu gửi lại mã đã được tiếp nhận. Vui lòng kiểm tra email.');
    } catch (error) {
      message.error(getErrorMessage(error, 'Không gửi lại được mã xác minh.'));
    } finally {
      setLoading(false);
    }
  };

  if (verificationEmail) {
    return (
      <div className="register-card-inner">
        <div className="register-heading-group">
          <h2 className="register-title">{t('auth:register.verifyTitle')}</h2>
          <p className="register-subtitle">{t('auth:register.verifySubPrefix')} <strong>{verificationEmail}</strong>. {t('auth:register.verifySubSuffix')}</p>
        </div>
        <Form layout="vertical" onFinish={verifyEmail} requiredMark={false}>
          <Form.Item name="otp" label={t('auth:register.otpLabel')} rules={[
            { required: true, message: t('validation:otpRequired') },
            { pattern: /^\d{6}$/, message: t('validation:otpSixDigits') },
          ]}>
            <Input autoComplete="one-time-code" inputMode="numeric" maxLength={6} disabled={loading} className="luxe-input" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading} className="luxe-primary-btn">{t('auth:register.verifyBtn')}</Button>
          <Button type="link" onClick={resendVerification} disabled={loading || resendCooldown > 0}>
            {resendCooldown > 0 ? t('auth:register.resendWait', { seconds: resendCooldown }) : t('auth:register.resendBtn')}
          </Button>
        </Form>
        <div className="register-login-banner">
          <Link to={ROUTES.AUTH.LOGIN || '/login'} className="link">{t('auth:forgot.backToLogin')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="register-card-inner">
      {/* ── Heading ── */}
      <div className="register-heading-group">
        <h2 className="register-title">{t('auth:register.title')}</h2>
        <p className="register-subtitle">{t('auth:register.subtitle')}</p>
      </div>

      <Form
        form={form}
        name="brand_register_form"
        layout="vertical"
        onFinish={onFinish}
        requiredMark={false}
        size="large"
        autoComplete="off"
      >
        <Row gutter={[12, 0]}>
          {/* Họ và tên */}
          <Col span={24}>
            <Form.Item
              name="fullName"
              label={t('auth:register.fullNameLabel')}
              rules={[
                { required: true, message: t('validation:fullNameRequired') },
                { whitespace: true, message: t('validation:fullNameRequired') },
                { max: 150, message: t('validation:fullNameMax') },
              ]}
            >
              <Input
                id="register-fullname"
                placeholder={t('auth:register.fullNamePlaceholder')}
                disabled={loading}
                className="luxe-input"
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={[12, 0]}>
          {/* Email doanh nghiệp */}
          <Col xs={24} sm={12}>
            <Form.Item
              name="email"
              label={t('auth:register.emailLabel')}
              rules={[
                { required: true, message: t('validation:emailRequired') },
                { type: 'email', message: t('validation:emailInvalid') },
              ]}
            >
              <Input
                id="register-email"
                placeholder={t('auth:register.emailPlaceholder')}
                autoComplete="email"
                disabled={loading}
                className="luxe-input"
              />
            </Form.Item>
          </Col>

          {/* Số điện thoại */}
          <Col xs={24} sm={12}>
            <Form.Item
              name="phone"
              label={t('auth:register.phoneLabel')}
              rules={[
                { required: true, message: t('validation:phoneRequired') },
                {
                  pattern: /^(0|\+84)(3[2-9]|5[2689]|7[06-9]|8[1-9]|9[0-9])[0-9]{7}$/,
                  message: t('validation:phoneInvalid'),
                },
              ]}
            >
              <Input
                id="register-phone"
                placeholder={t('auth:register.phonePlaceholder')}
                autoComplete="tel"
                disabled={loading}
                className="luxe-input"
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={[12, 0]}>
          {/* Mật khẩu */}
          <Col xs={24} sm={12}>
            <Form.Item
              name="password"
              label={t('auth:register.passwordLabel')}
              rules={[
                { required: true, message: t('validation:passwordRequired') },
                { min: 8, message: t('validation:passwordMin') },
                {
                  pattern: /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`])/,
                  message: t('validation:passwordStrong'),
                },
              ]}
            >
              <Input.Password
                id="register-password"
                placeholder={t('auth:register.passwordPlaceholder')}
                autoComplete="new-password"
                disabled={loading}
                className="luxe-input"
              />
            </Form.Item>
          </Col>

          {/* Xác nhận mật khẩu */}
          <Col xs={24} sm={12}>
            <Form.Item
              name="confirmPassword"
              label={t('auth:register.confirmLabel')}
              dependencies={['password']}
              rules={[
                { required: true, message: t('validation:confirmRequired') },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('password') === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error(t('validation:passwordMismatch')));
                  },
                }),
              ]}
            >
              <Input.Password
                id="register-confirm-password"
                placeholder={t('auth:register.confirmPlaceholder')}
                autoComplete="new-password"
                disabled={loading}
                className="luxe-input"
              />
            </Form.Item>
          </Col>
        </Row>

        {/* Checkbox đồng ý điều khoản */}
        <Form.Item
          name="agreement"
          valuePropName="checked"
          className="register-checkbox-item"
          rules={[
            {
              validator: (_, value) =>
                value
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('validation:agreementRequired'))),
            },
          ]}
        >
          <Checkbox className="luxe-checkbox">
            {t('auth:register.agreePrefix')}{' '}
            <a href="/terms-of-service" target="_blank" rel="noopener noreferrer" className="register-legal-link">
              {t('auth:register.terms')}
            </a>{' '}
            {t('auth:register.and')}{' '}
            <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="register-legal-link">
              {t('auth:register.privacy')}
            </a>
          </Checkbox>
        </Form.Item>

        {/* Nút Tạo tài khoản */}
        <Form.Item style={{ marginBottom: 0 }}>
          <Button
            type="primary"
            htmlType="submit"
            block
            loading={loading}
            disabled={loading}
            className="luxe-primary-btn"
          >
            <span>{loading ? t('auth:register.submitting') : t('auth:register.submit')}</span>
            {!loading && <ArrowRightOutlined className="btn-arrow-icon" />}
          </Button>
        </Form.Item>
      </Form>

      {/* Footer link quay lại Đăng nhập */}
      <div className="register-login-banner">
        <span className="prompt">{t('auth:register.hasAccount')}</span>
        <Link to={ROUTES.AUTH.LOGIN || '/login'} className="link">
          <span>{t('auth:register.loginNow')}</span>
          <ArrowRightOutlined style={{ fontSize: 11, marginLeft: 4 }} />
        </Link>
      </div>
    </div>
  );
}
