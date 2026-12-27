/**
 * Módulo server-side do programa MEI do Saborô (Lançamento Redenção-PA 2027).
 * - Valida CNPJ com dígitos verificadores e garante unicidade via lock transacional.
 * - Armazena condição de MEI, autorização de avisos e fila de lançamento.
 * - Cria notificação no Admin Master SOMENTE quando um MEI entra na fila (nunca em login comum).
 * - Exige conferência da condição de MEI antes de aprovar.
 * - Permite envio de avisos com público fixo "Somente MEI", calculado exclusivamente no servidor.
 */

export const MEI_PROFILES_COLLECTION = 'mei_profiles';
export const MEI_QUEUE_COLLECTION = 'mei_queue';
export const MEI_CNPJ_LOCKS_COLLECTION = 'mei_cnpj_locks';
export const MEI_NOTICES_COLLECTION = 'mei_notices';
export const MEI_NOTIFICATION_TYPE = 'mei_signup';

export class MeiProgramError extends Error {
  constructor(message, statusCode = 400, errorCode = 'invalid_mei_request') {
    super(message);
    this.name = 'MeiProgramError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

export function formatCnpj(value) {
  const d = normalizeDigits(value).slice(0, 14);
  if (d.length !== 14) return d;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

export function formatWhatsapp(value) {
  const d = normalizeDigits(value);
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return d;
}

export function isValidCnpj(rawCnpj) {
  const cnpj = normalizeDigits(rawCnpj);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;

  const calcDigit = (base, weights) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i += 1) {
      sum += Number(base[i]) * weights[i];
    }
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const d1 = calcDigit(cnpj, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(cnpj[12])) return false;

  const d2 = calcDigit(cnpj, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(cnpj[13]);
}

function clampText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function clampMessage(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function validateMeiProfileInput(rawInput) {
  const input = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const isMei = input.isMei === true;

  if (!isMei) {
    return {
      isMei: false,
      cnpjDigits: '',
      cnpjFormatted: '',
      storeName: clampText(input.storeName, 120),
      city: clampText(input.city, 100),
      whatsappDigits: '',
      whatsappFormatted: '',
      noticesAuthorized: false,
    };
  }

  const cnpjDigits = normalizeDigits(input.cnpj);
  if (!isValidCnpj(cnpjDigits)) {
    throw new MeiProgramError('Informe um CNPJ válido com 14 dígitos.', 400, 'invalid_cnpj');
  }

  const storeName = clampText(input.storeName, 120);
  if (storeName.length < 2) {
    throw new MeiProgramError('Informe o nome da sua loja.', 400, 'missing_store_name');
  }

  const city = clampText(input.city, 100);
  if (city.length < 2) {
    throw new MeiProgramError('Informe a cidade da sua loja.', 400, 'missing_city');
  }

  const rawWa = normalizeDigits(input.whatsapp);
  const whatsappDigits =
    rawWa.startsWith('55') && rawWa.length >= 12 ? rawWa.slice(2) : rawWa;
  if (whatsappDigits.length < 10 || whatsappDigits.length > 11) {
    throw new MeiProgramError(
      'Informe um WhatsApp válido com DDD (10 ou 11 dígitos).',
      400,
      'invalid_whatsapp'
    );
  }

  if (input.noticesAuthorized !== true) {
    throw new MeiProgramError(
      'Autorize o recebimento de avisos para cadastrar sua loja como MEI.',
      400,
      'missing_notice_authorization'
    );
  }

  return {
    isMei: true,
    cnpjDigits,
    cnpjFormatted: formatCnpj(cnpjDigits),
    storeName,
    city,
    whatsappDigits,
    whatsappFormatted: formatWhatsapp(whatsappDigits),
    noticesAuthorized: true,
  };
}

export function validateMeiNoticeInput(rawInput) {
  const input = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const title = clampText(input.title, 100);
  if (title.length < 3) {
    throw new MeiProgramError('Informe um título com pelo menos 3 caracteres.', 400, 'missing_title');
  }
  const message = clampMessage(input.message, 1000);
  if (message.length < 5) {
    throw new MeiProgramError('Informe uma mensagem com pelo menos 5 caracteres.', 400, 'missing_message');
  }
  if (input.confirmed !== true) {
    throw new MeiProgramError('Confirme o envio antes de disparar o aviso.', 400, 'confirmation_required');
  }
  return {
    title,
    message,
    audience: 'only_mei',
  };
}

export function createMeiProgramService({
  runTransaction,
  listProfiles,
  listQueueEntries,
  listNotices,
  saveNotice,
  now = () => Date.now(),
}) {
  async function saveProfile({ storeId, email = '', displayName = '', input }) {
    const cleanId = String(storeId || '').trim();
    if (!cleanId || !/^[a-zA-Z0-9_-]{2,140}$/.test(cleanId)) {
      throw new MeiProgramError('Loja inválida.', 401, 'unauthenticated');
    }

    const validated = validateMeiProfileInput(input);
    const nowIso = new Date(now()).toISOString();

    return runTransaction(async (tx) => {
      const existingProfile = await tx.getProfile(cleanId);

      if (validated.isMei) {
        const existingLock = await tx.getCnpjLock(validated.cnpjDigits);
        if (existingLock && existingLock.storeId !== cleanId) {
          throw new MeiProgramError(
            'Este CNPJ já está cadastrado por outra loja.',
            409,
            'duplicate_cnpj'
          );
        }

        // If store previously locked a different CNPJ, release the old lock only if not approved/in queue
        if (
          existingProfile?.cnpjDigits &&
          existingProfile.cnpjDigits !== validated.cnpjDigits
        ) {
          const existingQueue = await tx.getQueueEntry(cleanId);
          if (existingQueue && existingQueue.status === 'aprovado') {
            throw new MeiProgramError(
              'Não é possível alterar o CNPJ de um cadastro MEI já aprovado.',
              409,
              'cnpj_locked_approved'
            );
          }
          tx.deleteCnpjLock(existingProfile.cnpjDigits);
        }

        tx.setCnpjLock(validated.cnpjDigits, {
          cnpjDigits: validated.cnpjDigits,
          storeId: cleanId,
          createdAt: existingLock?.createdAt || nowIso,
          updatedAt: nowIso,
        });
      }

      const profile = {
        storeId: cleanId,
        ownerUid: cleanId,
        userEmail: clampText(email || existingProfile?.userEmail || '', 160),
        userName: clampText(displayName || existingProfile?.userName || '', 120),
        isMei: validated.isMei,
        cnpjDigits: validated.cnpjDigits,
        cnpjFormatted: validated.cnpjFormatted,
        storeName: validated.storeName || existingProfile?.storeName || '',
        city: validated.city || existingProfile?.city || '',
        whatsappDigits: validated.whatsappDigits,
        whatsappFormatted: validated.whatsappFormatted,
        noticesAuthorized: validated.noticesAuthorized,
        createdAt: existingProfile?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      tx.setProfile(cleanId, profile);
      return profile;
    });
  }

  async function enterQueue({ storeId, email = '', displayName = '', input = null }) {
    const cleanId = String(storeId || '').trim();
    if (!cleanId || !/^[a-zA-Z0-9_-]{2,140}$/.test(cleanId)) {
      throw new MeiProgramError('Loja inválida.', 401, 'unauthenticated');
    }

    const nowIso = new Date(now()).toISOString();

    return runTransaction(async (tx) => {
      const existingQueue = await tx.getQueueEntry(cleanId);
      if (existingQueue) {
        throw new MeiProgramError(
          'Sua loja já está na Fila MEI.',
          409,
          'already_in_queue'
        );
      }

      const existingProfile = await tx.getProfile(cleanId);
      const source = input
        ? validateMeiProfileInput({ ...input, isMei: true })
        : existingProfile;

      if (!source || source.isMei !== true) {
        throw new MeiProgramError(
          'Marque sua loja como MEI e informe CNPJ, nome, cidade e WhatsApp para entrar na fila.',
          400,
          'not_mei'
        );
      }
      if (!isValidCnpj(source.cnpjDigits)) {
        throw new MeiProgramError('CNPJ MEI inválido ou ausente.', 400, 'invalid_cnpj');
      }
      if (source.noticesAuthorized !== true) {
        throw new MeiProgramError(
          'Autorize o recebimento de avisos para entrar na fila MEI.',
          400,
          'missing_notice_authorization'
        );
      }

      const lock = await tx.getCnpjLock(source.cnpjDigits);
      if (lock && lock.storeId !== cleanId) {
        throw new MeiProgramError(
          'Este CNPJ já está cadastrado na Fila MEI.',
          409,
          'duplicate_cnpj'
        );
      }

      const profile = {
        storeId: cleanId,
        ownerUid: cleanId,
        userEmail: clampText(email || existingProfile?.userEmail || '', 160),
        userName: clampText(displayName || existingProfile?.userName || '', 120),
        isMei: true,
        cnpjDigits: source.cnpjDigits,
        cnpjFormatted: source.cnpjFormatted || formatCnpj(source.cnpjDigits),
        storeName: source.storeName,
        city: source.city,
        whatsappDigits: source.whatsappDigits,
        whatsappFormatted: source.whatsappFormatted || formatWhatsapp(source.whatsappDigits),
        noticesAuthorized: true,
        createdAt: existingProfile?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const entry = {
        id: cleanId,
        storeId: cleanId,
        ownerUid: cleanId,
        userEmail: profile.userEmail,
        userName: profile.userName,
        cnpjDigits: profile.cnpjDigits,
        cnpjFormatted: profile.cnpjFormatted,
        storeName: profile.storeName,
        city: profile.city,
        whatsappDigits: profile.whatsappDigits,
        whatsappFormatted: profile.whatsappFormatted,
        noticesAuthorized: true,
        status: 'novo',
        meiVerified: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        reviewedAt: null,
        reviewedByUid: null,
        reviewedByEmail: null,
        reviewNote: '',
      };

      tx.setCnpjLock(profile.cnpjDigits, {
        cnpjDigits: profile.cnpjDigits,
        storeId: cleanId,
        createdAt: lock?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      tx.setProfile(cleanId, profile);
      tx.setQueueEntry(cleanId, entry);
      // Notification strictly ONLY when a MEI enters the queue
      tx.setNotification(`notif-mei-${cleanId}`, {
        id: `notif-mei-${cleanId}`,
        type: MEI_NOTIFICATION_TYPE,
        entryId: cleanId,
        storeId: cleanId,
        storeName: entry.storeName,
        city: entry.city,
        cnpj: entry.cnpjFormatted,
        whatsapp: entry.whatsappFormatted,
        read: false,
        createdAt: nowIso,
      });

      return { profile, entry };
    });
  }

  async function reviewQueueEntry({ entryId, decision, actor, meiVerified = false, note = '' }) {
    const cleanId = String(entryId || '').trim();
    if (!cleanId || !/^[a-zA-Z0-9_-]{2,140}$/.test(cleanId)) {
      throw new MeiProgramError('Cadastro MEI inválido.', 400, 'invalid_entry_id');
    }
    if (decision !== 'aprovado' && decision !== 'recusado') {
      throw new MeiProgramError('Decisão inválida.', 400, 'invalid_decision');
    }
    if (!actor?.uid) {
      throw new MeiProgramError('Acesso restrito ao Admin Master.', 403, 'forbidden');
    }

    const nowIso = new Date(now()).toISOString();
    const cleanNote = clampText(note, 300);

    return runTransaction(async (tx) => {
      const entry = await tx.getQueueEntry(cleanId);
      if (!entry) {
        throw new MeiProgramError('Cadastro MEI não encontrado.', 404, 'not_found');
      }

      if (decision === 'aprovado') {
        if (meiVerified !== true) {
          throw new MeiProgramError(
            'Confirme que conferiu a condição de MEI antes de aprovar.',
            400,
            'mei_verification_required'
          );
        }
        const profile = await tx.getProfile(cleanId);
        if (!profile || profile.isMei !== true || !isValidCnpj(entry.cnpjDigits) || profile.cnpjDigits !== entry.cnpjDigits) {
          throw new MeiProgramError(
            'Condição de MEI ou CNPJ não confere com o cadastro da loja.',
            409,
            'mei_condition_mismatch'
          );
        }
      }

      const patch = {
        status: decision,
        meiVerified: decision === 'aprovado' ? true : Boolean(entry.meiVerified),
        reviewedAt: nowIso,
        reviewedByUid: String(actor.uid),
        reviewedByEmail: clampText(actor.email || '', 160),
        reviewNote: cleanNote,
        updatedAt: nowIso,
      };

      tx.updateQueueEntry(cleanId, patch);
      tx.markNotificationRead(`notif-mei-${cleanId}`, nowIso);
      return { ...entry, ...patch };
    });
  }

  async function getEligibleMeiRecipients() {
    const profiles = await listProfiles();
    return (Array.isArray(profiles) ? profiles : []).filter(
      (p) => p && p.isMei === true && p.noticesAuthorized === true
    );
  }

  async function sendMeiNotice({ actor, input }) {
    if (!actor?.uid) {
      throw new MeiProgramError('Acesso restrito ao Admin Master.', 403, 'forbidden');
    }
    const validated = validateMeiNoticeInput(input);
    const recipients = await getEligibleMeiRecipients();
    if (recipients.length === 0) {
      throw new MeiProgramError(
        'Não há lojas MEI autorizadas para receber avisos no momento.',
        400,
        'no_mei_recipients'
      );
    }

    const nowIso = new Date(now()).toISOString();
    const id = `mei-notice-${now()}-${Math.random().toString(36).slice(2, 7)}`;
    const recipientStoreIds = recipients.map((r) => r.storeId);

    const notice = {
      id,
      title: validated.title,
      message: validated.message,
      audience: 'only_mei',
      recipientCount: recipientStoreIds.length,
      recipientStoreIds,
      sentByUid: String(actor.uid),
      sentByEmail: clampText(actor.email || '', 160),
      createdAt: nowIso,
    };

    await saveNotice(id, notice);
    return notice;
  }

  async function getAdminOverview() {
    const [entriesRaw, recipients, noticesRaw] = await Promise.all([
      listQueueEntries(),
      getEligibleMeiRecipients(),
      listNotices(),
    ]);
    const entries = (Array.isArray(entriesRaw) ? entriesRaw : []).sort(
      (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
    );
    const notices = (Array.isArray(noticesRaw) ? noticesRaw : []).sort(
      (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
    );
    return {
      entries,
      newCount: entries.filter((e) => e.status === 'novo').length,
      approvedCount: entries.filter((e) => e.status === 'aprovado').length,
      rejectedCount: entries.filter((e) => e.status === 'recusado').length,
      recipientsCount: recipients.length,
      notices,
    };
  }

  return {
    saveProfile,
    enterQueue,
    reviewQueueEntry,
    getEligibleMeiRecipients,
    sendMeiNotice,
    getAdminOverview,
  };
}
