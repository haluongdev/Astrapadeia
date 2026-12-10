import React,{useEffect,useState} from 'react';
import { systemSettingsApi, vipManagementApi } from '../services/adminApi';
import { aiApi } from '../services/aiApi';
const field='bg-slate-900 border border-white/20 rounded px-3 py-2 text-white text-sm';
const money=(x:unknown)=>Number(x||0).toLocaleString('vi-VN')+' ₫';
export function SYSSettingsReal(){
 const [items,setItems]=useState<any[]>([]),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [aiProvider,setAiProvider]=useState<'gemini'|'openai'>('gemini');
 const [aiModel,setAiModel]=useState('gemini-2.5-flash');
 const [aiKey,setAiKey]=useState('');
 const [aiInfo,setAiInfo]=useState<{configured:boolean;maskedKey:string;source:string;pythonAiReachable:boolean}|null>(null);
 const [aiTestMsg,setAiTestMsg]=useState('');
 const [aiTesting,setAiTesting]=useState(false);

 const refresh=()=>{
  systemSettingsApi.list().then(d=>{setItems(d.items||[]);setError('');}).catch(e=>setError(String(e)));
  aiApi.getConfig().then(c=>{
   setAiProvider(c.provider==='openai'?'openai':'gemini');
   setAiModel(c.model||'gemini-2.5-flash');
   setAiInfo({configured:c.configured,maskedKey:c.maskedKey,source:c.source,pythonAiReachable:c.pythonAiReachable});
  }).catch(()=>{});
 };
 useEffect(()=>{refresh();},[]);
 const labels:Record<string,string>={registration_enabled:'Cho phép đăng ký',minimum_password_length:'Độ dài mật khẩu tối thiểu',ai_enabled:'Bật AI',vip_sales_enabled:'Cho phép bán PRE',session_idle_minutes:'Thời gian phiên (phút)'};
 return <div className="space-y-4 text-white"><h3 className="font-bold">Cấu hình hệ thống</h3>
 <p className="text-amber-200 text-sm">Công tắc đăng ký, độ dài mật khẩu, thời gian phiên và công tắc AI được áp dụng trực tiếp trên máy chủ.</p>
 {error&&<p role="alert" className="text-red-300">{error}</p>}{message&&<p className="text-green-300">{message}</p>}
 {items.map(row=><div className="flex flex-wrap gap-3 justify-between border border-white/10 rounded p-3" key={row.key}>
 <div>{labels[row.key]||row.key}<p className="text-xs text-slate-400">{['registration_enabled','minimum_password_length','ai_enabled','session_idle_minutes'].includes(row.key)?'Đang áp dụng':'Lưu cấu hình'}</p></div>
 <div className="flex gap-2">{typeof row.value==='boolean'?<select className={field} value={String(row.value)} onChange={e=>setItems(v=>v.map(i=>i.key===row.key?{...i,value:e.target.value==='true'}:i))}><option value="true">Bật</option><option value="false">Tắt</option></select>:
 <input className={field+' w-24'} type="number" value={row.value} onChange={e=>setItems(v=>v.map(i=>i.key===row.key?{...i,value:Number(e.target.value)}:i))}/>}
 <button className={field} onClick={async()=>{try{const d=await systemSettingsApi.update(row.key,row.value);setMessage(d.applied?'Đã lưu và áp dụng':'Đã lưu');refresh();}catch(e){setError(String(e));}}}>Lưu</button></div>
 </div>)}

 <div className="border border-cyan-500/30 rounded-xl p-4 space-y-3 bg-slate-900/60">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h4 className="font-bold text-cyan-300">Cấu hình AI Thật (API Key LLM &amp; Python RAG)</h4>
   <span className={`text-xs px-2 py-0.5 rounded-full ${aiInfo?.configured?'bg-emerald-500/20 text-emerald-300':'bg-amber-500/20 text-amber-300'}`}>
    {aiInfo?.configured?`Đã cấu hình (${aiInfo.maskedKey} • ${aiInfo.source})`:'Chưa có API Key'}
   </span>
  </div>
  <p className="text-xs text-slate-400">
   Python Vector RAG (:8001): <strong className={aiInfo?.pythonAiReachable?'text-emerald-300':'text-slate-300'}>{aiInfo?.pythonAiReachable?'Đang hoạt động':'Chưa bật (dùng LLM API trực tiếp + RAG PostgreSQL)'}</strong>
  </p>
  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
   <select className={field} value={aiProvider} onChange={e=>{const p=e.target.value==='openai'?'openai':'gemini';setAiProvider(p);setAiModel(p==='openai'?'gpt-4o-mini':'gemini-2.5-flash');}}>
    <option value="gemini">Google Gemini API</option>
    <option value="openai">OpenAI / Tương thích OpenAI</option>
   </select>
   <input className={field} placeholder="Model (vd: gemini-2.5-flash)" value={aiModel} onChange={e=>setAiModel(e.target.value)}/>
   <input className={field} type="password" placeholder="Dán API Key mới (AIza... hoặc sk-...)" value={aiKey} onChange={e=>setAiKey(e.target.value)}/>
  </div>
  <div className="flex flex-wrap gap-2">
   <button className={field+' bg-cyan-700/60 border-cyan-400/40'} onClick={async()=>{
    try{
     await aiApi.updateConfig({provider:aiProvider,model:aiModel,apiKey:aiKey||undefined});
     setAiKey('');setAiTestMsg('Đã lưu cấu hình API Key AI vào máy chủ.');refresh();
    }catch(e){setError(String(e));}
   }}>Lưu API Key AI</button>
   <button className={field} disabled={aiTesting} onClick={async()=>{
    setAiTesting(true);setAiTestMsg('');
    try{
     const r=await aiApi.testConfig({provider:aiProvider,model:aiModel,apiKey:aiKey||undefined});
     setAiTestMsg(r.ok?`[PASS] ${r.message} Phản hồi: "${r.reply}"`:`[FAIL] ${r.message}`);
    }catch(e){setAiTestMsg(String(e));}
    finally{setAiTesting(false);}
   }}>{aiTesting?'Đang kiểm tra...':'Kiểm tra kết nối AI thật'}</button>
  </div>
  {aiTestMsg&&<p className="text-xs text-cyan-200">{aiTestMsg}</p>}
 </div>
 </div>;
}

