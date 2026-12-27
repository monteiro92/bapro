import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db, syncPublicStoreMirrorFirestore } from '../firebase';
import type { CategoryKey, StoreNeighborhoodFee } from '../types/saboro';
import { isDemoStoreId } from './demoMode';
import { deleteStorageImageByUrl } from './imageUpload';

export type StoreMediaKind = 'cover' | 'logo';

export interface SaveStoreMediaParams {
  storeId: string;
  type: StoreMediaKind;
  nextUrl: string; // '' para remover a foto
  previousUrl?: string;
  storeSnapshot: {
    name: string;
    city: string;
    category: Exclude<CategoryKey, 'Todos'>;
    icon?: string;
    logoUrl?: string;
    coverUrl?: string;
    isOpen: boolean;
    bloqueada?: boolean;
    turboDelivery?: boolean;
    neighborhoodFees?: StoreNeighborhoodFee[];
  };
}

/**
 * Valida a permissão no servidor (`POST /api/stores/:storeId/media`) antes de
 * gravar/remover a capa ou logo na nuvem (`stores` + `public_stores`), garantindo
 * atualização em tempo real para todos os clientes.
 */
export async function saveStoreMediaWithServerValidation({
  storeId,
  type,
  nextUrl,
  previousUrl,
  storeSnapshot,
}: SaveStoreMediaParams): Promise<{ ok: boolean; error?: string }> {
  if (isDemoStoreId(storeId)) {
    return {
      ok: false,
      error: 'No modo demonstração não é possível salvar fotos reais na nuvem.',
    };
  }

  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      error: 'Entre com sua conta Google para editar a capa ou a logo da loja.',
    };
  }

  const cleanUrl = (nextUrl || '').trim();
  if (cleanUrl && /^data:/i.test(cleanUrl)) {
    return {
      ok: false,
      error: 'Envie a imagem para o armazenamento na nuvem antes de salvar.',
    };
  }

  let token = '';
  try {
    token = await user.getIdToken();
  } catch {
    return {
      ok: false,
      error: 'Não foi possível confirmar sua sessão. Entre novamente.',
    };
  }

  let syncedByServer = false;
  try {
    const resp = await fetch(`/api/stores/${encodeURIComponent(storeId)}/media`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
      body: JSON.stringify({ type, url: cleanUrl }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      syncedByServer?: boolean;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Sem permissão para alterar a foto desta loja.',
      };
    }
    syncedByServer = Boolean(data.syncedByServer);
  } catch {
    return {
      ok: false,
      error: 'Não foi possível validar a permissão no servidor. Verifique sua internet.',
    };
  }

  const field = type === 'cover' ? 'coverUrl' : 'logoUrl';
  if (!syncedByServer) {
    try {
      await updateDoc(doc(db, 'stores', storeId), {
        [field]: cleanUrl,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      // Se stores/{storeId} não existir ou falhar por permissão, ainda sincroniza public_stores se permitido
      console.warn('Falha ao atualizar stores/{id}:', err);
    }

    const mirrorOk = await syncPublicStoreMirrorFirestore(storeId, {
      name: storeSnapshot.name,
      city: storeSnapshot.city,
      category: storeSnapshot.category,
      icon: storeSnapshot.icon,
      logoUrl: type === 'logo' ? cleanUrl : storeSnapshot.logoUrl,
      coverUrl: type === 'cover' ? cleanUrl : storeSnapshot.coverUrl,
      isOpen: storeSnapshot.isOpen,
      bloqueada: Boolean(storeSnapshot.bloqueada),
      turboDelivery: Boolean(storeSnapshot.turboDelivery),
      neighborhoodFees: storeSnapshot.neighborhoodFees,
    });
    if (!mirrorOk) {
      return {
        ok: false,
        error: 'Não foi possível atualizar a vitrine na nuvem. Tente novamente.',
      };
    }
  }

  // Remove imagem antiga do Firebase Storage em segundo plano (somente se trocou/removeu)
  const oldClean = (previousUrl || '').trim();
  if (oldClean && oldClean !== cleanUrl) {
    void deleteStorageImageByUrl(oldClean, storeId);
  }

  return { ok: true };
}
