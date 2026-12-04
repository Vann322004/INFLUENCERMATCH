import { useEffect, useState } from 'react';
import { Alert, Button, Card, Input, Modal, Select, Space, Tag } from 'antd';
import { contractService as api, type Contract } from '../../services/api/contractService';
import { getErrorMessage } from '../../services/apiClient';

const labels: Record<string,string> = { DRAFT: 'Bản nháp', PENDING_BRAND: 'Chờ Brand ký', PENDING_CREATOR: 'Chờ Creator ký',
  SIGNED: 'Đã ký bằng OTP', EXTERNAL_UPLOADED: 'Brand tải bản ký ngoài' };

export default function ContractSectionCard({ id, brand, completed }: { id: string; brand: boolean; completed: boolean }) {
  const [contract,setContract] = useState<Contract | null>();
  const [open,setOpen] = useState(false), [busy,setBusy] = useState(false), [error,setError] = useState('');
  const [extras,setExtras] = useState(''), [method,setMethod] = useState('PORTAL_OTP'), [email,setEmail] = useState('');
  const [code,setCode] = useState(''), [reason,setReason] = useState(''), [pdf,setPdf] = useState(''), [notice,setNotice] = useState('');
  useEffect(() => { let active=true; api.current(id).then(c=>{if(active){setContract(c);setExtras(c?.extraTerms ?? '');}})
    .catch(e=>{if(active)setError(getErrorMessage(e));}); return ()=>{active=false;}; },[id]);
  useEffect(()=>()=>{if(pdf)URL.revokeObjectURL(pdf);},[pdf]);
  const root=api.root(id), path=root+'/'+contract?.id, version={expectedVersion:contract?.stateVersion};
  const draft=contract?.status==='DRAFT', pending=contract?.status.startsWith('PENDING_');
  const canSign=contract?.status===(brand?'PENDING_BRAND':'PENDING_CREATOR') && (brand || contract?.signingMethod==='PORTAL_OTP');
  async function run(action:()=>Promise<unknown>,message='',reload=true) {
    setBusy(true);setError('');setNotice('');
    try { await action(); if(reload){const c=await api.current(id);setContract(c);setExtras(c?.extraTerms ?? '');setPdf('');setCode('');}setNotice(message); }
    catch(e){setError(getErrorMessage(e));}finally{setBusy(false);}
  }
  const openFile=(certificate=false)=>run(async()=>setPdf(URL.createObjectURL(await api.pdf(certificate?root+'/acceptance-certificate':path+'/file',certificate?'post':'get'))),'',false);
  if(!brand && !contract && !error)return null;
  return <Card size="small" title="Hợp đồng & Biên bản (Tùy chọn)" style={{marginBlock:16}}>
    <Space wrap>{contract && <Tag>{labels[contract.status] ?? contract.status}</Tag>}
      <Button onClick={()=>setOpen(true)}>{canSign?'Xem và ký hợp đồng':'Mở hồ sơ hợp đồng'}</Button></Space>
    {error && !open && <Alert type="error" title={error}/>}
    <Modal title="Hồ sơ hợp đồng" open={open} width={760} footer={null} onCancel={()=>{setOpen(false);setPdf('');setCode('');}}>
      <Space orientation="vertical" style={{width:'100%'}}>
        {error && <Alert type="error" title={error}/>} {notice && <Alert type="success" title={notice}/>}
        {contract && <><strong>Bản {contract.documentVersion} · {labels[contract.status]}</strong>
          <div>Phí đã chốt: {contract.lockedTerms.fee.toLocaleString('vi-VN')} {contract.lockedTerms.currency}</div>
          {contract.lockedTerms.kpi_type && <div>KPI: {contract.lockedTerms.kpi_type} · {contract.lockedTerms.kpi_target}</div>}
          {contract.lockedTerms.deliverables.map((d,i)=><div key={i}>{d.quantity} × {d.contentType} · Hạn {new Date(d.dueAt).toLocaleString('vi-VN')}</div>)}
          <div>{contract.lockedTerms.terms}</div><Button disabled={busy} onClick={()=>void openFile()}>Xem PDF hợp đồng</Button></>}
        {contract?.contactSource==='BRAND_PROVIDED_UNVERIFIED' && <Alert type="warning" title="Email do Brand cung cấp. OTP xác minh quyền truy cập email."/>}
        {brand && (draft || contract===null) ? <><label htmlFor="extra-terms">Điều khoản bổ sung</label>
          <Input.TextArea id="extra-terms" value={extras} maxLength={10000} onChange={e=>setExtras(e.target.value)}/>
          <Button disabled={busy} onClick={()=>void run(()=>contract?api.write(path,{...version,extraTerms:extras},'put'):api.write(root,{extraTerms:extras}))}>
            {draft?'Lưu bản nháp':'Tạo hợp đồng từ đề xuất đã chốt'}</Button></> : contract?.extraTerms && <div>{contract.extraTerms}</div>}
        {brand && draft && <><Select aria-label="Cách ký" value={method} onChange={setMethod} options={[
          {value:'PORTAL_OTP',label:'Creator ký trên Portal'},{value:'GUEST_LINK_OTP',label:'Guest ký qua email'}]}/>
          {method==='GUEST_LINK_OTP' && <><Alert type="warning" title="Email do Brand cung cấp. OTP chỉ xác minh quyền truy cập email."/>
            <Input type="email" aria-label="Email Guest" value={email} onChange={e=>setEmail(e.target.value)}/></>}
          <Button disabled={busy || extras!==contract.extraTerms || (method==='GUEST_LINK_OTP'&&!email.trim())} onClick={()=>void run(()=>api.write(path+'/send',
            {...version,method,...(method==='GUEST_LINK_OTP'?{email:email.trim()}:{})}))}>Gửi ký</Button>
          <label>Tải bản đã ký ngoài (PDF, tối đa 15 MiB) <input disabled={busy} type="file" accept="application/pdf" onChange={e=>{
            const file=e.target.files?.[0];e.target.value='';if(file){if(file.size>15*1024*1024)setError('PDF vượt quá 15 MiB.');
            else void run(()=>api.upload(path+'/external-upload',contract.stateVersion,file));}}}/></label></>}
        {canSign && contract && <><Button disabled={busy} onClick={()=>void run(()=>api.write('/contracts/'+contract.id+'/otp',{}),'Đã gửi mã OTP.',false)}>Gửi mã OTP</Button>
          <Input aria-label="Mã OTP" inputMode="numeric" maxLength={6} value={code} onChange={e=>setCode(e.target.value)}/>
          <Button type="primary" disabled={busy || !/^\d{6}$/.test(code)} onClick={()=>void run(()=>api.sign(contract.id,contract.stateVersion,code),'Đã ghi nhận chữ ký.')}>Xác nhận ký</Button></>}
        {brand && contract && <><Input aria-label="Lý do thu hồi hoặc chấm dứt" placeholder="Lý do thu hồi hoặc chấm dứt" maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/>
          <Button danger disabled={busy || !reason.trim()} onClick={()=>void run(()=>api.write(path+(draft||pending?'/revoke':'/termination'),{...version,reason:reason.trim()}))}>
            {draft||pending?'Thu hồi yêu cầu ký':'Ghi nhận chấm dứt'}</Button></>}
        {brand && completed && <Button disabled={busy} onClick={()=>void openFile(true)}>Xuất biên bản nghiệm thu PDF</Button>}
        {pdf && <><iframe title="Xem trước PDF" src={pdf} style={{width:'100%',height:'52vh',border:0}}/><a href={pdf} download="tai-lieu-hop-tac.pdf">Tải PDF</a></>}
      </Space>
    </Modal>
  </Card>;
}
