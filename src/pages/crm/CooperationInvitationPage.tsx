import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Button, Form, Input, Skeleton, Space } from 'antd';
import { isAxiosError } from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';
import { getAuthSessionId, getStoredUser, subscribeAuthSession } from '../../services/authSession';
import { budgetExpirationMessage, dealService } from '../../services/api/dealService';
import { authService } from '../../services/api/authService';
import { getErrorMessage } from '../../services/apiClient';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { forgetCooperation, pendingCooperation, rememberCooperation, rememberCooperationTarget, validCooperationToken, type CooperationTarget } from '../../services/cooperationContinuation';
import ManualChannelClaim from '../creator/portal/ManualChannelClaim';
import './CampaignOutreachPage.css';

export default function CooperationInvitationPage() {
  const location = useLocation(), navigate = useNavigate();
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const incoming = new URLSearchParams(location.search).get('token');
  // An explicitly invalid link must never fall back to a previously opened invitation.
  const token = incoming !== null ? incoming : pendingCooperation() ?? '';
  const valid = validCooperationToken(token);
  useLayoutEffect(() => {
    if (incoming === null || !validCooperationToken(incoming)) return;
    rememberCooperation(incoming);
    const params = new URLSearchParams(location.search);
    params.delete('token');
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
  }, [incoming, location.pathname, location.search, location.hash, navigate]);
  const query = useCallback(async () => {
    try { return await dealService.preview(token); }
    catch (error) {
      if (isAxiosError(error) && error.response?.data?.code === 'INVITATION_BUDGET_EXPIRED') return null;
      throw error;
    }
  }, [token]);
  const resource = useAsyncResource(query, valid);
  const user = getStoredUser();
  const creator = String(user?.role).toUpperCase() === 'CREATOR';
  const contextQuery = useCallback(() => dealService.invitationContext(token), [token, session]);
  const context = useAsyncResource(contextQuery, valid && creator && !!resource.data);
  const channelOAuthResult = location.state?.channelOAuthResult;
  const [register, setRegister] = useState(false), [sent, setSent] = useState<'EMAIL_SUBMITTED' | 'UNKNOWN' | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [manualChannel, setManualChannel] = useState<CooperationTarget | null>(null);
  const [manualSubmitted, setManualSubmitted] = useState(false);
  const lock = useRef(false);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const login = async () => {
    rememberCooperation(token);
    if (user) await authService.logout();
    navigate('/login', { state: { cooperationToken: token } });
  };
  const requestRegistration = async ({ email }: { email: string }) => {
    if (lock.current || cooldown > 0) return;
    lock.current = true; setBusy(true); setError(''); setSent(null);
    try {
      const result = await dealService.requestCreatorRegistration(token, email.trim());
      if (result.status === 'RECIPIENT_EMAIL_MISMATCH') {
        setError('Email không khớp người nhận lời mời. Kiểm tra lại địa chỉ nhận thư hoặc liên hệ thương hiệu. Chưa gửi email đăng ký.');
        return;
      }
      rememberCooperation(token); setSent(result.status);
      setCooldown(Number.isFinite(result.retryAfterSeconds) ? Math.max(1, Math.ceil(result.retryAfterSeconds!)) : 60);
    } catch (e) {
      const problem = isAxiosError(e) ? e.response?.data : null;
      if (problem?.code === 'EMAIL_OTP_RATE_LIMITED' || isAxiosError(e) && e.response?.status === 429) {
        const wait = Number(problem?.retryAfterSeconds);
        setCooldown(Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : 60);
        setError('Bạn vừa yêu cầu gửi email. Vui lòng chờ hết thời gian bên dưới rồi thử lại.');
      } else if (problem?.code === 'EMAIL_DELIVERY_UNAVAILABLE') {
        setError('Chưa gửi được email. Dịch vụ gửi thư đang gặp sự cố; vui lòng thử lại sau hoặc liên hệ hỗ trợ.');
      } else setError(getErrorMessage(e, 'Chưa xác nhận gửi được email. Vui lòng thử lại sau.'));
    }
    finally { lock.current = false; setBusy(false); }
  };
  const proceed = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const result = await dealService.continueInvitation(token);
      if (getAuthSessionId() !== session) return;
      forgetCooperation();
      navigate('/creator/bookings', { state: { cooperationDealId: result.dealId } });
    } catch (e) { setError(getErrorMessage(e, 'Chưa thể mở đề xuất. Kiểm tra quyền quản lý kênh hoặc liên hệ thương hiệu.')); }
    finally { lock.current = false; setBusy(false); }
  };
  return <main style={{ minHeight: '100dvh', padding: '40px 16px', background: '#F8F7FC', boxSizing: 'border-box' }}>
    <section
      className="contact-panel"
      style={{
        maxWidth: 640,
        margin: '0 auto',
        display: 'grid',
        gap: 16,
        background: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: 16,
        padding: 28,
        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
      }}
    >
      <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: '#0F172A' }}>
        {resource.data?.kind === 'CONNECT_REQUEST' ? 'Lời mời kết nối từ Thương hiệu' : 'Lời mời hợp tác'}
      </h1>
      {valid && resource.status === 'success' && !resource.data && <Alert type="warning" showIcon title={budgetExpirationMessage}
        description="Liên hệ thương hiệu nếu bạn cần một lời mời mới." />}
      {!valid ? <Alert type="warning" title="Đường dẫn lời mời không hợp lệ." /> : resource.status === 'loading' ? <Skeleton active /> : resource.status === 'error' ? <Alert type="warning" title="Không mở được lời mời" description="Lời mời có thể đã hết hạn, được thay thế hoặc kết thúc. Liên hệ thương hiệu để được hỗ trợ." action={<Button onClick={() => void resource.reload()}>Thử lại</Button>} /> : resource.data && <>
        <div style={{ padding: '12px 14px', borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
          <strong style={{ color: '#0F172A', fontSize: 15 }}>{resource.data.brandName}</strong>
          <p style={{ margin: '4px 0 0', color: '#475569' }}>{resource.data.campaignName}</p>
          {resource.data.kind === 'CONNECT_REQUEST' && resource.data.message && (
            <p style={{ margin: '6px 0 0', color: '#334155', fontSize: 13 }}>{resource.data.message}</p>
          )}
        </div>
        {error && <Alert showIcon type="error" title={error} />}
        {!creator ? <>
          <p style={{ margin: 0, color: '#334155' }}>Đăng nhập tài khoản Creator để xem và phản hồi đề xuất.</p>
          <Space wrap><Button type="primary" onClick={() => void login()}>{user ? 'Đăng nhập tài khoản Creator' : 'Đăng nhập'}</Button>{!user && <Button onClick={() => setRegister(value => !value)}>Tạo tài khoản Creator</Button>}</Space>
          {register && !user && <Form layout="vertical" onFinish={requestRegistration}>
            <Form.Item name="email" label="Email nhận lời mời" rules={[{ required: true, type: 'email', message: 'Nhập email hợp lệ.' }]}><Input autoComplete="email" maxLength={255} /></Form.Item>
            {sent && <Alert type="info" title={sent === 'EMAIL_SUBMITTED' ? 'Đã gửi email hướng dẫn' : 'Đã tiếp nhận yêu cầu, chưa xác nhận gửi email'} description={sent === 'EMAIL_SUBMITTED'
              ? 'Kiểm tra Hộp thư đến và Spam. Email sẽ hướng dẫn đăng ký hoặc tiếp tục bằng tài khoản hiện có. Chưa xác nhận thư đã đến hộp thư của bạn.'
              : 'Chưa có kết quả gửi cụ thể từ máy chủ. Nếu đã có tài khoản, hãy đăng nhập hoặc dùng Quên mật khẩu. Không nhận được thư? Liên hệ influencermatch.sep491@gmail.com.'} />}
            <Button htmlType="submit" loading={busy} disabled={cooldown > 0}>{cooldown ? `Gửi lại sau ${cooldown}s` : 'Gửi liên kết đăng ký'}</Button>
          </Form>}
        </> : context.status === 'loading' ? <Skeleton active /> : context.status === 'error' ? <Alert type="warning" title="Chưa kiểm tra được quyền truy cập" description={context.error} action={<Button onClick={() => void context.reload()}>Thử lại</Button>} /> : context.data?.status === 'READY' ? <>
          <Alert type="success" showIcon title="Kênh đã được xác minh" description="Kênh đã liên kết với tài khoản của bạn. Xem đề xuất trước khi quyết định đồng ý, từ chối hoặc đề xuất thay đổi." />
          <Button type="primary" size="large" loading={busy} onClick={() => void proceed()}>Xem đề xuất hợp tác</Button>
        </> : context.data?.status === 'NEEDS_CHANNEL_VERIFICATION' ? <>
          <Alert type="info" showIcon title="Xác minh quyền quản lý kênh" description="Bạn cần liên kết đúng kênh được mời trước khi xem và phản hồi đề xuất." />
          {manualSubmitted && (
            <Alert
              type="success"
              showIcon
              title="Đã gửi yêu cầu xác minh thủ công"
              description="Yêu cầu đang chờ Data Manager phê duyệt. Sau khi được duyệt, hãy nhấn 'Tôi đã xác minh kênh' để mở đề xuất hợp tác."
            />
          )}
          {channelOAuthResult === 'MANUAL_RESOLUTION' && !manualSubmitted && (
            <Alert
              type="warning"
              showIcon
              title="TikTok đã cấp quyền, nhưng chưa xác định được kênh được mời."
              description="Tài khoản TikTok vừa cấp quyền không khớp với kênh được mời hoặc chưa có thay đổi ownership. Bạn có thể gửi bằng chứng thủ công ngay bên dưới để Data Manager duyệt."
            />
          )}
          {context.data.channels?.map(channel => {
            const cleanUsername = channel.username ? `@${channel.username.replace(/^@+/, '')}` : channel.creatorId;
            return (
              <div
                key={channel.creatorId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '1px solid #E2E8F0',
                  background: '#F8FAFC',
                }}
              >
                <strong style={{ color: '#0F172A' }}>{channel.platform} · {cleanUsername}</strong>
                <Space wrap size={8}>
                  <Button onClick={() => setManualChannel(channel)}>
                    Gửi bằng chứng thủ công
                  </Button>
                  <Button type="primary" onClick={() => {
                    rememberCooperation(token);
                    rememberCooperationTarget(channel);
                    navigate('/creator/social-accounts');
                  }}>Xác minh qua nền tảng</Button>
                </Space>
              </div>
            );
          })}
          <Button onClick={() => void context.reload()}>Tôi đã xác minh kênh</Button>
        </> : <Alert type="warning" title={context.data?.status === 'ACCOUNT_MISMATCH' ? 'Tài khoản chưa khớp người nhận lời mời' : 'Kênh đang thuộc hồ sơ khác'} description="Dùng đúng tài khoản Creator quản lý kênh hoặc liên hệ thương hiệu để kiểm tra." action={<Button onClick={() => void login()}>Đổi tài khoản</Button>} />}
        <small style={{ color: '#64748B' }}>Mở lời mời và tạo tài khoản không tự liên kết kênh hoặc xác nhận hợp tác.</small>
      </>}
      <Button type="text" onClick={() => { forgetCooperation(); navigate(creator ? '/creator/dashboard' : '/'); }}>Để sau</Button>
    </section>
    {manualChannel && (
      <ManualChannelClaim
        key={manualChannel.creatorId}
        initialPlatform={manualChannel.platform}
        initialQuery={manualChannel.username.replace(/^@+/, '')}
        invitation={{ token, target: manualChannel }}
        onClose={() => setManualChannel(null)}
        onSubmitted={() => {
          setManualChannel(null);
          setManualSubmitted(true);
        }}
      />
    )}
  </main>;
}
