import { SafetyCertificateFilled } from '@ant-design/icons';
import { Alert, Button, Input, Modal } from 'antd';
import { useEffect, useState } from 'react';

export type SignatureState = {
  otpRequired?: boolean;
  brandOtpVerified?: boolean;
  creatorOtpVerified?: boolean;
  otpStatus?: 'PENDING' | 'NOT_SENT' | 'SENDING' | 'LOCKED' | 'EXPIRED' | 'FAILED' | 'EMAIL_CHANGED';
  maskedEmail?: string;
  serverTime?: string;
  otpExpiresAt?: string;
  resendAvailableAt?: string;
  lockedUntil?: string;
  remainingAttempts?: number;
  campaign?: string;
  fee?: string;
};

function countdown(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export default function SignatureOtp({ state, en, busy, close, submit }: {
  state: SignatureState; en: boolean; busy: boolean; close: () => void;
  submit: (code?: string) => Promise<SignatureState>;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.parse(state.serverTime ?? '') || Date.now());
  useEffect(() => {
    const offset = (Date.parse(state.serverTime ?? '') || Date.now()) - Date.now();
    const tick = () => setNow(Date.now() + offset);
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [state.serverTime]);
  const left = (date?: string) => date ? Math.max(0, Math.ceil((Date.parse(date) - now) / 1000)) : 0;
  const expires = left(state.otpExpiresAt);
  const resend = left(state.resendAvailableAt);
  const locked = left(state.lockedUntil);
  const status = state.otpStatus;
  const canEnter = status === 'PENDING' && expires > 0;
  const valid = canEnter && /^[0-9]{6}$/.test(code);
  const issue = status === 'EMAIL_CHANGED'
    ? en ? 'The account email has changed. Review the contract with the brand.' : 'Email đã thay đổi. Hãy liên hệ Thương hiệu để kiểm tra lại hợp đồng.'
    : status === 'FAILED' ? en ? 'Email delivery failed. Please retry.' : 'Không gửi được email. Vui lòng thử lại.'
    : locked ? (en ? 'Too many attempts. Try again in ' : 'Bạn đã nhập sai quá số lần cho phép. Thử lại sau ') + countdown(locked)
    : status === 'EXPIRED' || status === 'LOCKED' || status === 'PENDING' && !expires
      ? en ? 'Code expired. Request a new code.' : 'Mã xác thực đã hết hạn. Vui lòng yêu cầu mã mới.'
      : error;

  async function act(verify: boolean) {
    if (busy || (!verify && resend > 0) || (verify && !valid)) return;
    setError('');
    try {
      const next = await submit(verify ? code : undefined);
      setCode('');
      if (verify && next.otpStatus === 'PENDING') {
        setError(en ? 'Incorrect code. Attempts left: ' + next.remainingAttempts
          : 'Mã xác thực không chính xác. Bạn còn ' + next.remainingAttempts + ' lần thử.');
      }
    } catch {
      setError(en ? 'Unable to confirm. Refresh the contract and retry.' : 'Không thể xác nhận. Hãy tải lại trạng thái hợp đồng và thử lại.');
    }
  }

  return <Modal open centered width={448} zIndex={2300} onCancel={close} footer={null}
    title={<span><SafetyCertificateFilled style={{ color: '#8756ef' }} /> {en ? 'Verify contract signature' : 'Xác nhận chữ ký hợp đồng'}</span>}>
    <form style={{ display:'grid', gap:16, textAlign:'center', paddingTop:12, overflowWrap:'anywhere' }}
      onSubmit={e => { e.preventDefault(); void act(true); }}>
      <div aria-live="polite">
        {canEnter ? en ? 'A 6-digit code was sent to ' : 'Mã xác thực gồm 6 chữ số đã được gửi đến '
          : status === 'SENDING' && expires ? en ? 'Sending code to ' : 'Đang gửi mã đến '
          : en ? 'Verification email: ' : 'Email xác thực: '}
        <strong>{state.maskedEmail}</strong>
      </div>
      <div style={{ padding:14, borderRadius:12, background:'rgba(139,92,246,.1)' }}>
        <strong>{state.campaign}</strong>
        <div>{en ? 'Contract value' : 'Giá trị hợp đồng'} · {state.fee}</div>
      </div>
      <div style={{ minWidth:0 }}>
        <Input.OTP autoFocus disabled={!canEnter || busy} length={6} value={code}
          formatter={v => v.replace(/[^0-9]/g,'')} onInput={digits => {setCode(digits.join(''));setError('');}} />
      </div>
      {issue && <Alert type="error" showIcon title={issue} />}
      {canEnter && <span>{en ? 'Expires in ' : 'Mã hết hạn sau '}{countdown(expires)}</span>}
      <Button type="link" disabled={busy || resend > 0 || status === 'EMAIL_CHANGED'}
        onClick={() => void act(false)}>
        {resend ? (en ? 'Resend in ' : 'Gửi lại mã sau ') + countdown(resend) : en ? 'Request new code' : 'Gửi lại mã'}
      </Button>
      <div style={{display:'flex', justifyContent:'center', gap:10, flexWrap:'wrap'}}>
        <Button onClick={close}>{en ? 'Later' : 'Để sau'}</Button>
        <Button type="primary" htmlType="submit" disabled={!valid} loading={busy}>
          {en ? 'Verify signature' : 'Xác nhận chữ ký'}
        </Button>
      </div>
    </form>
  </Modal>;
}
