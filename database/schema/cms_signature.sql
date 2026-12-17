-- Run with search_path = public so PostgreSQL deparses references consistently.
WITH relations AS (
    SELECT c.oid, c.relname AS object
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND c.relname IN ('bai_giang', 'cms_documents', 'cms_assets', 'bai_giang_tai_nguyen', 'chu_de_tai_nguyen', 'cms_video_versions')
), signatures AS (
    SELECT r.object, 'column ' || a.attname || ': ' || format_type(a.atttypid, a.atttypmod)
           || CASE WHEN a.attnotnull THEN ' NOT NULL' ELSE '' END
           || COALESCE(' DEFAULT ' || pg_get_expr(d.adbin, d.adrelid), '') AS definition
    FROM relations r JOIN pg_attribute a ON a.attrelid = r.oid
    LEFT JOIN pg_attrdef d ON d.adrelid = r.oid AND d.adnum = a.attnum
    WHERE a.attnum > 0 AND NOT a.attisdropped AND a.attidentity = '' AND a.attgenerated = ''
      AND (r.object <> 'bai_giang' OR a.attname IN ('mo_ta', 'updated_by'))
    UNION ALL
    SELECT r.object, 'constraint: ' || pg_get_constraintdef(c.oid)
    FROM relations r JOIN pg_constraint c ON c.conrelid = r.oid
    WHERE c.convalidated AND (r.object <> 'bai_giang' OR
        (c.contype = 'f' AND pg_get_constraintdef(c.oid) LIKE 'FOREIGN KEY (updated_by)%'))
      AND (c.contype NOT IN ('p', 'u') OR EXISTS (
          SELECT 1 FROM pg_index i WHERE i.indexrelid = c.conindid AND i.indisvalid AND i.indisready
      ))
    UNION ALL
    SELECT r.object, 'index: ' || pg_get_indexdef(i.indexrelid)
    FROM relations r JOIN pg_index i ON i.indrelid = r.oid
    WHERE r.object <> 'bai_giang' AND i.indisvalid AND i.indisready
      AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = i.indexrelid AND c.conrelid = r.oid AND c.contype IN ('p', 'u', 'x'))
)
SELECT object, json_agg(definition ORDER BY definition COLLATE "C") AS definitions
FROM signatures GROUP BY object ORDER BY object;
