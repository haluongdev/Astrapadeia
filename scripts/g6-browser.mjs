import { chromium, expect } from '../frontend/node_modules/@playwright/test/index.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const {QTND_FRONTEND: ui, QTND_BACKEND: api, QTND_SOCKET: sock, QTND_PSQL: psql, QTND_EVIDENCE: evidence, QTND_FIXTURE_PASSWORD: password}=process.env;
assert.match(sock,/^\/tmp\/sxg4\.[a-zA-Z0-9]+$/);
assert.equal(ui,'http://127.0.0.1:46173'); assert.equal(api,'http://127.0.0.1:46400');
const sql = query => execFileSync(psql,['-XAt','-v','ON_ERROR_STOP=1','-h',sock,'-p','55484','-U','g4_owner','-d','qtnd_g4_test','-c',`BEGIN READ ONLY; ${query}; COMMIT;`],{env:{PATH:process.env.PATH},encoding:'utf8'}).trim().split('\n').filter(x=>!['BEGIN','COMMIT'].includes(x)).join('\n');
const quote=x=>`'${String(x).replaceAll("'","''")}'`;
const json=query=>JSON.parse(sql(query));
const browser=await chromium.launch({args:['--no-sandbox']});
const native=[];
const cases=[];
async function context(role, viewport={width:1440,height:900}) {
  const c=await browser.newContext({viewport, serviceWorkers:'block'});
  await c.route('**/*',r=>[ui,api].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
  const p=await c.newPage(); p.setDefaultTimeout(6500);
  p.on('response',r=>{const u=new URL(r.url());if(u.origin===api) native.push(`${role} ${r.request().method()} ${u.pathname} ${r.status()}`)});
  return [c,p];
}
async function login(c,p,role) {
  await p.goto(`${ui}/#/auth/login`);
  await p.getByPlaceholder('tenban@gmail.com hoặc vip1.hocsinh@scholyx.edu.vn').fill(`${role}@fixture-g6.example`);
  await p.getByPlaceholder('Tối thiểu 8 ký tự').fill(password);
  await uiRequest(p,p.getByRole('button',{name:'Đăng Nhập Vào Astrapeidia'}),'/api/auth/login','POST');
  assert((await c.cookies(api)).some(x=>x.name==='sx_session'&&x.httpOnly));
  const me=await c.request.get(`${api}/api/auth/me`); assert.equal(me.status(),200); assert.equal((await me.json()).user.role,role);
}
async function uiRequest(p,button,path,method, status=200) {
  const [result]=await Promise.all([p.waitForResponse(r=>new URL(r.url()).origin===api && new URL(r.url()).pathname===path && r.request().method()===method,{timeout:8500}),button.click()]);
  assert.equal(result.status(),status,`${method} ${path}: ${await result.text()}`);
  return result.json();
}
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const editor=s=>s.getByRole('textbox',{name:/dữ liệu JSON/});
const base='/api/cms/qtnd';
const rag='/api/ai/rag';
const go=(p,segment)=>p.goto(`${ui}/#/cms/${segment}`);
async function save(p,s,body,path,method='POST',status=200,create=false) {
  if(create) await btn(s,'Tạo mới').click();
  await editor(s).fill(JSON.stringify(body));
  return uiRequest(p,btn(s,'Lưu trên máy chủ'),path,method,status);
}
const rows=(p,name)=>p.getByRole('region',{name,exact:true});
const shot=(p,name)=>p.screenshot({path:`${evidence}/${name}.png`,animations:'disabled'});
async function check(name,p,run) {
  try {await run();cases.push({name,status:'PASS'});console.log(`PASS ${name}`);}
  catch(e){const error=String(e.message).replaceAll(password,'[redacted]');cases.push({name,status:'FAIL',error}); console.log(`FAIL ${name}: ${error}`);await shot(p,`failed-${name}`).catch(()=>{});}
}
const [c,p]=await context('qtnd');
const [student,sp]=await context('student');
const tracked={};
try {
await check('01-real-login',p,async()=>{await login(c,p,'qtnd');tracked.qtnd=true;await login(student,sp,'student');tracked.student=true;});
if(tracked.qtnd){
await check('F1-main-navigation',p,async()=>{
 for (const [width,height] of [[1440,900],[768,1024],[390,844]]) {
  await p.setViewportSize({width,height});
  for (const [route,label,marker] of [['lessons','Soạn Bài Học','Tìm bài giảng'],['questions','Ngân Hàng Câu Hỏi','Ngân hàng câu hỏi — PostgreSQL'],['matrix','Ma Trận & AI','Ma trận đề thi — PostgreSQL'],['rag','Kho Tri Thức RAG','Tài liệu RAG — PostgreSQL']]) {
   if(width<1024) await btn(p,'Menu chính').click();
   await btn(p,label).click(); await expect(p).toHaveURL(new RegExp(`/cms/${route}$`));
   const panel=p.getByRole('region',{name:'Nội dung quản trị'});
   const target=route==='lessons'?panel.getByRole('textbox',{name:marker}):panel.getByRole('heading',{name:marker});
   await expect(target).toBeVisible(); await expect(p.getByRole('tablist',{name:'Phân hệ quản trị nội dung'})).toHaveCount(0);
   await p.reload(); await expect(target).toBeVisible();
   if(width<1024) await btn(p,'Menu chính').click();
   await expect(btn(p,label)).toHaveAttribute('data-active','true');
   if(width<1024) await btn(p,'Menu chính').click();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await shot(p,`F1-${width}`);
 }
 await p.setViewportSize({width:1440,height:900});
});
await check('02-lesson-autosave-reload',p,async()=>{
  await go(p,'lessons');const filter=p.getByRole('textbox',{name:'Tìm bài giảng'}); await filter.fill('Fixture Published');
  const open=btn(p,'Mở biên tập & Tài nguyên');await open.click();
  await uiRequest(p,btn(p,'Mở / tạo bản nháp độc lập'),'/api/cms/lessons/g4-pre-migration/revisions/draft','POST');
  const markdown=p.getByRole('textbox',{name:'Nội dung Markdown'});
  const path='/api/cms/lessons/g4-pre-migration/revisions/draft';
  const [r]=await Promise.all([p.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='PUT'),markdown.fill('Nội dung nháp G6 qua Chromium')]);assert.equal(r.status(),200);
  assert.equal(sql("SELECT snapshot #>> '{document,content}' FROM cms_lesson_revisions WHERE lesson_id='g4-pre-migration' AND state='draft'"),'Nội dung nháp G6 qua Chromium');
  assert.equal(sql("SELECT noi_dung FROM bai_giang WHERE ma_bai_giang='g4-pre-migration'"),'Legacy');
  await p.reload();await filter.fill('Fixture Published');await open.click();await uiRequest(p,btn(p,'Mở / tạo bản nháp độc lập'),path,'GET');await expect(markdown).toHaveValue('Nội dung nháp G6 qua Chromium');await shot(p,'lesson-reload');
});
await check('03-bank-crud',p,async()=>{
  await go(p,'questions'); const s=rows(p,'Ngân hàng câu hỏi');
  await expect(s.getByText('Không có bản ghi.')).toBeVisible();
  const b={title:'G6 Bank',subjectId:'TOAN',tier:'free',status:'active'};
  const item=(await save(p,s,b,`${base}/banks`,'POST',200,true)).item; tracked.bank=item.ma_ngan_hang;
  const path=`${base}/banks/${tracked.bank}`;
  await uiRequest(p,btn(s,'G6 Bank — active'),path,'GET');
  await save(p,s,{...b,title:'G6 Bank Updated',expectedVersion:1},path,'PUT');
  assert.equal(sql(`SELECT ten_ngan_hang||':'||phien_ban FROM ngan_hang_cau_hoi WHERE ma_ngan_hang=${quote(tracked.bank)}`),'G6 Bank Updated:2');
});
if(tracked.bank){
const q={bankId:tracked.bank,topicId:'TOAN_KSHS',format:'nhieu_lua_chon',level:'biet',options:['Một','Hai','Ba','Bốn'],answer:0,explanation:'Giải thích fixture G6',tier:'free',status:'draft'};
for(const [format,data,answer] of [
 ['nhieu_lua_chon',{answer:1},{index:1}],['dung_sai',{answer:[true,false,true,false]},{menh_de:{a:true,b:false,c:true,d:false}}],['tra_loi_ngan',{answer:'3.14',tolerance:0.01},{gia_tri:'3.14'}]]) {
 await check(`04-question-${format}`,p,async()=>{
  await go(p,'questions');const s=rows(p,'Câu hỏi');await rows(p,'Ngân hàng câu hỏi').or(s).waitFor();if(await rows(p,'Ngân hàng câu hỏi').isVisible()) await btn(rows(p,'Ngân hàng câu hỏi'),'Câu hỏi').click();
  const draft={...q,...data,format,content:`Câu G6 ${format}`};if(format==='tra_loi_ngan') delete draft.options;
  const item=(await save(p,s,draft,`${base}/questions`,'POST',200,true)).item;const id=item.ma_cau_hoi;const path=`${base}/questions/${id}`;
  assert.equal(sql(`SELECT trang_thai FROM cau_hoi WHERE ma_cau_hoi=${quote(id)}`),'draft');
  const changed={...draft,expectedVersion:1,content:`${draft.content} chỉnh sửa`};
  if(format==='nhieu_lua_chon'){
    for(const imageUrl of ['http://fixture-g6.example/img.png','not-a-url']){await save(p,s,{...changed,imageUrl},path,'PUT',400);await expect(s.getByRole('alert')).toBeVisible();}
    changed.imageUrl='https://fixture-g6.example/fixture.png';
  }
  await save(p,s,changed,path,'PUT');
  await btn(s,'Xem trước câu hỏi').click();await expect(s.getByRole('article').getByText(changed.content)).toBeVisible();
  await expect(s.getByRole('article').getByText(changed.explanation)).toBeVisible();
  await save(p,s,{...changed,status:'published',explanation:'',expectedVersion:2},path,'PUT',400);
  await save(p,s,{...changed,status:'published',expectedVersion:2},path,'PUT');
  const saved=json(`SELECT row_to_json(q) FROM (SELECT trang_thai,da_duyet,phien_ban,du_lieu_cau_hoi,dap_an_dung,loi_giai,sai_so_cho_phep FROM cau_hoi WHERE ma_cau_hoi=${quote(id)}) q`);
  assert.equal(saved.trang_thai,'published');assert.equal(saved.da_duyet,true);assert.equal(saved.phien_ban,3);assert.deepEqual(saved.dap_an_dung,answer);assert.equal(saved.loi_giai,q.explanation);
  if(format==='nhieu_lua_chon'){assert.deepEqual(saved.du_lieu_cau_hoi.phuong_an,q.options);assert.equal(saved.du_lieu_cau_hoi.imageUrl,changed.imageUrl);tracked.mcq=id;}
  if(format==='dung_sai') assert.deepEqual(saved.du_lieu_cau_hoi.menh_de.map(x=>x.id),['a','b','c','d']);
  if(format==='tra_loi_ngan') assert.equal(saved.sai_so_cho_phep,0.01);
  await shot(p,`question-${format}`);
 });
}
await check('05-import-preview-apply-replay',p,async()=>{
 await go(p,'questions');const s=rows(p,'Câu hỏi');await rows(p,'Ngân hàng câu hỏi').or(s).waitFor();if(await rows(p,'Ngân hàng câu hỏi').isVisible())await btn(rows(p,'Ngân hàng câu hỏi'),'Câu hỏi').click();
 const row={...q,topicId:'TOAN_NT',content:'Câu G6 import'}; const list=[row,row,{...row,answer:10}];
 await s.getByRole('textbox',{name:/Import JSON/}).fill(JSON.stringify(list));
 const count=()=>sql(`SELECT count(*) FROM cau_hoi WHERE ma_ngan_hang=${quote(tracked.bank)}`); const before=Number(count());
 const preview=await uiRequest(p,btn(s,'Kiểm tra từng dòng'),`${base}/questions/import/preview`,'POST');assert.deepEqual(preview.items.map(x=>x.state),['ready','duplicate','invalid']);assert.equal(Number(count()),before);
 const first=await uiRequest(p,btn(s,'Import nháp'),`${base}/questions/import`,'POST');assert.deepEqual(first.items.map(x=>x.state),['imported','duplicate','invalid']);assert.equal(Number(count()),before+1);
 tracked.imported=first.items[0].id;
 const again=await uiRequest(p,btn(s,'Import nháp'),`${base}/questions/import`,'POST');assert.deepEqual(again.items.map(x=>x.state),['duplicate','duplicate','invalid']);assert.equal(Number(count()),before+1);
 assert.equal(sql(`SELECT trang_thai FROM cau_hoi WHERE ma_cau_hoi=${quote(tracked.imported)}`),'draft');await shot(p,'import-replay');
 await s.getByRole('textbox',{name:/Import JSON/}).fill(JSON.stringify([{...row,content:'G6 TEST: inserted before error'},{...row,content:'G6 TEST: import SQL rollback'}]));
 await uiRequest(p,btn(s,'Import nháp'),`${base}/questions/import`,'POST',500);
 assert.equal(Number(count()),before+1);assert.equal(sql("SELECT count(*) FROM cau_hoi WHERE noi_dung LIKE 'G6 TEST:%'"),'0');
});
}
await check('06-matrix-strict-cas-shortage',p,async()=>{
 assert(tracked.mcq,'Prerequisite: published MCQ');
 await go(p,'matrix');const s=rows(p,'Ma trận đề thi');
 const m={title:'G6 Matrix',subjectId:'TOAN',duration:30,examType:'thi_thu',passCents:25,status:'active',criteria:[{topicId:'TOAN_KSHS',format:'nhieu_lua_chon',level:'biet',count:1,pointCents:75}]};
 const item=(await save(p,s,m,`${base}/matrices`,'POST',200,true)).item;
 const path=`${base}/matrices/${item.ma_khuon}`;await uiRequest(p,btn(s,'G6 Matrix — active'),path,'GET');
 await s.getByRole('textbox',{name:'Tên đề sinh'}).fill('G6 strict');
 const gen=btn(s,'Sinh đề nháp nghiêm ngặt / thử lại');
 const first=await uiRequest(p,gen,`${path}/generate`,'POST');tracked.exam=first.examId;
 const replay=await uiRequest(p,gen,`${path}/generate`,'POST');assert.equal(replay.examId,first.examId);assert.equal(replay.replayed,true);
 const where=`WHERE ma_de=${quote(first.examId)}`;const snap=()=>sql(`SELECT quy_tac_cham_diem->'matrixSnapshot' FROM de_thi ${where}`);const before=snap();assert(before&&before!=='null');
 assert.equal(sql(`SELECT ma_cau_hoi||':'||diem_toi_da FROM cau_hoi_trong_de ${where}`),`${tracked.mcq}:0.75`);
 assert.equal(sql(`SELECT trang_thai FROM de_thi ${where}`),'draft');
 const matrixSql=()=>sql(`SELECT to_jsonb(m) FROM khuon_mau_de m WHERE ma_khuon=${quote(item.ma_khuon)}`);
 const critSql=()=>sql(`SELECT jsonb_agg(to_jsonb(t)) FROM tieu_chi_ma_tran t WHERE ma_khuon=${quote(item.ma_khuon)}`);
 const original=[matrixSql(),critSql()];
 for(const criteria of [[],[m.criteria[0],m.criteria[0]],[{...m.criteria[0],count:0}]]) await save(p,s,{...m,expectedVersion:1,criteria},path,'PUT',400);
 await save(p,s,{...m,title:'G6 matrix should roll back',expectedVersion:1,criteria:[{...m.criteria[0],count:17}]},path,'PUT',500);
 assert.deepEqual([matrixSql(),critSql()],original);
 await save(p,s,{...m,expectedVersion:1,criteria:[{...m.criteria[0],count:5}]},path,'PUT');
 await save(p,s,{...m,expectedVersion:1},path,'PUT',409);
 await editor(s).fill(JSON.stringify({...m,expectedVersion:2}));
 await btn(s,'Bắt đầu lượt sinh mới').click();
 const fail=await uiRequest(p,gen,`${path}/generate`,'POST',409);assert.equal(fail.code,'MATRIX_SHORTAGE');assert(fail.details);await expect(s.getByRole('alert')).toBeVisible();
 assert.equal(snap(),before);assert.equal(sql(`SELECT count(*) FROM de_thi WHERE ma_khuon=${quote(item.ma_khuon)}`),'1');
 const r=await c.request.put(`${api}${base}/questions/${tracked.mcq}`,{headers:{Origin:ui},data:{bankId:tracked.bank,topicId:'TOAN_KSHS',format:'nhieu_lua_chon',level:'biet',options:['1','2','3','4'],answer:0,explanation:'G6',tier:'free',status:'published',content:'G6 in use',expectedVersion:3}});assert.equal(r.status(),409);assert.equal((await r.json()).code,'QUESTION_IN_USE');
 await shot(p,'matrix-shortage');
});
if(tracked.bank)await check('12-bank-soft-archive',p,async()=>{
 await go(p,'questions');await p.reload();const s=rows(p,'Ngân hàng câu hỏi');
 const path=`${base}/banks/${tracked.bank}`;
 await uiRequest(p,btn(s,'G6 Bank Updated — active'),path,'GET');
 const selected=JSON.parse(await editor(s).inputValue());
 await save(p,s,{...selected,status:'archived'},path,'PUT');
 assert.equal(sql(`SELECT trang_thai FROM ngan_hang_cau_hoi WHERE ma_ngan_hang=${quote(tracked.bank)}`),'archived');
 assert(Number(sql(`SELECT count(*) FROM cau_hoi WHERE ma_ngan_hang=${quote(tracked.bank)}`))>0);
});
await check('07-rag-http-failure-retry-revoke',p,async()=>{
 await go(p,'rag');const s=rows(p,'Tài liệu RAG');
 const doc={id:'G6-RAG-FIXTURE',title:'G6 RAG',content:'',status:'draft'};
 await save(p,s,doc,`${rag}/documents`,'POST',200,true);
 const state=()=>json(`SELECT row_to_json(d) FROM (SELECT trang_thai,rag_version,rag_job_id,rag_job_state,rag_checksum FROM tai_lieu_tri_thuc WHERE ma_tai_lieu='G6-RAG-FIXTURE') d`);
 const initial=state();assert.equal(initial.trang_thai,'draft');
 const noProvider=await save(p,s,{...doc,content:'Quasar quark. Tài liệu tổng hợp G6.'},`${rag}/documents`,'POST',503);assert.equal(noProvider.code,'RAG_INDEX_UNCONFIRMED');
 const failed=state();assert.equal(failed.rag_version,initial.rag_version+1);assert.equal(failed.rag_job_state,'failed');assert(failed.rag_job_id);
 const approved=await uiRequest(p,btn(s,'Duyệt'),`${rag}/documents/${doc.id}/status`,'PATCH',503);assert.equal(approved.code,'RAG_INDEX_UNCONFIRMED');assert.equal(state().trang_thai,'approved');
 const retry=await uiRequest(p,btn(s,'Lập chỉ mục lại'),`${rag}/index/${doc.id}`,'POST',503);assert.equal(retry.code,'RAG_INDEX_UNCONFIRMED');const retried=state();assert.equal(retried.rag_job_state,'failed');assert.notEqual(retried.rag_job_id,failed.rag_job_id);
 await uiRequest(p,btn(s,'Thu hồi'),`${rag}/documents/${doc.id}/status`,'PATCH');assert.equal(state().trang_thai,'revoked');assert.equal(state().rag_version,retried.rag_version+1);
 assert.equal(sql("SELECT count(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu='G6-RAG-FIXTURE'"),'0');await shot(p,'rag-revoked');
});
await check('08-responsive-tablet-mobile',p,async()=>{
 for(const [width,height,label] of [[768,1024,'tablet'],[390,844,'mobile']]){
  await p.setViewportSize({width,height});await go(p,'questions');const s=rows(p,'Ngân hàng câu hỏi');await expect(s).toBeVisible();await expect(btn(s,'Tạo mới')).toBeEnabled();await btn(s,'Tạo mới').click();await expect(editor(s)).toBeVisible();await shot(p,label);
  const dims=await p.evaluate(()=>({width:innerWidth,doc:document.documentElement.scrollWidth}));assert(dims.doc<=dims.width+1,JSON.stringify(dims));
 }
});
}
if(tracked.qtnd && tracked.student) await check('11-native-private-storage',p,async()=>{
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=','base64');
 const digest=createHash('sha256').update(bytes).digest('hex');
 const r=await c.request.post(`${api}/api/cms/assets`,{headers:{Origin:ui},multipart:{source:'upload',ten_tai_nguyen:'Fixture G6 PNG',file:{name:'fixture.png',mimeType:'image/png',buffer:bytes}}});
 assert.equal(r.status(),200,await r.text());const asset=(await r.json()).asset;assert.equal(asset.checksum_sha256,digest);
 assert.equal(sql(`SELECT checksum_sha256 FROM cms_assets WHERE id=${quote(asset.id)}`),digest);
 const storage=process.env.QTND_STORAGE; assert.match(storage,/^\/tmp\/sxg4\.[a-zA-Z0-9]+\/storage$/);
 assert(readdirSync(storage,{recursive:true,withFileTypes:true}).some(f=>f.isFile()&&readFileSync(`${f.parentPath}/${f.name}`).equals(bytes)));
 const adminPath=`/api/cms/assets/${asset.id}/file`;
 const read=await c.request.get(api+adminPath);assert.equal(read.status(),200);assert((await read.body()).equals(bytes));
 assert.equal((await student.request.get(api+adminPath)).status(),403);
 assert.equal((await student.request.get(`${api}/api/lessons/g4-pre-migration/assets/${asset.id}/file`)).status(),404);
});
if(tracked.student)await check('09-student-denials',sp,async()=>{
 for(const path of [`${base}/banks`,`${base}/matrices`,`${rag}/documents`,'/api/cms/lessons/g4-pre-migration/revisions/draft']){
  assert.equal((await student.request.get(api+path)).status(),403,path);
  assert.equal((await fetch(api+path)).status,401,path);
 }
 });
if(tracked.student && tracked.exam) await check('10-strict-draft-denial',sp,async()=>{const path=`${api}/api/exams/${tracked.exam}`;assert.equal((await student.request.get(path)).status(),404);assert.equal((await student.request.post(`${path}/start`,{headers:{Origin:ui},data:{}})).status(),404);
});
} finally {
 await browser.close();
 writeFileSync(`${evidence}/browser-results.json`,JSON.stringify(cases,null,2)+'\n');
 writeFileSync(`${evidence}/browser-http.log`,native.join('\n')+'\n');
}
if(cases.some(x=>x.status==='FAIL')) process.exitCode=1;
