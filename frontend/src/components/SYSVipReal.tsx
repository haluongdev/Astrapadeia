import React,{useEffect,useState} from 'react';
import { systemSettingsApi, vipManagementApi } from '../services/adminApi';
const field='bg-slate-900 border border-white/20 rounded px-3 py-2 text-white text-sm';
const money=(x:unknown)=>Number(x||0).toLocaleString('vi-VN')+' ₫';
const APPLIED_SETTING_KEYS = new Set([
 'minimum_password_length',
 'session_idle_minutes',
 'ai_enabled',
]);
const settingsField='bg-[#090d20] border border-white/20 rounded-lg px-3 py-2 text-white text-sm';
const settingsSaveBtn='rounded-lg bg-indigo-700 hover:bg-indigo-600 px-3 py-2 text-white font-semibold text-sm disabled:opacity-50 cursor-pointer';
export function SYSSettingsReal(){
 const [items,setItems]=useState<any[]>([]),[error,setError]=useState(''),[message,setMessage]=useState(''),[savingKey,setSavingKey]=useState('');
 const refresh=()=>systemSettingsApi.list().then(d=>{setItems(d.items||[]);setError('');}).catch(e=>setError(e instanceof Error?e.message:String(e)));
 useEffect(()=>{refresh();},[]);
 const labels:Record<string,string>={minimum_password_length:'Độ dài mật khẩu tối thiểu',ai_enabled:'Bật AI',session_idle_minutes:'Thời gian phiên (phút)'};
 const descriptions:Record<string,string>={minimum_password_length:'Giới hạn hợp lệ 8–128 ký tự cho đăng ký, đặt lại mật khẩu và kích hoạt nội bộ.',ai_enabled:'Kiểm tra trực tiếp khi học sinh gửi câu hỏi tới Trợ lý AI.',session_idle_minutes:'Giới hạn hợp lệ 5–240 phút không hoạt động trước khi hết phiên.'};
 return <div className="space-y-4 text-white">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h3 className="font-bold">Cấu hình hệ thống</h3>
   <button type="button" className={settingsField+' cursor-pointer'} onClick={()=>void refresh()}>Tải lại</button>
  </div>
  <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3 text-amber-200 text-sm">
   Các tham số <strong>Độ dài mật khẩu tối thiểu</strong>, <strong>Thời gian phiên</strong> và <strong>Bật AI</strong> đang được áp dụng trực tiếp trên máy chủ.
  </div>
  {error&&<p role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 text-sm text-red-300">{error}</p>}
  {message&&<p className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3 text-sm text-green-300">{message}</p>}
  <div className="space-y-3">
   {items.map(row=>{
    const isApplied=APPLIED_SETTING_KEYS.has(row.key);
    return <div className="flex flex-wrap items-center gap-3 justify-between cosmic-card border border-white/15 rounded-xl p-4" key={row.key}>
     <div className="space-y-1 max-w-xl">
      <div className="flex flex-wrap items-center gap-2">
       <span className="font-semibold text-white">{labels[row.key]||row.key}</span>
       <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium border ${isApplied?'bg-emerald-500/15 border-emerald-500/35 text-emerald-300':'bg-amber-500/15 border-amber-500/35 text-amber-200'}`}>
        {isApplied?'Đang áp dụng':'Chưa áp dụng vào nghiệp vụ'}
       </span>
      </div>
      {descriptions[row.key]&&<p className="text-xs text-slate-400">{descriptions[row.key]}</p>}
     </div>
     <div className="flex items-center gap-2">
      {typeof row.value==='boolean'?<select aria-label={labels[row.key]||row.key} className={settingsField} value={String(row.value)} onChange={e=>setItems(v=>v.map(i=>i.key===row.key?{...i,value:e.target.value==='true'}:i))}><option value="true">Bật</option><option value="false">Tắt</option></select>:
      <input aria-label={labels[row.key]||row.key} className={settingsField+' w-24'} type="number" min={row.key==='minimum_password_length'?8:5} max={row.key==='minimum_password_length'?128:240} value={row.value} onChange={e=>setItems(v=>v.map(i=>i.key===row.key?{...i,value:Number(e.target.value)}:i))}/>}
      <button type="button" disabled={savingKey===row.key} className={settingsSaveBtn} onClick={async()=>{setError('');setMessage('');setSavingKey(row.key);try{const d=await systemSettingsApi.update(row.key,row.value);setMessage(d.applied?`Đã lưu "${labels[row.key]||row.key}" và áp dụng trên máy chủ.`:`Đã lưu "${labels[row.key]||row.key}" (chưa áp dụng vào nghiệp vụ).`);refresh();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setSavingKey('');}}}>{savingKey===row.key?'Đang lưu...':'Lưu'}</button>
     </div>
    </div>;
   })}
  </div>
 </div>;
}

const TX_STATUS_META: Record<string, { label: string; cls: string }> = {
 paid: { label: 'Đã thanh toán', cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' },
 thanh_cong: { label: 'Đã thanh toán', cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' },
 pending: { label: 'Đang chờ', cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200' },
 processing: { label: 'Đang xử lý', cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200' },
 failed: { label: 'Thất bại', cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300' },
 that_bai: { label: 'Thất bại', cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300' },
 cancelled: { label: 'Đã hủy', cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300' },
 da_huy: { label: 'Đã hủy', cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300' },
 expired: { label: 'Hết hạn', cls: 'bg-slate-500/15 border-white/15 text-slate-300' },
 het_han: { label: 'Hết hạn', cls: 'bg-slate-500/15 border-white/15 text-slate-300' },
 refunded: { label: 'Hoàn tiền', cls: 'bg-purple-500/15 border-purple-400/35 text-purple-300' },
 da_hoan_tien: { label: 'Hoàn tiền', cls: 'bg-purple-500/15 border-purple-400/35 text-purple-300' },
 simulated: { label: 'Mô phỏng', cls: 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300' },
};

const SUB_STATUS_META: Record<string, { label: string; cls: string }> = {
 active: { label: 'Đang hiệu lực', cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' },
 expired: { label: 'Hết hạn', cls: 'bg-slate-500/15 border-white/15 text-slate-300' },
 revoked: { label: 'Đã thu hồi', cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300' },
 refunded: { label: 'Hoàn tiền', cls: 'bg-purple-500/15 border-purple-400/35 text-purple-300' },
};

function VipRevenueSvgChart({ rows }: { rows: any[] }) {
 const slice = rows.slice(0, 10).reverse();
 if (slice.length === 0) {
  return <p className="text-xs text-slate-400">Chưa có dữ liệu kỳ báo cáo để vẽ biểu đồ.</p>;
 }
 const maxVal = Math.max(
  1,
  ...slice.map((r) => Math.max(Number(r.revenue_vnd || 0), Number(r.refunded_vnd || 0)))
 );
 return (
  <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-2">
   <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
    <span className="font-semibold text-white">Biểu đồ doanh thu đã thu &amp; hoàn tiền theo kỳ</span>
    <div className="flex flex-wrap items-center gap-3 text-slate-300">
     <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: '#047857' }} />
      <span>Doanh thu đã thu (VND)</span>
     </span>
     <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: '#be123c' }} />
      <span>Hoàn tiền (VND)</span>
     </span>
    </div>
   </div>
   <div className="space-y-2">
    {slice.map((r) => {
     const paid = Number(r.revenue_vnd || 0);
     const ref = Number(r.refunded_vnd || 0);
     const paidPct = paid > 0 ? Math.max(2, Math.round((paid / maxVal) * 100)) : 0;
     const refPct = ref > 0 ? Math.max(2, Math.round((ref / maxVal) * 100)) : 0;
     return (
      <div key={r.period} className="space-y-1 text-xs">
       <div className="flex flex-wrap justify-between gap-2 text-slate-300">
        <span className="font-medium text-white">{r.period}</span>
        <span>
         Thu: <strong className="text-emerald-300">{money(paid)}</strong> ({r.transactions ?? 0} GD) · Hoàn:{' '}
         <strong className="text-rose-300">{money(ref)}</strong> ({r.refunded_transactions ?? 0} GD)
        </span>
       </div>
       <svg viewBox="0 0 600 18" className="w-full h-4 rounded bg-slate-900 border border-white/10" role="img" aria-label={`Doanh thu kỳ ${r.period}`}>
        <rect x="0" y="1" width={paidPct * 6} height="7" fill="#047857" />
        <rect x="0" y="10" width={refPct * 6} height="7" fill="#be123c" />
       </svg>
      </div>
     );
    })}
   </div>
  </div>
 );
}

export function SYSVipReal(){
 const vipInput='bg-[#090d20] border border-white/20 rounded-lg px-3 py-2 text-white text-sm';
 const vipBtnSecondary='rounded-lg bg-[#090d20] border border-white/20 text-white hover:border-indigo-400 px-3 py-2 text-sm font-medium disabled:opacity-50 cursor-pointer';
 const vipBtnPrimary='rounded-lg bg-indigo-700 hover:bg-indigo-600 px-3 py-2 text-white font-semibold text-sm disabled:opacity-50 cursor-pointer';
 const vipBtnDanger='rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-2 text-white font-semibold text-sm disabled:opacity-50 cursor-pointer';

 const [plans,setPlans]=useState<any[]>([]),[tx,setTx]=useState<any[]>([]),[demoTx,setDemoTx]=useState<any[]>([]),[stale,setStale]=useState<any[]>([]);
 const [subs,setSubs]=useState<any[]>([]),[subHistory,setSubHistory]=useState<any[]>([]),[students,setStudents]=useState<any[]>([]);
 const [report,setReport]=useState<any>(null),[error,setError]=useState(''),[msg,setMsg]=useState('');
 const [status,setStatus]=useState(''),[search,setSearch]=useState(''),[txStart,setTxStart]=useState(''),[txEnd,setTxEnd]=useState('');
 const [repStart,setRepStart]=useState(''),[repEnd,setRepEnd]=useState('');

 // Plan create / edit / history
 const [name,setName]=useState(''),[days,setDays]=useState(30),[price,setPrice]=useState(0),[desc,setDesc]=useState('');
 const [editing,setEditing]=useState(''),[editName,setEditName]=useState(''),[editDays,setEditDays]=useState(30),[editPrice,setEditPrice]=useState(0),[editDesc,setEditDesc]=useState('');
 const [benefits,setBenefits]=useState('{"ai":true}'),[limits,setLimits]=useState('{"aiPerDay":50}');
 const [planHistoryModal,setPlanHistoryModal]=useState<{plan:any;items:any[];note:string}|null>(null);

 // Manual grant / extend / revoke
 const [subStatus,setSubStatus]=useState(''),[subQuery,setSubQuery]=useState(''),[subSource,setSubSource]=useState('');
 const [grantAccount,setGrantAccount]=useState(''),[grantPlanId,setGrantPlanId]=useState(''),[grantDays,setGrantDays]=useState(''),[grantMode,setGrantMode]=useState<'grant'|'extend'>('grant'),[grantReason,setGrantReason]=useState('');
 const [revokeTarget,setRevokeTarget]=useState<any>(null),[revokeReason,setRevokeReason]=useState('');

 // Transaction detail modal
 const [txDetail,setTxDetail]=useState<any>(null);

 const reload=async()=>{
  try{
   const [p,t,r,q,d,s]=await Promise.all([
    vipManagementApi.listPlans(),
    vipManagementApi.transactionsDetailed({status,q:search,start:txStart||undefined,end:txEnd||undefined}),
    vipManagementApi.reportFull({days:90,start:repStart||undefined,end:repEnd||undefined}),
    vipManagementApi.reconciliation(),
    vipManagementApi.demoTransactions(),
    vipManagementApi.subscriptions({status:subStatus||undefined,q:subQuery||undefined,source:subSource||undefined}),
   ]);
   const planItems=p.items||[];
   setPlans(planItems);
   if(!grantPlanId && planItems.length>0)setGrantPlanId(String(planItems[0].id));
   setTx(t.items||[]);setDemoTx(d.items||[]);setReport(r);setStale(q.items||[]);
   setSubs(s.items||[]);setSubHistory(s.history||[]);setStudents(s.students||[]);
   setError('');
  }catch(e){setError(e instanceof Error?e.message:String(e));}
 };
 useEffect(()=>{void reload();},[status,subStatus,subSource]);

 const run=async(action:()=>Promise<any>,success:string)=>{
  setError('');setMsg('');
  try{await action();setMsg(success);await reload();}
  catch(e){setError(e instanceof Error?e.message:String(e));}
 };

 const edit=(p:any)=>{
  setEditing(p.id);setEditName(p.name);setEditDays(p.duration_days);setEditPrice(Number(p.price_vnd));setEditDesc(p.description||'');
  setBenefits(JSON.stringify(p.benefits?.features||{},null,2));setLimits(JSON.stringify(p.benefits?.limits||{},null,2));
 };

 const saveEdit=()=>run(async()=>{
  await vipManagementApi.updatePlan(editing,{name:editName,durationDays:Number(editDays),priceVnd:Number(editPrice),description:editDesc});
  await vipManagementApi.updatePlanBenefits(editing,JSON.parse(benefits),JSON.parse(limits));
  setEditing('');
 },'Đã lưu gói và quyền lợi. Hai thao tác được ghi audit riêng.');

 return <div className="space-y-6 text-white">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h3 className="font-bold text-lg text-white">Quản lý gói PRE, Đăng ký &amp; Giao dịch</h3>
   <button type="button" className={vipBtnSecondary} onClick={()=>void reload()}>Tải lại dữ liệu</button>
  </div>

  <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3 text-amber-200 text-sm">
   Chưa kết nối cổng thanh toán trực tiếp. Không thể thu tiền hay hoàn tiền tự động trên cổng; hệ thống chỉ xử lý trạng thái từ webhook đã xác minh chữ ký. Có <strong>{stale.length}</strong> giao dịch chờ quá 15 phút cần đối soát.
  </div>

  {error&&<p role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 text-sm text-red-300">{error}</p>}
  {msg&&<p role="status" className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3 text-sm text-green-300">{msg}</p>}

  {/* 1. Gói PRE & Lịch sử */}
  <section className="cosmic-card border border-white/15 rounded-2xl p-4 space-y-4">
   <div className="space-y-1">
    <h4 className="font-semibold text-base text-white">1. Quản lý gói PRE</h4>
    <p className="text-xs text-slate-400">Chỉnh sửa giá, thời hạn hoặc quyền lợi trên <code>goi_pre</code> chỉ áp dụng cho đơn mới; không tự thay đổi kỳ hạn của các đăng ký đã thanh toán.</p>
   </div>
   <div className="flex flex-wrap gap-2 items-center">
    <input className={vipInput} placeholder="Tên gói" value={name} onChange={e=>setName(e.target.value)}/>
    <input className={vipInput+' w-24'} aria-label="Số ngày" type="number" min={1} max={3650} value={days} onChange={e=>setDays(Number(e.target.value))}/>
    <input className={vipInput+' w-36'} aria-label="Giá VND" type="number" min={0} value={price} onChange={e=>setPrice(Number(e.target.value))}/>
    <input className={vipInput+' flex-1 min-w-44'} placeholder="Mô tả" value={desc} onChange={e=>setDesc(e.target.value)}/>
    <button type="button" className={vipBtnPrimary} onClick={()=>void run(()=>vipManagementApi.createPlan({name,durationDays:days,priceVnd:price,description:desc,benefits:{}}),'Đã tạo gói PRE mới và ghi Audit log.')}>Tạo gói</button>
   </div>

   <h5 className="font-semibold text-sm text-slate-300">Danh sách gói ({plans.length})</h5>
   <div className="space-y-2">
    {plans.map(p=><div key={p.id} className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-2">
     <div className="flex flex-wrap justify-between items-center gap-2">
      <div className="space-y-0.5">
       <div className="flex flex-wrap items-center gap-2">
        <b className="text-white">{p.name}</b>
        {p.ma_goi&&<span className="text-xs text-slate-400">({p.ma_goi})</span>}
        <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${p.active?'bg-emerald-500/15 border-emerald-500/35 text-emerald-300':'bg-slate-500/15 border-white/15 text-slate-300'}`}>
         {p.active?'Đang mở bán':'Đã tắt bán'}
        </span>
       </div>
       <p className="text-xs text-slate-400">{p.duration_days} ngày · {money(p.price_vnd)} · {p.description||'Không có mô tả'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
       <button type="button" className={vipBtnSecondary} onClick={()=>edit(p)}>Sửa gói</button>
       <button type="button" className={vipBtnSecondary} onClick={()=>void vipManagementApi.planHistory(p.id).then(d=>setPlanHistoryModal(d)).catch(e=>setError(e instanceof Error?e.message:String(e)))}>Lịch sử sửa</button>
       <button type="button" className={p.active?vipBtnDanger:vipBtnPrimary} onClick={()=>void run(()=>vipManagementApi.updatePlan(p.id,{active:!p.active}),p.active?'Đã tắt bán gói PRE.':'Đã bật mở bán gói PRE.')}>{p.active?'Tắt bán':'Bật bán'}</button>
      </div>
     </div>
     {editing===p.id&&<div className="space-y-3 border-t border-white/15 pt-3">
      <div className="flex flex-wrap gap-2">
       <input className={vipInput} value={editName} onChange={e=>setEditName(e.target.value)} aria-label="Sửa tên"/>
       <input className={vipInput+' w-24'} type="number" min={1} max={3650} value={editDays} onChange={e=>setEditDays(Number(e.target.value))} aria-label="Sửa ngày"/>
       <input className={vipInput+' w-36'} type="number" min={0} value={editPrice} onChange={e=>setEditPrice(Number(e.target.value))} aria-label="Sửa giá"/>
       <input className={vipInput+' flex-1 min-w-44'} value={editDesc} onChange={e=>setEditDesc(e.target.value)} aria-label="Sửa mô tả"/>
      </div>
      <p className="text-xs text-slate-400">Quyền lợi dạng JSON boolean. Hạn mức dạng JSON số nguyên không âm.</p>
      <div className="flex flex-wrap gap-3">
       <label className="text-xs text-slate-300">Quyền lợi<textarea rows={3} className={vipInput+' block w-64 mt-1'} value={benefits} onChange={e=>setBenefits(e.target.value)}/></label>
       <label className="text-xs text-slate-300">Hạn mức<textarea rows={3} className={vipInput+' block w-64 mt-1'} value={limits} onChange={e=>setLimits(e.target.value)}/></label>
      </div>
      <div className="flex gap-2">
       <button type="button" className={vipBtnPrimary} onClick={()=>void saveEdit()}>Lưu thay đổi</button>
       <button type="button" className={vipBtnSecondary} onClick={()=>setEditing('')}>Hủy</button>
      </div>
     </div>}
    </div>)}
   </div>
  </section>

  {/* 2. Cấp, gia hạn, thu hồi PRE thủ công */}
  <section className="cosmic-card border border-white/15 rounded-2xl p-4 space-y-4">
   <div className="space-y-1">
    <h4 className="font-semibold text-base text-white">2. Quản lý đăng ký &amp; Cấp / Thu hồi PRE thủ công</h4>
    <p className="text-xs text-slate-400">Chỉ cấp cho tài khoản học sinh đang <code>active</code>. Kỳ hạn mới tự cộng dồn từ <code>GREATEST(NOW(), MAX(ngay_het_han))</code>, lưu nguồn <code>cap_tay</code>, không tính vào doanh thu. Thu hồi theo từng mã đăng ký chỉ ngắt quyền PRE, không tự hoàn tiền.</p>
   </div>

   <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-3">
    <div className="text-xs font-semibold text-slate-300">Cấp hoặc gia hạn PRE thủ công</div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
     <select aria-label="Chọn học sinh active" className={vipInput} value={grantAccount} onChange={e=>setGrantAccount(e.target.value)}>
      <option value="">-- Chọn học sinh active --</option>
      {students.map((st:any)=><option key={st.id} value={st.id}>{st.email||st.id} ({st.full_name})</option>)}
     </select>
     <select aria-label="Chọn gói PRE" className={vipInput} value={grantPlanId} onChange={e=>setGrantPlanId(e.target.value)}>
      {plans.map((p:any)=><option key={p.id} value={p.id}>{p.name} ({p.duration_days} ngày)</option>)}
     </select>
     <input className={vipInput} type="number" min={1} max={3650} placeholder="Số ngày (mặc định theo gói)" value={grantDays} onChange={e=>setGrantDays(e.target.value)}/>
     <select aria-label="Chế độ cấp" className={vipInput} value={grantMode} onChange={e=>setGrantMode(e.target.value==='extend'?'extend':'grant')}>
      <option value="grant">Cấp mới (tự cộng dồn nếu còn hạn)</option>
      <option value="extend">Gia hạn tiếp nối kỳ hạn</option>
     </select>
    </div>
    <div className="flex flex-wrap gap-2 items-center">
     <input className={vipInput+' flex-1 min-w-52'} placeholder="Hoặc dán UUID tài khoản học sinh" value={grantAccount} onChange={e=>setGrantAccount(e.target.value)}/>
     <input className={vipInput+' flex-1 min-w-60'} placeholder="Lý do cấp / gia hạn (bắt buộc 5–500 ký tự)" value={grantReason} onChange={e=>setGrantReason(e.target.value)}/>
     <button type="button" className={vipBtnPrimary} onClick={()=>void run(async()=>{await vipManagementApi.grantSubscription({accountId:grantAccount,planId:grantPlanId,durationDays:grantDays?Number(grantDays):undefined,mode:grantMode,reason:grantReason});setGrantReason('');setGrantDays('');},'Đã cấp / gia hạn PRE thủ công và ghi Audit log.')}>Cấp / Gia hạn PRE</button>
    </div>
   </div>

   <div className="flex flex-wrap gap-2 items-center">
    <input className={vipInput+' flex-1 min-w-44'} placeholder="Tìm mã đăng ký, email, tên" value={subQuery} onChange={e=>setSubQuery(e.target.value)}/>
    <select aria-label="Lọc trạng thái đăng ký" className={vipInput} value={subStatus} onChange={e=>setSubStatus(e.target.value)}>
     <option value="">Mọi trạng thái</option>
     <option value="active">Đang hiệu lực</option>
     <option value="expired">Hết hạn</option>
     <option value="revoked">Đã thu hồi</option>
     <option value="refunded">Hoàn tiền</option>
    </select>
    <select aria-label="Lọc nguồn kích hoạt" className={vipInput} value={subSource} onChange={e=>setSubSource(e.target.value)}>
     <option value="">Mọi nguồn</option>
     <option value="thanh_toan">Thanh toán</option>
     <option value="cap_tay">Cấp thủ công</option>
    </select>
    <button type="button" className={vipBtnSecondary} onClick={()=>void reload()}>Tìm đăng ký</button>
   </div>

   <div className="overflow-x-auto">
    <table className="w-full text-xs text-left">
     <thead>
      <tr className="text-slate-300 border-b border-white/15">
       <th className="p-2">Mã ĐK / Gói</th>
       <th className="p-2">Học sinh</th>
       <th className="p-2">Nguồn</th>
       <th className="p-2">Hiệu lực</th>
       <th className="p-2">Trạng thái</th>
       <th className="p-2 text-right">Thao tác</th>
      </tr>
     </thead>
     <tbody>
      {subs.map((s:any)=>{
       const stMeta=SUB_STATUS_META[s.status]||SUB_STATUS_META.expired;
       return <tr key={s.ma_dang_ky} className="border-t border-white/10">
        <td className="p-2"><span className="font-semibold text-white">{s.ma_dang_ky}</span><div className="text-slate-400">{s.plan_name||s.ma_goi}</div></td>
        <td className="p-2"><span className="text-white">{s.email||s.account_id}</span><div className="text-slate-400">{s.full_name}</div></td>
        <td className="p-2 text-slate-300">{s.nguon_kich_hoat==='cap_tay'?`Cấp tay${s.granted_by_email?` (${s.granted_by_email})`:''}`:s.nguon_kich_hoat}</td>
        <td className="p-2 text-slate-300 whitespace-nowrap">{String(s.ngay_bat_dau||'').slice(0,16)} → {String(s.ngay_het_han||'').slice(0,16)}</td>
        <td className="p-2"><span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${stMeta.cls}`}>{stMeta.label}</span></td>
        <td className="p-2 text-right">
         {s.status==='active'&&<button type="button" className={vipBtnDanger} onClick={()=>{setRevokeTarget(s);setRevokeReason('');}}>Thu hồi</button>}
        </td>
       </tr>;
      })}
      {!subs.length&&<tr><td colSpan={6} className="p-3 text-center text-slate-400">Chưa có đăng ký PRE phù hợp bộ lọc.</td></tr>}
     </tbody>
    </table>
   </div>

   <details className="rounded-xl bg-[#090d20] border border-white/15 p-3 text-xs">
    <summary className="cursor-pointer font-semibold text-slate-300">Lịch sử cấp, gia hạn, thu hồi &amp; webhook PRE ({subHistory.length})</summary>
    <div className="mt-2 space-y-1.5 max-h-56 overflow-y-auto">
     {subHistory.map((h:any)=><div key={h.id} className="border-t border-white/10 pt-1.5 text-slate-300">
      <strong className="text-white">{h.action}</strong> · <code>{h.target_id}</code> · {h.actor_email||h.actor_id||'Hệ thống'} · {new Date(h.created_at).toLocaleString('vi-VN')}
      {h.details?.reason&&<div className="text-slate-400">Lý do: {String(h.details.reason)}</div>}
     </div>)}
    </div>
   </details>
  </section>

  {/* 3. Giao dịch & Đối soát */}
  <section className="cosmic-card border border-white/15 rounded-2xl p-4 space-y-3">
   <div className="space-y-1">
    <h4 className="font-semibold text-base text-white">3. Quản lý giao dịch &amp; Đối soát</h4>
    <p className="text-xs text-slate-400">Chỉ đọc từ database và webhook đã xác minh. Không cho phép chỉnh sửa số tiền hoặc chuyển trạng thái đã thanh toán từ giao diện.</p>
   </div>
   <div className="flex flex-wrap gap-2 items-center">
    <select aria-label="Lọc trạng thái giao dịch" className={vipInput} value={status} onChange={e=>setStatus(e.target.value)}>
     <option value="">Mọi trạng thái</option>
     {['pending','paid','failed','cancelled','expired','refunded'].map(s=><option key={s} value={s}>{TX_STATUS_META[s]?.label||s} ({s})</option>)}
    </select>
    <input className={vipInput+' flex-1 min-w-44'} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Mã giao dịch, mã cổng hoặc email"/>
    <input type="date" aria-label="Từ ngày giao dịch" className={vipInput} value={txStart} onChange={e=>setTxStart(e.target.value)}/>
    <input type="date" aria-label="Đến ngày giao dịch" className={vipInput} value={txEnd} onChange={e=>setTxEnd(e.target.value)}/>
    <button type="button" className={vipBtnPrimary} onClick={()=>void reload()}>Lọc giao dịch</button>
   </div>

   <div className="overflow-x-auto">
    <table className="w-full text-xs text-left">
     <thead>
      <tr className="text-slate-300 border-b border-white/15">
       <th className="p-2">Thời gian / Mã GD</th>
       <th className="p-2">Tài khoản / Gói</th>
       <th className="p-2">Trạng thái</th>
       <th className="p-2 text-right">Số tiền</th>
       <th className="p-2">Cổng / Tham chiếu</th>
       <th className="p-2 text-right">Chi tiết</th>
      </tr>
     </thead>
     <tbody>
      {tx.map((t:any)=>{
       const meta=TX_STATUS_META[t.status]||{label:t.status,cls:'bg-slate-500/15 border-white/15 text-slate-300'};
       return <tr key={t.id} className="border-t border-white/10">
        <td className="p-2 whitespace-nowrap text-slate-300">{String(t.created_at||'').slice(0,16)}<div className="text-slate-400">{t.ma_giao_dich||t.id}</div></td>
        <td className="p-2"><span className="text-white">{t.email}</span><div className="text-slate-400">{t.plan_name}</div></td>
        <td className="p-2"><span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${meta.cls}`}>{meta.label}</span></td>
        <td className="p-2 text-right font-semibold text-white">{money(t.amount_vnd)}</td>
        <td className="p-2 text-slate-300">{t.provider_transaction_id||t.provider}</td>
        <td className="p-2 text-right"><button type="button" className={vipBtnSecondary} onClick={()=>void vipManagementApi.transactionDetail(t.id).then(d=>setTxDetail(d.item)).catch(e=>setError(e instanceof Error?e.message:String(e)))}>Chi tiết</button></td>
       </tr>;
      })}
     </tbody>
    </table>
   </div>
   {!tx.length&&<p className="text-slate-400 text-xs">Chưa có giao dịch hợp lệ trong database.</p>}

   <div className="mt-4 border-t border-white/15 pt-3 space-y-2">
    <h5 className="font-semibold text-sm text-amber-200">Giao dịch mô phỏng Học sinh ({demoTx.length}) — không tính doanh thu &amp; không cấp VIP</h5>
    <p className="text-xs text-slate-400">Dữ liệu mô phỏng được tách riêng khỏi doanh thu và không mở quyền VIP trên Practice/AI/Bài giảng/Đề thi.</p>
    <div className="overflow-x-auto">
     <table className="w-full text-xs text-left">
      <thead><tr className="text-slate-300 border-b border-white/15"><th className="p-2">Thời gian</th><th className="p-2">Học sinh / Mã</th><th className="p-2">Trạng thái</th><th className="p-2 text-right">Số tiền mô phỏng</th><th className="p-2">Phương thức</th></tr></thead>
      <tbody>{demoTx.filter(t=>(!search||String(t.email||'').toLowerCase().includes(search.toLowerCase()))&&(!status||t.status===status)).map(t=><tr className="border-t border-white/10" key={t.id}>
       <td className="p-2 text-slate-300">{String(t.created_at||'').slice(0,16)}</td>
       <td className="p-2"><span className="text-white">{t.email}</span><div className="text-slate-400">{t.client_reference} · {t.plan_name}</div></td>
       <td className="p-2"><span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${TX_STATUS_META[t.status]?.cls||'bg-amber-500/15 border-amber-500/35 text-amber-200'}`}>{t.status==='simulated'?'Mô phỏng hoàn tất':'Chờ mô phỏng'}</span></td>
       <td className="p-2 text-right text-white">{money(t.amount_vnd)}</td>
       <td className="p-2 text-slate-300">{t.payment_method}</td>
      </tr>)}</tbody>
     </table>
    </div>
   </div>
  </section>

  {/* 4. Báo cáo doanh thu, hoàn tiền & chuyển đổi */}
  <section className="cosmic-card border border-white/15 rounded-2xl p-4 space-y-4">
   <div className="flex flex-wrap justify-between items-end gap-2">
    <div>
     <h4 className="font-semibold text-base text-white">4. Báo cáo doanh thu, hoàn tiền &amp; chuyển đổi Free → PRE</h4>
     <p className="text-xs text-slate-400">Múi giờ: <strong>{report?.timezone||'Asia/Ho_Chi_Minh'}</strong> · Loại bỏ giao dịch thất bại, đang chờ, hủy/hết hạn và mô phỏng.</p>
    </div>
    <div className="flex flex-wrap gap-2 items-center">
     <input type="date" aria-label="Báo cáo từ ngày" className={vipInput} value={repStart} onChange={e=>setRepStart(e.target.value)}/>
     <input type="date" aria-label="Báo cáo đến ngày" className={vipInput} value={repEnd} onChange={e=>setRepEnd(e.target.value)}/>
     <button type="button" className={vipBtnPrimary} onClick={()=>void reload()}>Cập nhật báo cáo</button>
    </div>
   </div>

   <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
    <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-1">
     <p className="text-slate-400">Doanh thu đã thu (Paid)</p>
     <strong className="text-lg text-emerald-300 block">{money(report?.summary?.paidRevenueVnd)}</strong>
     <p className="text-slate-400">{report?.summary?.paidTransactions??0} giao dịch thành công</p>
    </div>
    <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-1">
     <p className="text-slate-400">Hoàn tiền (Refunded)</p>
     <strong className="text-lg text-rose-300 block">{money(report?.summary?.refundedVnd)}</strong>
     <p className="text-slate-400">{report?.summary?.refundedTransactions??0} giao dịch hoàn tiền</p>
    </div>
    <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-1">
     <p className="text-slate-400">Doanh thu ròng (Net)</p>
     <strong className="text-lg text-white block">{money(report?.summary?.netRevenueVnd)}</strong>
     <p className="text-slate-400">Tổng trước hoàn: {money(report?.summary?.grossRevenueVnd)}</p>
    </div>
    <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-1">
     <p className="text-slate-400">Đã loại khỏi doanh thu</p>
     <strong className="text-lg text-amber-200 block">{(report?.summary?.excludedCounts?.failed??0)+(report?.summary?.excludedCounts?.pending??0)+(report?.summary?.excludedCounts?.simulated??0)} GD</strong>
     <p className="text-slate-400">Lỗi: {report?.summary?.excludedCounts?.failed??0} · Chờ: {report?.summary?.excludedCounts?.pending??0} · Demo: {report?.summary?.excludedCounts?.simulated??0}</p>
    </div>
   </div>

   <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-1.5 text-xs">
    <div className="flex flex-wrap gap-4 text-slate-300">
     <span>Học sinh active: <strong className="text-white">{report?.conversion?.total_students??'—'}</strong></span>
     <span>Đang có PRE active: <strong className="text-emerald-300">{report?.conversion?.active_pre??'—'}</strong></span>
     <span>Nguồn thanh toán: <strong className="text-indigo-300">{report?.conversion?.active_pre_paid??0}</strong></span>
     <span>Nguồn cấp tay: <strong className="text-amber-200">{report?.conversion?.active_pre_manual??0}</strong></span>
     <span>Tỷ lệ chuyển đổi chung: <strong className="text-white">{report?.conversion?.conversion_pct??'—'}%</strong></span>
     <span>Tỷ lệ từ thanh toán: <strong className="text-white">{report?.conversion?.paid_conversion_pct??0}%</strong></span>
    </div>
    {report?.conversionFormula&&<p className="text-slate-400">{report.conversionFormula}</p>}
   </div>

   <VipRevenueSvgChart rows={report?.monthly||[]}/>

   <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
    <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-1">
     <b className="text-white">Doanh thu theo ngày</b>
     {(report?.daily||[]).map((r:any)=><p key={r.period} className="text-slate-300">{r.period}: <strong className="text-white">{money(r.revenue_vnd)}</strong> ({r.transactions} GD) · Hoàn: {money(r.refunded_vnd)}</p>)}
     {!(report?.daily||[]).length&&<p className="text-slate-400">Chưa có phát sinh theo ngày.</p>}
    </div>
    <div className="rounded-xl bg-[#090d20] border border-white/15 p-3 space-y-1">
     <b className="text-white">Doanh thu theo tháng</b>
     {(report?.monthly||[]).map((r:any)=><p key={r.period} className="text-slate-300">{r.period}: <strong className="text-white">{money(r.revenue_vnd)}</strong> ({r.transactions} GD) · Hoàn: {money(r.refunded_vnd)}</p>)}
     {!(report?.monthly||[]).length&&<p className="text-slate-400">Chưa có phát sinh theo tháng.</p>}
    </div>
   </div>

   <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3 text-xs text-amber-200">{report?.note}</div>
  </section>

  {/* Modal: Lịch sử sửa gói */}
  {planHistoryModal&&<div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
   <div className="scholyx-modal-surface w-full max-w-2xl rounded-2xl border border-white/20 bg-[#0b1026] p-5 space-y-3 text-white max-h-[85vh] overflow-y-auto">
    <div className="flex justify-between items-center"><h5 className="font-bold">Lịch sử gói: {planHistoryModal.plan?.name}</h5><button type="button" className={vipBtnSecondary} onClick={()=>setPlanHistoryModal(null)}>Đóng</button></div>
    <p className="text-xs text-amber-200">{planHistoryModal.note}</p>
    {!planHistoryModal.items.length?<p className="text-xs text-slate-400">Chưa có lịch sử chỉnh sửa trong audit_logs.</p>:planHistoryModal.items.map((it:any)=><div key={it.id} className="rounded-lg bg-[#090d20] border border-white/15 p-3 text-xs space-y-1">
     <div><strong>{it.action}</strong> · {it.actor_email||it.actor_id} · {new Date(it.created_at).toLocaleString('vi-VN')}</div>
     <pre className="whitespace-pre-wrap break-all text-slate-300">{JSON.stringify(it.details,null,2)}</pre>
    </div>)}
   </div>
  </div>}

  {/* Modal: Xác nhận thu hồi PRE thủ công */}
  {revokeTarget&&<div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
   <div className="scholyx-modal-surface w-full max-w-lg rounded-2xl border border-white/20 bg-[#0b1026] p-5 space-y-3 text-white">
    <h5 className="font-bold text-base">Xác nhận thu hồi PRE thủ công</h5>
    <p className="text-xs text-slate-300">Mã đăng ký: <strong>{revokeTarget.ma_dang_ky}</strong> · Tài khoản: <strong>{revokeTarget.email||revokeTarget.account_id}</strong></p>
    <p className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-2.5 text-xs text-amber-200">Lưu ý: Thu hồi chỉ chấm dứt quyền PRE trên tài khoản, <strong>không tự động hoàn tiền</strong> giao dịch đã thanh toán.</p>
    <textarea rows={3} className={vipInput+' w-full'} placeholder="Nhập lý do thu hồi (bắt buộc 5–500 ký tự)" value={revokeReason} onChange={e=>setRevokeReason(e.target.value)}/>
    <div className="flex justify-end gap-2">
     <button type="button" className={vipBtnSecondary} onClick={()=>setRevokeTarget(null)}>Hủy</button>
     <button type="button" disabled={revokeReason.trim().length<5} className={vipBtnDanger} onClick={()=>void run(async()=>{await vipManagementApi.revokeSubscription(revokeTarget.ma_dang_ky,revokeReason);setRevokeTarget(null);setRevokeReason('');},'Đã thu hồi quyền PRE thủ công và ghi Audit log.')}>Xác nhận thu hồi</button>
    </div>
   </div>
  </div>}

  {/* Modal: Chi tiết giao dịch (chỉ đọc) */}
  {txDetail&&<div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
   <div className="scholyx-modal-surface w-full max-w-xl rounded-2xl border border-white/20 bg-[#0b1026] p-5 space-y-3 text-white text-xs max-h-[85vh] overflow-y-auto">
    <div className="flex justify-between items-center"><h5 className="font-bold text-sm">Chi tiết giao dịch (chỉ đọc)</h5><button type="button" className={vipBtnSecondary} onClick={()=>setTxDetail(null)}>Đóng</button></div>
    <div className="space-y-1 text-slate-300">
     <p>ID: <strong className="text-white">{txDetail.id}</strong> · Mã GD: <strong className="text-white">{txDetail.ma_giao_dich}</strong></p>
     <p>Tài khoản: <strong className="text-white">{txDetail.email}</strong> ({txDetail.full_name})</p>
     <p>Gói: <strong className="text-white">{txDetail.plan_name}</strong> · Trạng thái: <strong>{TX_STATUS_META[txDetail.status]?.label||txDetail.status}</strong></p>
     <p>Số tiền: <strong className="text-white">{money(txDetail.amount_vnd)}</strong> (Gốc: {money(txDetail.so_tien_goc_vnd)} · Giảm: {money(txDetail.so_tien_giam_vnd)})</p>
     <p>Cổng / Tham chiếu: <strong>{txDetail.provider}</strong> / <code>{txDetail.provider_transaction_id||'—'}</code></p>
     <p>Mã đăng ký PRE: <code>{txDetail.ma_dang_ky||'—'}</code> ({txDetail.subscription_status||'—'})</p>
     <p>Tạo lúc: {txDetail.created_at||'—'} · Thanh toán: {txDetail.paid_at||'—'} · Hoàn tiền: {txDetail.refunded_at||'—'}</p>
    </div>
    <pre className="rounded-lg bg-[#090d20] border border-white/15 p-3 whitespace-pre-wrap break-all text-slate-300">{JSON.stringify(txDetail.du_lieu_doi_soat||{},null,2)}</pre>
   </div>
  </div>}
 </div>;
}