export function SYSVipReal(){
 const [plans,setPlans]=useState<any[]>([]),[tx,setTx]=useState<any[]>([]),[demoTx,setDemoTx]=useState<any[]>([]),[stale,setStale]=useState<any[]>([]);
 const [report,setReport]=useState<any>(null),[error,setError]=useState(''),[msg,setMsg]=useState(''),[status,setStatus]=useState(''),[search,setSearch]=useState('');
 const [name,setName]=useState(''),[days,setDays]=useState(30),[price,setPrice]=useState(0),[desc,setDesc]=useState('');
 const [editing,setEditing]=useState(''),[editName,setEditName]=useState(''),[editDays,setEditDays]=useState(30),[editPrice,setEditPrice]=useState(0),[editDesc,setEditDesc]=useState('');
 const [benefits,setBenefits]=useState('{"ai":true}'),[limits,setLimits]=useState('{"aiPerDay":50}');
 const reload=async()=>{try{
 const [p,t,r,q,d]=await Promise.all([vipManagementApi.listPlans(),vipManagementApi.transactionsDetailed({status,account:search}),vipManagementApi.reportFull(),vipManagementApi.reconciliation(),vipManagementApi.demoTransactions()]);
 setPlans(p.items||[]);setTx(t.items||[]);setDemoTx(d.items||[]);setReport(r);setStale(q.items||[]);setError('');
 }catch(e){setError(String(e));}};
 useEffect(()=>{reload();},[status]);
 const run=async(action:()=>Promise<any>,success:string)=>{setError('');setMsg('');try{await action();setMsg(success);await reload();}catch(e){setError(String(e));}};
 const edit=(p:any)=>{setEditing(p.id);setEditName(p.name);setEditDays(p.duration_days);setEditPrice(Number(p.price_vnd));setEditDesc(p.description||'');
 setBenefits(JSON.stringify(p.benefits?.features||{},null,2));setLimits(JSON.stringify(p.benefits?.limits||{},null,2));};
 const saveEdit=()=>run(async()=>{
 await vipManagementApi.updatePlan(editing,{name:editName,durationDays:Number(editDays),priceVnd:Number(editPrice),description:editDesc});
 await vipManagementApi.updatePlanBenefits(editing,JSON.parse(benefits),JSON.parse(limits));
 setEditing('');
 },'Đã lưu gói và quyền lợi. Hai thao tác được ghi audit riêng.');
 return <div className="space-y-6 text-white">
 <h3 className="font-bold text-lg">Quản lý gói PRE & giao dịch — PostgreSQL</h3>
 <p className="text-amber-200 text-sm">Chưa kết nối cổng thanh toán. Không thể đối soát tự động hoặc thu tiền thật. Các giao dịch chờ quá 15 phút được liệt kê để điều tra, không tự chuyển thành đã thanh toán.</p>
 {error&&<p role="alert" className="text-red-300">{error}</p>}{msg&&<p role="status" className="text-green-300">{msg}</p>}
 <button className={field} onClick={reload}>Tải lại dữ liệu</button>
 <section className="border border-white/10 rounded-xl p-4 space-y-3"><h4 className="font-semibold">1. Tạo gói PRE</h4>
 <div className="flex flex-wrap gap-2"><input className={field} placeholder="Tên gói" value={name} onChange={e=>setName(e.target.value)}/>
 <input className={field+' w-24'} aria-label="Số ngày" type="number" value={days} onChange={e=>setDays(Number(e.target.value))}/>
 <input className={field+' w-36'} aria-label="Giá VND" type="number" value={price} onChange={e=>setPrice(Number(e.target.value))}/>
 <input className={field} placeholder="Mô tả" value={desc} onChange={e=>setDesc(e.target.value)}/></div>
 <button className={field} onClick={()=>run(()=>vipManagementApi.createPlan({name,durationDays:days,priceVnd:price,description:desc,benefits:{}}),'Đã tạo gói. Chọn Sửa để thiết lập quyền lợi và hạn mức.')}>Tạo gói</button>
 <h4 className="font-semibold">Danh sách gói ({plans.length})</h4>
 {plans.map(p=><div key={p.id} className="border border-white/10 rounded p-3 space-y-2"><div className="flex flex-wrap justify-between gap-2">
 <div><b>{p.name}</b><p className="text-xs text-slate-400">{p.duration_days} ngày · {money(p.price_vnd)} · {p.active?'Bật bán':'Tắt bán'}</p></div>
 <div className="flex gap-2"><button className={field} onClick={()=>edit(p)}>Sửa gói</button>
 <button className={field} onClick={()=>run(()=>vipManagementApi.updatePlan(p.id,{active:!p.active}),p.active?'Đã tắt bán':'Đã bật trạng thái gói; cổng thanh toán chưa tích hợp')}>{p.active?'Tắt':'Bật'}</button></div></div>
 {editing===p.id&&<div className="space-y-2 border-t border-white/10 pt-2">
 <div className="flex flex-wrap gap-2"><input className={field} value={editName} onChange={e=>setEditName(e.target.value)} aria-label="Sửa tên"/>
 <input className={field+' w-24'} type="number" value={editDays} onChange={e=>setEditDays(Number(e.target.value))} aria-label="Sửa ngày"/>
 <input className={field+' w-36'} type="number" value={editPrice} onChange={e=>setEditPrice(Number(e.target.value))} aria-label="Sửa giá"/>
 <input className={field} value={editDesc} onChange={e=>setEditDesc(e.target.value)} aria-label="Sửa mô tả"/></div>
 <p className="text-xs text-slate-400">Quyền lợi dạng JSON boolean. Hạn mức dạng JSON số nguyên không âm.</p>
 <div className="flex flex-wrap gap-2"><label className="text-xs">Quyền lợi<textarea rows={3} className={field+' block w-60'} value={benefits} onChange={e=>setBenefits(e.target.value)}/></label>
 <label className="text-xs">Hạn mức<textarea rows={3} className={field+' block w-60'} value={limits} onChange={e=>setLimits(e.target.value)}/></label></div>
 <div className="flex gap-2"><button className={field} onClick={saveEdit}>Lưu</button><button className={field} onClick={()=>setEditing('')}>Hủy</button></div>
 </div>}</div>)}
 </section>
 <section className="border border-white/10 rounded-xl p-4 space-y-3"><h4 className="font-semibold">2. Giao dịch & đối soát</h4>
 <div className="flex flex-wrap gap-2"><select className={field} value={status} onChange={e=>setStatus(e.target.value)}><option value="">Mọi trạng thái</option>{['pending','paid','failed','cancelled','refunded'].map(s=><option key={s}>{s}</option>)}</select>
 <input className={field} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Lọc email"/><button className={field} onClick={reload}>Lọc</button></div>
 <p className="text-amber-200 text-xs">Có {stale.length} giao dịch pending quá 15 phút cần đối soát với nhà cung cấp. Chưa thể chốt tự động khi chưa tích hợp cổng.</p>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">Thời gian</th><th className="text-left">Email / Gói</th><th>Trạng thái</th><th className="text-right">Giá</th><th>Nhà cung cấp</th></tr></thead><tbody>
 {tx.map(t=><tr key={t.id} className="border-t border-white/10"><td>{String(t.created_at||'').slice(0,16)}</td><td>{t.email}<p className="text-xs">{t.plan_name}</p></td><td className="text-center">{t.status}</td><td className="text-right">{money(t.amount_vnd)}</td><td>{t.provider_transaction_id||t.provider}</td></tr>)}
 </tbody></table></div>{!tx.length&&<p className="text-slate-400">Chưa có giao dịch hợp lệ trong database.</p>}
 <div className="mt-4 border-t border-white/10 pt-3 space-y-2">
 <h5 className="font-semibold text-amber-200">Giao dịch mô phỏng Học sinh ({demoTx.length}) — không tính doanh thu</h5>
 <p className="text-xs text-slate-400">Dữ liệu mô phỏng được lưu riêng, không xác nhận thanh toán ngân hàng, không tự kích hoạt PRE thật.</p>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">Thời gian</th><th className="text-left">Học sinh / mã</th><th>Trạng thái</th><th className="text-right">Số tiền mô phỏng</th><th>Phương thức</th></tr></thead>
 <tbody>{demoTx.filter(t=>(!search||String(t.email||'').toLowerCase().includes(search.toLowerCase()))&&(!status||t.status===status)).map(t=><tr className="border-t border-white/10" key={t.id}>
 <td>{String(t.created_at||'').slice(0,16)}</td><td>{t.email}<p className="text-xs">{t.client_reference} · {t.plan_name}</p></td>
 <td className="text-center">{t.status==='simulated'?'Mô phỏng hoàn tất': 'Chờ mô phỏng'}</td>
 <td className="text-right">{money(t.amount_vnd)}</td><td>{t.payment_method}</td></tr>)}</tbody></table></div>
 </div>
 </section>
 <section className="border border-white/10 rounded-xl p-4 space-y-3"><h4 className="font-semibold">3. Báo cáo doanh thu và chuyển đổi</h4>
 <p className="text-sm">Học sinh active: {report?.conversion?.total_students??'—'} · PRE active: {report?.conversion?.active_pre??'—'} · Chuyển đổi: {report?.conversion?.conversion_pct??'—'}%</p>
 <div className="flex flex-wrap gap-6"><div><b>Doanh thu theo ngày</b>{(report?.daily||[]).map((r:any)=><p key={r.period} className="text-sm">{r.period}: {money(r.revenue_vnd)} ({r.transactions})</p>)}</div>
 <div><b>Doanh thu theo tháng</b>{(report?.monthly||[]).map((r:any)=><p key={r.period} className="text-sm">{r.period}: {money(r.revenue_vnd)} ({r.transactions})</p>)}</div></div>
 <p className="text-xs text-amber-200">{report?.note}</p></section>
 </div>;
}
