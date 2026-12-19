import { FileTextOutlined, ReloadOutlined, InstagramOutlined, FacebookFilled, TikTokOutlined, MailOutlined, SafetyCertificateOutlined, SendOutlined } from '@ant-design/icons';
import './CooperationInvitationPage.css';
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
  const resource = useAsyncResource(query, valid, 'Chưa tải được lời mời. Hãy thử mở lại liên kết nhãn hàng đã gửi.');
  const user = getStoredUser();
  const creator = String(user?.role).toUpperCase() === 'CREATOR';
  const contextQuery = useCallback(() => dealService.invitationContext(token), [token, session]);
  const context = useAsyncResource(contextQuery, valid && creator && !!resource.data, 'Chưa kiểm tra được quyền xem lời mời. Hãy thử lại.');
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
  const preview = valid && resource.status === 'success' ? resource.data : null;
  return <main className="invite-site">
    <header>
      <a href="/"><SendOutlined /> InfluencerMatch</a>
      {!user && preview && <Button type="text" onClick={() => void login()}>Đăng nhập</Button>}
    </header>
    <div className="invite-layout">
      <article>
        <div className="invite-banner">
          <span><MailOutlined /> {preview?.kind === 'CONNECT_REQUEST' ? 'Lời mời kết nối từ Thương hiệu' : 'Lời mời hợp tác'}</span>
          <h1>{preview?.campaignName || 'Lời mời hợp tác'}</h1>
          {preview && <p>Được gửi bởi <strong>{preview.brandName}</strong></p>}
          {preview?.kind === 'CONNECT_REQUEST' && preview.message && (
            <p style={{ marginTop: 8 }}>{preview.message}</p>
          )}
        </div>
        {preview && <section className="invite-guide">
          <h2>Các bước hợp tác</h2>
          <ol>
            <li><strong>Đăng nhập</strong>Dùng tài khoản nhà sáng tạo của bạn.</li>
            <li><strong>Kiểm tra kênh</strong>Xác minh kênh được mời nếu chưa liên kết.</li>
            {preview?.kind === 'CONNECT_REQUEST' ? <li><strong>Phản hồi kết nối</strong>Quan tâm hoặc từ chối. Bạn chưa cam kết hợp tác.</li> : <li><strong>Xem đề xuất</strong>Xem phí, KPI và ấn phẩm trước khi phản hồi.</li>}
          </ol>
        </section>}
      </article>
      <section className="invite-actions">
        <h2>{preview ? 'Phản hồi lời mời' : 'Thông tin lời mời'}</h2>
      {valid && resource.status === 'success' && !resource.data && <Alert type="warning" showIcon title={budgetExpirationMessage}
        description="Hãy liên hệ nhãn hàng nếu bạn vẫn muốn hợp tác." />}
      {!valid ? <Alert type="warning" title="Đường dẫn lời mời không hợp lệ. Hãy mở lại liên kết nhãn hàng đã gửi." /> : resource.status === 'loading' ? <Skeleton active /> : resource.status === 'error' ? <Alert type="warning" title="Không mở được lời mời" description={resource.error} action={<Button onClick={() => void resource.reload()}>Thử lại</Button>} /> : resource.data && <>
        {preview && Number.isFinite(Date.parse(preview.expiresAt)) && <p>Hạn phản hồi · {new Date(preview.expiresAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })} (giờ Việt Nam)</p>}
        {error && <Alert showIcon type="error" title={error} />}
        {!creator ? <>
          <p>Đăng nhập tài khoản nhà sáng tạo để xem và phản hồi lời mời.</p>
          <div className="invite-login"><Button size="large" type="primary" onClick={() => void login()}>{user ? 'Đăng nhập tài khoản nhà sáng tạo' : 'Đăng nhập để xem lời mời'}</Button>{!user && <Button onClick={() => setRegister(value => !value)}>Tạo tài khoản nhà sáng tạo</Button>}</div>
          {register && !user && <Form layout="vertical" onFinish={requestRegistration}>
            <Form.Item name="email" label="Email nhận lời mời" rules={[{ required: true, type: 'email', message: 'Nhập email hợp lệ.' }]}><Input autoComplete="email" maxLength={255} /></Form.Item>
            {sent && <Alert type="info" title={sent === 'EMAIL_SUBMITTED' ? 'Đã gửi email hướng dẫn' : 'Đã tiếp nhận yêu cầu, chưa xác nhận gửi email'} description={sent === 'EMAIL_SUBMITTED'
              ? 'Kiểm tra Hộp thư đến và Spam. Email sẽ hướng dẫn đăng ký hoặc tiếp tục bằng tài khoản hiện có. Chưa xác nhận thư đã đến hộp thư của bạn.'
              : 'Chưa có kết quả gửi cụ thể từ máy chủ. Nếu đã có tài khoản, hãy đăng nhập hoặc dùng Quên mật khẩu. Không nhận được thư? Liên hệ influencermatch.sep491@gmail.com.'} />}
            <Button htmlType="submit" loading={busy} disabled={cooldown > 0}>{cooldown ? `Gửi lại sau ${cooldown}s` : 'Gửi liên kết đăng ký'}</Button>
          </Form>}
        </> : context.status === 'loading' ? <Skeleton active /> : context.status === 'error' ? <Alert type="warning" title="Chưa kiểm tra được quyền truy cập" description={context.error} action={<Button onClick={() => void context.reload()}>Thử lại</Button>} /> : context.data?.status === 'READY' ? <>
          <Alert type="success" showIcon title="Kênh đã được xác minh" description={preview?.kind === 'CONNECT_REQUEST' ? 'Bạn có thể chọn quan tâm hoặc từ chối. Kết nối chưa tạo cam kết ngân sách.' : 'Xem đề xuất trước khi quyết định đồng ý, từ chối hoặc đề xuất thay đổi.'} />
          <Button type="primary" size="large" loading={busy} onClick={() => void proceed()}>{preview?.kind === 'CONNECT_REQUEST' ? 'Phản hồi kết nối' : 'Xem đề xuất hợp tác'}</Button>
        </> : context.data?.status === 'NEEDS_CHANNEL_VERIFICATION' ? <>
          <Alert type="info" showIcon icon={<SafetyCertificateOutlined />} title="Xác minh quyền quản lý kênh" description="Bạn cần liên kết đúng kênh được mời trước khi xem và phản hồi lời mời." />
          {manualSubmitted && (
            <Alert
              type="success"
              showIcon
              title="Đã gửi yêu cầu xác minh thủ công"
              description="Yêu cầu đang chờ quản lý dữ liệu phê duyệt. Sau khi được duyệt, hãy nhấn 'Tôi đã xác minh kênh' để mở lời mời."
            />
          )}
          {channelOAuthResult === 'MANUAL_RESOLUTION' && !manualSubmitted && (
            <Alert
              type="warning"
              showIcon
              title="TikTok đã cấp quyền, nhưng chưa xác định được kênh được mời."
              description="Tài khoản TikTok vừa cấp quyền không khớp với kênh được mời hoặc quyền quản lý kênh chưa được cập nhật. Bạn có thể gửi bằng chứng thủ công ngay bên dưới để quản lý dữ liệu duyệt."
            />
          )}
          {context.data.channels?.map(channel => {
            const cleanUsername = channel.username ? `@${channel.username.replace(/^@+/, '')}` : channel.creatorId;
            return (
              <div
                key={channel.creatorId}
                className="invite-channel"
              >
                <strong>{channel.platform === 'TIKTOK' ? <TikTokOutlined /> : channel.platform === 'INSTAGRAM' ? <InstagramOutlined /> : channel.platform === 'FACEBOOK' ? <FacebookFilled /> : null} {channel.platform} · {cleanUsername}</strong>
                  <Button type="primary" icon={<SafetyCertificateOutlined />} onClick={() => {
                    rememberCooperation(token);
                    rememberCooperationTarget(channel);
                    navigate('/creator/social-accounts');
                  }}>Xác minh qua nền tảng</Button>
                  <Button icon={<FileTextOutlined />} onClick={() => setManualChannel(channel)}>Gửi bằng chứng thủ công</Button>
              </div>
            );
          })}
          <Button className="invite-recheck" icon={<ReloadOutlined />} onClick={() => void context.reload()}>Tôi đã xác minh kênh</Button>
        </> : <Alert type="warning" title={context.data?.status === 'ACCOUNT_MISMATCH' ? 'Tài khoản chưa khớp người nhận lời mời' : 'Kênh đang thuộc hồ sơ khác'} description="Dùng đúng tài khoản nhà sáng tạo đang quản lý kênh hoặc liên hệ thương hiệu để kiểm tra." action={<Button onClick={() => void login()}>Đổi tài khoản</Button>} />}
        <small><SafetyCertificateOutlined /> Mở lời mời và tạo tài khoản không tự liên kết kênh hoặc xác nhận hợp tác.</small>
      </>}
      <Button type="link" className="invite-later" onClick={() => { forgetCooperation(); navigate(creator ? '/creator/dashboard' : '/'); }}>Để sau</Button>
      </section>
    </div>
    <footer>
      <span>© InfluencerMatch</span>
      <a href="/terms-of-service">Điều khoản sử dụng</a>
      <a href="/privacy-policy">Chính sách bảo mật</a>
    </footer>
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
