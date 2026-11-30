import apiClient from './client';
import { doServidor } from './indisponivel';
import type { Asset, WorkOrder, Document, CreateAssetPayload } from '../types';
import {
  INITIAL_ASSETS,
  INITIAL_WORK_ORDERS,
  INITIAL_DOCUMENTS,
} from '../data/qceKnowledgeBase';
import {
  isSupabaseDirectConfigured,
  supabaseRestGet,
  supabaseRestPost,
} from './supabaseRest';

const LS_ASSETS_KEY = 'vp_qce_assets_v1';
const LS_WOS_KEY = 'vp_qce_wos_v1';
const LS_DOCS_KEY = 'vp_qce_docs_v1';

export function getStoredAssets(): Asset[] {
  try {
    const raw = localStorage.getItem(LS_ASSETS_KEY);
    if (!raw) return INITIAL_ASSETS;
    return JSON.parse(raw) as Asset[];
  } catch {
    return INITIAL_ASSETS;
  }
}

export function saveStoredAssets(assets: Asset[]): void {
  localStorage.setItem(LS_ASSETS_KEY, JSON.stringify(assets));
}

export function getStoredWorkOrders(): WorkOrder[] {
  try {
    const raw = localStorage.getItem(LS_WOS_KEY);
    if (!raw) return INITIAL_WORK_ORDERS;
    return JSON.parse(raw) as WorkOrder[];
  } catch {
    return INITIAL_WORK_ORDERS;
  }
}

export function saveStoredWorkOrders(wos: WorkOrder[]): void {
  localStorage.setItem(LS_WOS_KEY, JSON.stringify(wos));
}

export function getStoredDocuments(): Document[] {
  try {
    const raw = localStorage.getItem(LS_DOCS_KEY);
    if (!raw) return INITIAL_DOCUMENTS;
    return JSON.parse(raw) as Document[];
  } catch {
    return INITIAL_DOCUMENTS;
  }
}

export function saveStoredDocuments(docs: Document[]): void {
  localStorage.setItem(LS_DOCS_KEY, JSON.stringify(docs));
}

export async function listAssets(): Promise<Asset[]> {
  if (isSupabaseDirectConfigured()) {
    try {
      const rows = await supabaseRestGet<Asset[]>('assets?select=*&order=id.asc');
      if (rows && rows.length > 0) return rows;
    } catch {
      // Fallback para FastAPI ou store local
    }
  }
  try {
    const response = await apiClient.get<Asset[]>('/assets/');
    return response.data;
  } catch {
    return getStoredAssets();
  }
}

export async function getAsset(assetId: number | string): Promise<Asset> {
  if (isSupabaseDirectConfigured()) {
    try {
      const rows = await supabaseRestGet<Asset[]>(
        `assets?asset_id=eq.${encodeURIComponent(String(assetId))}&select=*`,
      );
      if (rows && rows.length > 0) return rows[0];
    } catch {
      // Fallback
    }
  }
  try {
    const response = await apiClient.get<Asset>(`/assets/${assetId}`);
    return response.data;
  } catch {
    const assets = getStoredAssets();
    const found = assets.find(
      (a) => a.asset_id.toUpperCase() === String(assetId).toUpperCase() || a.id === Number(assetId),
    );
    if (!found) throw new Error('Quadro de comando não encontrado');
    return found;
  }
}

export async function createAsset(data: CreateAssetPayload): Promise<Asset> {
  if (isSupabaseDirectConfigured()) {
    try {
      return await supabaseRestPost<Asset>('assets', {
        ...data,
        asset_id: data.asset_id.trim().toUpperCase(),
        emaint_asset_id: data.asset_id.trim().toUpperCase(),
      });
    } catch {
      // Fallback
    }
  }
  try {
    const response = await apiClient.post<Asset>('/assets/', data);
    return response.data;
  } catch {
    const assets = getStoredAssets();
    const now = new Date().toISOString();
    const created: Asset = {
      id: assets.length + 1,
      asset_id: data.asset_id.trim().toUpperCase(),
      name: data.name,
      location: data.location,
      description: data.description ?? null,
      plc_ip_address: data.plc_ip_address ?? null,
      plc_rack: data.plc_rack ?? 0,
      plc_slot: data.plc_slot ?? 1,
      qr_code_url: '/logos/logo-mark.png',
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    const next = [created, ...assets];
    saveStoredAssets(next);
    return created;
  }
}

export async function updateAsset(
  assetId: number | string,
  data: Partial<CreateAssetPayload>,
): Promise<Asset> {
  try {
    const response = await apiClient.patch<Asset>(`/assets/${assetId}`, data);
    return response.data;
  } catch {
    const assets = getStoredAssets();
    const idx = assets.findIndex(
      (a) => a.asset_id.toUpperCase() === String(assetId).toUpperCase() || a.id === Number(assetId),
    );
    if (idx === -1) throw new Error('Quadro de comando não encontrado');
    const updated: Asset = {
      ...assets[idx],
      ...data,
      updated_at: new Date().toISOString(),
    };
    assets[idx] = updated;
    saveStoredAssets(assets);
    return updated;
  }
}

export async function getAssetWorkOrders(assetId: number | string): Promise<WorkOrder[]> {
  return doServidor(() => apiClient.get<WorkOrder[]>(`/assets/${assetId}/work-orders`));
}

export async function getAssetDocuments(assetId: number | string): Promise<Document[]> {
  try {
    const response = await apiClient.get<Document[]>(`/documents/${assetId}/tree`);
    return response.data;
  } catch {
    return getStoredDocuments();
  }
}

export async function uploadDocument(assetId: string, file: Blob, docType: string): Promise<Document> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('doc_type', docType);
  return doServidor(() =>
    apiClient.post<Document>(`/documents/${assetId}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  );
}

export async function reindexDocuments(assetId?: string): Promise<{ status: string; count: number }> {
  const suffix = assetId ? `?asset_id=${encodeURIComponent(assetId)}` : '';
  return doServidor(() => apiClient.post<{ status: string; count: number }>(`/documents/reindex${suffix}`));
}

export function getQrCodeUrl(_assetId: number | string): string {
  return '/logos/logo-mark.png';
}
