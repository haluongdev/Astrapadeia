import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { adminAccountsApi, type AdminAccountRow as Account, type AuditLogRow } from '../services/adminApi';

type ModalAction =
  | { type: 'lock' | 'unlock' | 'disable' | 'force-logout'; account: Account }
  | { type: 'reset-link'; account: Account };

const STATUS_META: Record<string, { label: string; className: string }> = {
  active: {
    label: 'Hoạt động',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  locked: {
    label: 'Bị khóa',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  },
  disabled: {
    label: 'Vô hiệu hóa',
    className: 'bg-slate-500/20 text-slate-300 border-slate-400/40',
  },
  pending: {
    label: 'Chờ kích hoạt',
    className: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  anonymized: {
    label: 'Đã ẩn danh',
    className: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
  },
};

const ROLE_LABELS: Record<string, string> = {
  student: 'Học sinh (hoc_sinh)',
  qtnd: 'QTND',
  qtv: 'QTV',
};

export function AdminAccountsReal() {
 const { currentUser } = useApp();
 const [items,setItems]=useState<Account[]>([]);
 const [search,setSearch]=useState('');
 const [role,setRole]=useState('');
 const [status,setStatus]=useState('');
 const [sort,setSort]=useState('created_desc');
 const [page,setPage]=useState(1);
 const [total,setTotal]=useState(0);
 const [activeQtvCount,setActiveQtvCount]=useState<number|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [auditItems,setAuditItems]=useState<AuditLogRow[]>([]);
 const [inviteName,setInviteName]=useState('');
 const [inviteEmail,setInviteEmail]=useState('');
 const [inviteRole,setInviteRole]=useState<'qtnd'|'qtv'>('qtnd');
 const [auditLoaded,setAuditLoaded]=useState(false);
 const [auditBusy,setAuditBusy]=useState(false);
 const [pendingAction,setPendingAction]=useState<ModalAction|null>(null);
 const [actionReason,setActionReason]=useState('');
 const [modalError,setModalError]=useState('');

 const load=useCallback(async()=>{
   setBusy(true);setError('');setActiveQtvCount(null);
   try {
     const [data, qtvs]=await Promise.all([
       adminAccountsApi.list({q:search,role,status,sort,page,limit:20}),
       adminAccountsApi.list({role:'qtv',status:'active',page:1,limit:1})
     ]);
     setItems(data.items);setTotal(data.total);
     setActiveQtvCount(Number(qtvs.total));
   } catch(e) { setError(e instanceof Error?e.message:'Lỗi tải tài khoản'); }
   finally {setBusy(false);}
 },[search,role,status,sort,page]);

 useEffect(()=>{void load();},[load]);

 async function invite(e:React.FormEvent){
   e.preventDefault(); setBusy(true);setError('');setNotice('');
   try {
     const result=await adminAccountsApi.inviteInternal({fullName:inviteName,email:inviteEmail,role:inviteRole});
     setNotice(result.message||'Đã gửi lời mời.');setInviteName('');setInviteEmail('');await load();
   }catch(e){setError(e instanceof Error?e.message:'Không thể gửi lời mời');}
   finally{setBusy(false);}
 }

 function openResetModal(a:Account){
   setModalError('');
   setActionReason('');
   setPendingAction({type:'reset-link',account:a});
 }

 async function showAudit(){
   setAuditBusy(true);setError('');
   try {
     const result=await adminAccountsApi.recentAudit();
     setAuditItems(Array.isArray(result.items)?result.items:[]);
     setAuditLoaded(true);
   } catch(e){setError(e instanceof Error?e.message:'Không thể tải nhật ký');}
   finally{setAuditBusy(false);}
 }

 function openActionModal(a:Account, action:'lock'|'unlock'|'disable'|'force-logout'){
   // UI safeguard only. The backend is authoritative and checks again in its transaction.
   if (a.id===currentUser.id && (action==='lock'||action==='disable')) {
     setError('Không thể tự khóa hoặc vô hiệu hóa tài khoản quản trị đang dùng.'); return;
   }
   if (a.roles.includes('qtv') && a.status==='active' &&
       (action==='lock' || action==='disable') &&
       (activeQtvCount===null || activeQtvCount<=1)) {
     setError('Không thể khóa hoặc vô hiệu hóa QTV hoạt động cuối cùng.');
     return;
   }
   setError('');
   setModalError('');
   setActionReason('');
   setPendingAction({type:action,account:a});
 }

 async function confirmModalAction(e:React.FormEvent){
   e.preventDefault();
   if (!pendingAction) return;
   const a=pendingAction.account;
   if (pendingAction.type==='reset-link') {
     setBusy(true);setError('');setNotice('');setModalError('');
     try {
       const result=await adminAccountsApi.sendResetLink(a.id);
       setNotice(result.message||'Đã gửi email.');
       setPendingAction(null);
     } catch(err){
       setModalError(err instanceof Error?err.message:'Không thể gửi email');
     } finally{
       setBusy(false);
     }
     return;
   }

   const action=pendingAction.type;
   const trimmed=actionReason.trim();
   if (action!=='force-logout' && (trimmed.length<5 || trimmed.length>500)) {
     setModalError('Phải nhập lý do từ 5 đến 500 ký tự.');
     return;
   }
   if (action==='force-logout' && trimmed.length>500) {
     setModalError('Lý do tối đa 500 ký tự.');
     return;
   }

   const label={lock:'khóa',unlock:'mở khóa',disable:'vô hiệu hóa','force-logout':'buộc đăng xuất'}[action];
   setBusy(true);setError('');setNotice('');setModalError('');
   try {
     const result=await adminAccountsApi.manage(a.id,action,trimmed);
     if(action==='force-logout'){
       const count=Number.isInteger(result.revokedSessions)?result.revokedSessions:null;
       setNotice(count===null
         ? 'Lệnh buộc đăng xuất đã được backend xử lý. Người dùng cần đăng nhập lại khi phiên bị từ chối.'
         : count===0
           ? 'Đã xử lý yêu cầu: không có phiên chưa thu hồi. Tài khoản không bị khóa; người dùng vẫn đăng nhập lại được.'
           : `Đã thu hồi ${count} phiên đăng nhập. Người dùng sẽ được thông báo khi hệ thống kiểm tra phiên (tối đa khoảng 15 giây nếu đang mở ứng dụng). Tài khoản vẫn có thể đăng nhập lại.`);
     } else {
       setNotice(`Đã ${label} tài khoản thành công và ghi audit.`);
     }
     setPendingAction(null);
     setActionReason('');
     await load();
   }catch(err){
     setModalError(err instanceof Error?err.message:'Thao tác thất bại');
   } finally{
     setBusy(false);
   }
 }

 return <div className="space-y-4 text-slate-200">
  <form onSubmit={e=>void invite(e)} className="rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-4 space-y-2.5">
    <h4 className="font-bold">Mời tài khoản nội bộ QTND / QTV qua email</h4>
    <p className="text-xs text-slate-300">Người nhận tự thiết lập mật khẩu qua liên kết 30 phút. QTV không được xem mật khẩu. Cần cấu hình dịch vụ email trước khi dùng.</p>
    <div className="flex flex-wrap gap-2">
      <input required minLength={2} maxLength={150} className="rounded-lg bg-[#090d20] border border-white/20 p-2 text-sm" placeholder="Họ tên" value={inviteName} onChange={e=>setInviteName(e.target.value)}/>
      <input required type="email" className="rounded-lg bg-[#090d20] border border-white/20 p-2 text-sm" placeholder="Email người nhận" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)}/>
      <select aria-label="Vai trò tài khoản mới" className="rounded-lg bg-[#090d20] border border-white/20 p-2 text-sm" value={inviteRole} onChange={e=>setInviteRole(e.target.value as 'qtnd'|'qtv')}><option value="qtnd">QTND</option><option value="qtv">QTV</option></select>
      <button disabled={busy} className="rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-semibold px-3 py-2 text-sm disabled:opacity-50">Gửi lời mời</button>
    </div>
  </form>
  <div className="flex flex-wrap gap-2">
   <input aria-label="Tìm tài khoản" className="rounded-lg bg-[#090d20] border border-white/20 p-2 text-sm flex-1 min-w-44" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Tìm tên, email, điện thoại"/>
   <select aria-label="Vai trò" className="rounded-lg bg-[#090d20] border border-white/20 p-2 text-sm" value={role} onChange={e=>{setRole(e.target.value);setPage(1);}}>
    <option value="">Mọi vai trò</option><option value="student">Học sinh (student)</option><option value="qtnd">QTND</option><option value="qtv">QTV</option>
   </select>
   <select aria-label="Trạng thái" className="rounded-lg bg-[#090d20] border border-white/20 p-2 text-sm" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}>
    <option value="">Mọi trạng thái</option><option value="active">Hoạt động</option><option value="pending">Chờ kích hoạt</option><option value="locked">Bị khóa</option><option value="disabled">Vô hiệu hóa</option><option value="anonymized">Đã ẩn danh</option>
   </select>
   <select aria-label="Sắp xếp" className="rounded-lg bg-[#090d20] border border-white/20 p-2 text-sm" value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}>
    <option value="created_desc">Mới tạo nhất</option>
    <option value="created_asc">Cũ nhất trước</option>
    <option value="name_asc">Tên A–Z</option>
    <option value="email_asc">Email A–Z</option>
    <option value="status_asc">Theo trạng thái</option>
    <option value="last_login_desc">Đăng nhập gần nhất</option>
   </select>
   <button type="button" onClick={()=>void load()} className="rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-semibold px-3 py-2 text-sm">Tải lại</button>
   <button type="button" disabled={auditBusy} onClick={()=>void showAudit()} className="rounded-lg bg-[#090d20] border border-indigo-400/50 px-3 py-2 text-sm font-medium">Xem Audit Log</button>
  </div>
  {error && <p role="alert" className="rounded-lg bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-rose-300 text-sm">{error}</p>}
  {notice && <p role="status" className="rounded-lg bg-emerald-500/15 border border-emerald-500/35 px-3 py-2 text-emerald-300 text-sm">{notice}</p>}
  <div className="overflow-x-auto rounded-xl border border-white/15 bg-[#0b1026]">
   <table className="min-w-full text-xs">
    <thead>
      <tr className="border-b border-white/20 bg-[#090d20] text-left">
        <th className="p-2.5">Tài khoản</th>
        <th className="p-2.5">Vai trò</th>
        <th className="p-2.5">Trạng thái & Lý do</th>
        <th className="p-2.5">Đăng nhập cuối</th>
        <th className="p-2.5">Thao tác</th>
      </tr>
    </thead>
    <tbody>{items.map(a=>{
      const st=STATUS_META[a.status]||{label:a.status,className:'bg-slate-500/20 text-slate-300 border-slate-400/40'};
      return <tr key={a.id} className="border-b border-white/10">
       <td className="p-2.5">
         <div className="font-semibold">{a.full_name}</div>
         <div className="text-slate-400">{a.email||a.phone||a.id}</div>
         <div className="text-[11px] text-slate-500 font-mono">{a.id}</div>
       </td>
       <td className="p-2.5">{a.roles.map(r=>ROLE_LABELS[r]||r).join(', ')}</td>
       <td className="p-2.5 space-y-1">
         <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${st.className}`}>
           {st.label}
         </span>
         {a.lock_reason && (
           <div className="text-[11px] text-rose-300 max-w-xs">Lý do: {a.lock_reason}</div>
         )}
       </td>
       <td className="p-2.5 whitespace-nowrap text-slate-400">
         {a.last_login_at ? new Date(a.last_login_at).toLocaleString('vi-VN') : 'Chưa đăng nhập'}
       </td>
       <td className="p-2.5"><div className="flex flex-wrap gap-1.5">
        {a.status==='active' && a.id!==currentUser.id && !(a.roles.includes('qtv') && (activeQtvCount===null || activeQtvCount<=1)) && <button type="button" disabled={busy} onClick={()=>openActionModal(a,'lock')} className="rounded bg-rose-700 hover:bg-rose-600 text-white font-semibold px-2 py-1 disabled:opacity-50">Khóa</button>}
        {a.status==='locked' && <button type="button" disabled={busy} onClick={()=>openActionModal(a,'unlock')} className="rounded bg-emerald-700 hover:bg-emerald-600 text-white font-semibold px-2 py-1 disabled:opacity-50">Mở khóa</button>}
        {a.status!=='disabled' && a.status!=='anonymized' && a.id!==currentUser.id && !(a.status==='active' && a.roles.includes('qtv') && (activeQtvCount===null || activeQtvCount<=1)) && <button type="button" disabled={busy} onClick={()=>openActionModal(a,'disable')} className="rounded bg-slate-700 hover:bg-slate-600 text-white font-semibold px-2 py-1 disabled:opacity-50">Vô hiệu</button>}
        {a.id===currentUser.id && <span className="text-amber-300 font-medium">Không thể tự khóa/vô hiệu</span>}
        {a.id!==currentUser.id && a.status==='active' && a.roles.includes('qtv') && (activeQtvCount===null || activeQtvCount<=1) && <span title="Hệ thống phải còn ít nhất một QTV hoạt động" className="text-amber-300 font-medium">Bảo vệ QTV cuối cùng</span>}
        {a.email && a.status==='active' && <button type="button" disabled={busy} title="Gửi liên kết đặt lại mật khẩu qua email, QTV không thấy mật khẩu" onClick={()=>openResetModal(a)} className="rounded bg-cyan-800 hover:bg-cyan-700 text-white font-semibold px-2 py-1 disabled:opacity-50">Gửi link đặt lại MK</button>}
        {a.status==='active' && <button type="button" title="Thu hồi các phiên hiện tại; tài khoản có thể đăng nhập lại" disabled={busy} onClick={()=>openActionModal(a,'force-logout')} className="rounded bg-indigo-700 hover:bg-indigo-600 text-white font-semibold px-2 py-1 disabled:opacity-50">Buộc đăng xuất</button>}
       </div></td>
      </tr>;
    })}</tbody>
   </table>
  </div>
  <div className="flex gap-3 items-center text-xs">
    <span>Tổng: {total}</span>
    <button type="button" className="rounded bg-[#090d20] border border-white/20 px-2.5 py-1 disabled:opacity-50" disabled={busy||page<=1} onClick={()=>setPage(p=>p-1)}>Trước</button>
    <span>Trang {page}</span>
    <button type="button" className="rounded bg-[#090d20] border border-white/20 px-2.5 py-1 disabled:opacity-50" disabled={busy||page*20>=total} onClick={()=>setPage(p=>p+1)}>Sau</button>
  </div>
  {auditLoaded && <section className="rounded-xl border border-white/15 bg-[#0b1026] p-3 space-y-2">
    <div className="flex items-center justify-between">
      <h4 className="font-semibold">Nhật ký quản trị (100 sự kiện gần nhất)</h4>
      <button type="button" disabled={auditBusy} onClick={()=>void showAudit()} className="text-indigo-300 underline">Làm mới</button>
    </div>
    <div className="overflow-x-auto max-h-80 overflow-y-auto"><table className="min-w-full text-xs">
      <thead><tr className="text-left border-b border-white/20"><th className="p-2">Thời điểm</th><th className="p-2">Thao tác</th><th className="p-2">QTV thực hiện (ID)</th><th className="p-2">Tài khoản mục tiêu (ID)</th><th className="p-2">Lý do / Phiên thu hồi</th></tr></thead>
      <tbody>{auditItems.filter(e=>e.action.startsWith('ADMIN_ACCOUNT_') || e.action==='FIRST_QTV_BOOTSTRAP').map(e=><tr key={e.id} className="border-b border-white/10">
        <td className="p-2 whitespace-nowrap">{new Date(e.created_at).toLocaleString('vi-VN')}</td>
        <td className="p-2">{e.action}</td><td className="p-2 break-all">{e.actor_id}</td><td className="p-2 break-all">{e.target_id}</td>
        <td className="p-2">{String(e.details?.reason ?? '')}{typeof e.details?.revokedSessions==='number' ? ` • ${e.details.revokedSessions} phiên` : ''}</td>
      </tr>)}</tbody>
    </table></div>
  </section>}

  {pendingAction && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="admin-account-modal-title">
      <form onSubmit={e=>void confirmModalAction(e)} className="scholyx-modal-surface w-full max-w-md rounded-2xl bg-[#090d20] border border-white/20 p-5 space-y-4 shadow-2xl">
        <h4 id="admin-account-modal-title" className="text-base font-bold">
          {pendingAction.type==='lock' && 'Khóa tài khoản'}
          {pendingAction.type==='unlock' && 'Mở khóa tài khoản'}
          {pendingAction.type==='disable' && 'Xác nhận vô hiệu hóa tài khoản'}
          {pendingAction.type==='force-logout' && 'Xác nhận buộc đăng xuất'}
          {pendingAction.type==='reset-link' && 'Gửi liên kết đặt lại mật khẩu'}
        </h4>
        <div className="text-xs text-slate-300 space-y-1">
          <p><strong>Đối tượng:</strong> {pendingAction.account.full_name} ({pendingAction.account.email || pendingAction.account.phone || pendingAction.account.id})</p>
          {pendingAction.type==='disable' && (
            <p className="text-rose-300">Tài khoản sẽ bị vô hiệu hóa và thu hồi mọi phiên đang hoạt động. Lịch sử học tập, giao dịch và audit log vẫn được giữ nguyên.</p>
          )}
          {pendingAction.type==='force-logout' && (
            <p>Toàn bộ phiên hiện tại của tài khoản sẽ bị thu hồi ngay lập tức. Tài khoản không bị khóa và vẫn có thể đăng nhập lại.</p>
          )}
          {pendingAction.type==='reset-link' && (
            <p>Hệ thống sẽ gửi liên kết đặt lại mật khẩu dùng một lần (hiệu lực 30 phút) tới email <strong>{pendingAction.account.email}</strong>. QTV không xem hoặc biết mật khẩu mới.</p>
          )}
        </div>
        {pendingAction.type!=='reset-link' && (
          <div className="space-y-1">
            <label htmlFor="admin-action-reason" className="block text-xs font-semibold">
              {pendingAction.type==='force-logout' ? 'Lý do buộc đăng xuất (tùy chọn, tối đa 500 ký tự)' : 'Lý do thực hiện (bắt buộc, 5–500 ký tự)'}
            </label>
            <textarea
              id="admin-action-reason"
              rows={3}
              required={pendingAction.type!=='force-logout'}
              maxLength={500}
              value={actionReason}
              onChange={e=>setActionReason(e.target.value)}
              placeholder="Nhập lý do rõ ràng để lưu vào Audit Log..."
              className="w-full rounded-xl bg-[#0b1026] border border-white/20 p-2.5 text-sm"
            />
            <div className="text-[11px] text-slate-400 text-right">{actionReason.trim().length}/500 ký tự</div>
          </div>
        )}
        {modalError && <p role="alert" className="text-xs text-rose-300">{modalError}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" disabled={busy} onClick={()=>{setPendingAction(null);setModalError('');}} className="rounded-lg bg-[#0b1026] border border-white/20 px-3 py-1.5 text-xs font-semibold disabled:opacity-50">
            Hủy
          </button>
          <button type="submit" disabled={busy} className={`rounded-lg px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50 ${pendingAction.type==='unlock'?'bg-emerald-700 hover:bg-emerald-600':pendingAction.type==='lock'||pendingAction.type==='disable'?'bg-rose-700 hover:bg-rose-600':'bg-indigo-700 hover:bg-indigo-600'}`}>
            {busy ? 'Đang xử lý...' : 'Xác nhận'}
          </button>
        </div>
      </form>
    </div>
  )}
 </div>;
}
