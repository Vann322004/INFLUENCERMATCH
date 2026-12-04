import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Input, Space } from 'antd';
import { contractService as api } from '../../services/api/contractService';
import { getErrorMessage } from '../../services/apiClient';

export default function GuestContractSignPage() {
  const [token]=useState(()=>new URLSearchParams(location.hash.slice(1)).get('token') ?? '');
  const [meta,setMeta]=useState<Awaited<ReturnType<typeof api.preview>>>();
  const [session,setSession]=useState(''),[code,setCode]=useState(''),[pdf,setPdf]=useState('');
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
  const key=useRef(crypto.randomUUID());
  useEffect(()=>{let active=true; if(!token){setError('Liên kết ký không hợp lệ.');return;}
    api.preview(token).then(result=>{if(active)setMeta(result);}).catch(e=>{if(active)setError(getErrorMessage(e));});
    return ()=>{active=false;};},[token]);
  useEffect(()=>()=>{if(pdf)URL.revokeObjectURL(pdf);},[pdf]);
  async function run(action:()=>Promise<void>){setBusy(true);setError('');setNotice('');try{await action();}catch(e){setError(getErrorMessage(e));}finally{setBusy(false);}}
  return <main style={{maxWidth:760,margin:'32px auto',padding:16}}><Card title="Ký hợp đồng qua email">
    <Space orientation="vertical" style={{width:'100%'}}>
      {error && <Alert type="error" title={error}/>} {notice && <Alert type="success" title={notice}/>}
      {done ? <Alert type="success" title="Đã ghi nhận chữ ký của bạn."/> : meta && <>
        <strong>{meta.campaign}</strong><div>Thương hiệu: {meta.brand}</div><div>Email nhận OTP: {meta.contact}</div>
        <Alert type="warning" title="Email do Brand cung cấp. OTP xác minh quyền truy cập email."/>
        {!session ? <><Button disabled={busy} onClick={()=>void run(async()=>{await api.guestCode(token);setNotice('Đã gửi mã OTP.');})}>Gửi mã OTP</Button>
          <Input aria-label="Mã OTP" value={code} inputMode="numeric" maxLength={6} onChange={e=>setCode(e.target.value)}/>
          <Button disabled={busy || !/^\d{6}$/.test(code)} onClick={()=>void run(async()=>{const s=await api.verify(token,code);
            setSession(s);setCode('');setPdf(URL.createObjectURL(await api.guestFile(s)));})}>Xác thực email để đọc PDF</Button></> :
          <><Button type="primary" disabled={busy || !pdf} onClick={()=>void run(async()=>{await api.guestSign(session,meta.expectedVersion,key.current);
              setDone(true);setPdf('');setSession('');})}>Tôi đã đọc và xác nhận ký</Button>
{pdf ? <><iframe title="Hợp đồng cần ký" src={pdf} style={{width:'100%',height:'55vh',border:0}}/>
            <a href={pdf} download="hop-dong.pdf">Tải hợp đồng</a></> : <Button disabled={busy} onClick={()=>void run(async()=>setPdf(URL.createObjectURL(await api.guestFile(session))))}>Tải lại PDF</Button>}

            <Button disabled={busy} onClick={()=>{setSession('');setPdf('');}}>Xác thực lại email</Button></>}
      </>}
    </Space></Card></main>;
}
