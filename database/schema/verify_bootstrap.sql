DO $verify$
DECLARE
  r record;
  v_tbl text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'cms_assets', 'bai_giang_tai_nguyen', 'chu_de_tai_nguyen', 'cms_video_versions', 'cms_lesson_revisions',
    'bai_giang_binh_luan', 'bai_giang_cau_hoi',
    'rag_query_logs', 'rag_semantic_cache', 'rag_reindex_runs'
  ] LOOP
    IF to_regclass('public.' || v_tbl) IS NULL THEN
      RAISE EXCEPTION 'Missing additive CMS table public.%', v_tbl;
    END IF;
  END LOOP;
  FOR r IN SELECT * FROM (VALUES
    ('bai_giang','cms_published_key_points','jsonb',false), ('cms_lesson_revisions','snapshot','jsonb',true),
    ('cms_lesson_revisions','scheduled_publish_at','timestamp with time zone',false),
    ('bai_giang','scheduled_publish_at','timestamp with time zone',false), ('bai_giang','slug','text',false),
    ('bai_giang','og_image','text',false), ('bai_giang','meta_title','text',false), ('bai_giang','meta_description','text',false),
    ('de_thi','scheduled_publish_at','timestamp with time zone',false), ('de_thi','slug','text',false),
    ('de_thi','og_image','text',false), ('de_thi','meta_title','text',false), ('de_thi','meta_description','text',false),
    ('de_thi','updated_by','uuid',false),
    ('mon_hoc','trang_thai','text',true),
    ('cau_hoi','content_hash','text',false),
    ('so_cau_sai','streak_khac_phuc','integer',true), ('so_cau_sai','lan_on_tiep_theo','timestamp with time zone',false),
    ('ngan_hang_cau_hoi','phien_ban','integer',true), ('khuon_mau_de','phien_ban','integer',true),
    ('cau_hoi','dap_an_dung','jsonb',true), ('cau_hoi','sinh_boi_ai','boolean',true), ('cau_hoi','nguon_chunk','text',false),
    ('tai_lieu_tri_thuc','rag_version','bigint',true), ('tai_lieu_tri_thuc','rag_job_id','uuid',false),
    ('tai_lieu_tri_thuc','rag_job_state','text',true), ('tai_lieu_tri_thuc','rag_job_at','timestamp with time zone',false),
    ('tai_lieu_tri_thuc','rag_checksum','text',false), ('tai_lieu_tri_thuc_doan','rag_version','bigint',true),
    ('tai_lieu_tri_thuc_doan','embedding_model','text',false), ('tai_lieu_tri_thuc_doan','ts_vector','tsvector',false),
    ('tin_nhan_ai','xu_ly_trang_thai','text',false),
    ('deletion_requests','review_note','text',false)
  ) AS v(tbl,col,typ,required) LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=to_regclass('public.'||r.tbl) AND a.attname=r.col
      AND NOT a.attisdropped AND format_type(a.atttypid,a.atttypmod)=r.typ AND a.attnotnull=r.required) THEN
      RAISE EXCEPTION 'Wrong or missing type/nullability %.%',r.tbl,r.col;
    END IF;
  END LOOP;
  FOR r IN SELECT * FROM (VALUES
    ('cms_lesson_revisions','PRIMARY KEY (id)'), ('cms_lesson_revisions','FOREIGN KEY (lesson_id) REFERENCES bai_giang(ma_bai_giang) ON DELETE RESTRICT'),
    ('ngan_hang_cau_hoi','PRIMARY KEY (ma_ngan_hang)'), ('khuon_mau_de','PRIMARY KEY (ma_khuon)'),
    ('tai_lieu_tri_thuc_doan','UNIQUE (ma_tai_lieu, thu_tu_doan)'),
    ('cau_hoi','FOREIGN KEY (nguon_tai_lieu) REFERENCES tai_lieu_tri_thuc(ma_tai_lieu) ON DELETE SET NULL')
  ) AS v(tbl,definition) LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid=to_regclass('public.'||r.tbl) AND c.convalidated AND pg_get_constraintdef(c.oid)=r.definition) THEN
      RAISE EXCEPTION 'Missing constraint %.%',r.tbl,r.definition;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid=to_regclass('public.cms_lesson_open_draft') AND i.indrelid='public.cms_lesson_revisions'::regclass AND i.indisunique AND i.indisvalid AND i.indisready
    AND pg_get_indexdef(i.indexrelid,1,true)='lesson_id' AND pg_get_expr(i.indpred,i.indrelid) = '(state = ANY (ARRAY[''draft''::text, ''in_review''::text, ''scheduled''::text]))') THEN RAISE EXCEPTION 'Missing or incorrect single-open-draft index'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indexrelid=to_regclass('public.cau_hoi_ai_draft_idx') AND i.indrelid='public.cau_hoi'::regclass AND i.indisvalid AND i.indisready) THEN
    RAISE EXCEPTION 'Missing or invalid AI draft index cau_hoi_ai_draft_idx';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_am am ON am.oid=c.relam
    WHERE i.indrelid='public.tai_lieu_tri_thuc_doan'::regclass AND i.indisvalid AND i.indisready AND am.amname='gin' AND pg_get_indexdef(i.indexrelid,1,true)='ts_vector') THEN RAISE EXCEPTION 'Missing RAG tsvector GIN'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid='public.tai_lieu_tri_thuc'::regclass AND t.tgname='qtnd_rag_invalidate' AND t.tgenabled IN ('O','A') AND NOT t.tgisinternal AND t.tgtype=19 AND t.tgfoid=to_regprocedure('public.qtnd_rag_invalidate()')) THEN RAISE EXCEPTION 'Missing or incorrect RAG invalidation trigger/function'; END IF;
END
$verify$;
