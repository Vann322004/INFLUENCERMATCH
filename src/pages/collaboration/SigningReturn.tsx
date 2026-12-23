import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Result, Spin } from 'antd';
import apiClient from '../../services/apiClient';
import { workflowLocale } from '../../i18n/workflow';

export default function SigningReturn() {
  const { attempt } = useParams();
  const en = workflowLocale().startsWith('en');
  const [state, setState] = useState<'checking'|'signed'|'manual'>('checking');
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let tries = 0;
    async function check() {
      try {
        const context = JSON.parse(sessionStorage.getItem('signing-return') || 'null');
        if (!context || !attempt || context.attempt !== attempt ||
            typeof context.brand !== 'boolean' || !/^[a-f0-9-]{36}$/i.test(context.id) ||
            new URLSearchParams(location.search).get('status') === 'declined') {
          setState('manual');
          return;
        }
        const { data } = await apiClient.post('/collaborations/' + context.id + '/econtract/refresh');
        if (stopped) return;
        const current = data.data;
        if (current?.attemptId !== attempt || !['SIGNING','COMPLETED'].includes(current.state)) {
          setState('manual');
          return;
        }
        if (context.brand ? current.brandSigned : current.creatorSigned) {
          setState('signed');
          sessionStorage.removeItem('signing-return');
          if (typeof BroadcastChannel === 'function') {
            const channel = new BroadcastChannel('contract-return');
            channel.postMessage(context);
            channel.close();
          }
          window.close();
          return;
        }
      } catch { /* Allow temporary sync failures. */ }
      if (stopped) return;
      if (++tries < 6) timer = window.setTimeout(check, 3000);
      else setState('manual');
    }
    void check();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [attempt]);
  return <main style={{maxWidth:540,margin:'10vh auto'}}>
    <Result status={state === 'signed' ? 'success' : 'info'}
      icon={state === 'checking' ? <Spin size="large" /> : undefined}
      title={state === 'checking' ? (en ? 'Checking signature…' : 'Đang kiểm tra chữ ký…')
        : state === 'signed' ? (en ? 'Signed successfully' : 'Ký thành công')
        : (en ? 'Check your contract' : 'Kiểm tra trạng thái hợp đồng')}
      subTitle={state === 'signed'
        ? (en ? 'Close this tab and return to InfluencerMatch to verify your OTP.' : 'Bạn có thể đóng tab này và quay lại InfluencerMatch để xác thực OTP.')
        : state === 'manual' ? (en ? 'Return to InfluencerMatch to check the latest status.' : 'Hãy quay lại InfluencerMatch để xem trạng thái mới nhất.') : undefined} />
  </main>;
}
