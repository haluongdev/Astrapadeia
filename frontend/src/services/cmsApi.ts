/** QTND CMS documents service (lessons | questions | exams | rag). */
import { createScopedClient } from './http/apiClient';

export type CmsKind = 'lessons' | 'questions' | 'exams' | 'rag';

export interface CmsDocumentRow {
  id: string;
  payload: Record<string, unknown>;
  updated_at: string;
}

const cms = createScopedClient('/api/cms');

export const cmsApi = {
  list: (kind: CmsKind) => cms.get<{ items: CmsDocumentRow[] }>(`/${kind}`),
  save: (kind: CmsKind, doc: Record<string, unknown>) =>
    cms.put<{ ok: boolean }>(`/${kind}/${encodeURIComponent(String(doc.id))}`, doc),
  remove: (kind: CmsKind, id: string) => cms.delete<{ ok: boolean }>(`/${kind}/${encodeURIComponent(id)}`),
};
