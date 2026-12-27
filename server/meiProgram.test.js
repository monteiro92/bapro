import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEI_NOTIFICATION_TYPE,
  MeiProgramError,
  createMeiProgramService,
  isValidCnpj,
} from './meiProgram.js';

function createHarness() {
  const profiles = new Map();
  const queue = new Map();
  const locks = new Map();
  const notices = new Map();
  const notifications = new Map();

  const service = createMeiProgramService({
    now: () => Date.parse('2026-12-26T12:20:00.000Z'),
    listProfiles: async () => Array.from(profiles.values()),
    listQueueEntries: async () => Array.from(queue.values()),
    listNotices: async () => Array.from(notices.values()),
    saveNotice: async (id, data) => notices.set(id, { ...data }),
    runTransaction: async (fn) => {
      const tx = {
        getProfile: async (id) => (profiles.has(id) ? { ...profiles.get(id) } : null),
        setProfile: (id, data) => profiles.set(id, { ...data }),
        getQueueEntry: async (id) => (queue.has(id) ? { ...queue.get(id) } : null),
        setQueueEntry: (id, data) => queue.set(id, { ...data }),
        updateQueueEntry: (id, patch) => queue.set(id, { ...queue.get(id), ...patch }),
        getCnpjLock: async (c) => (locks.has(c) ? { ...locks.get(c) } : null),
        setCnpjLock: (c, data) => locks.set(c, { ...data }),
        deleteCnpjLock: (c) => locks.delete(c),
        setNotification: (id, data) => notifications.set(id, { ...data }),
        markNotificationRead: (id, resolvedAt) => {
          if (notifications.has(id)) {
            notifications.set(id, { ...notifications.get(id), read: true, resolvedAt });
          }
        },
      };
      return fn(tx);
    },
  });

  return { service, profiles, queue, locks, notices, notifications };
}

test('isValidCnpj checks valid and invalid CNPJs', () => {
  assert.equal(isValidCnpj('11.222.333/0001-81'), true);
  assert.equal(isValidCnpj('11.222.333/0001-82'), false);
  assert.equal(isValidCnpj('00.000.000/0000-00'), false);
});

test('non-MEI store does not generate notification and cannot enter queue', async () => {
  const h = createHarness();
  const profile = await h.service.saveProfile({
    storeId: 'store-normal',
    email: 'normal@loja.com',
    input: { isMei: false, storeName: 'Loja Normal' },
  });
  assert.equal(profile.isMei, false);
  assert.equal(h.notifications.size, 0);

  await assert.rejects(
    () => h.service.enterQueue({ storeId: 'store-normal', email: 'normal@loja.com' }),
    (err) => err instanceof MeiProgramError && err.errorCode === 'not_mei'
  );
});

test('MEI profile blocks duplicate CNPJ and queue notifies Admin Master ONLY on entering queue', async () => {
  const h = createHarness();

  await h.service.saveProfile({
    storeId: 'store-mei-1',
    email: 'm1@loja.com',
    input: {
      isMei: true,
      cnpj: '11.222.333/0001-81',
      storeName: 'Açaí Redenção',
      city: 'Redenção - PA',
      whatsapp: '(94) 99999-1111',
      noticesAuthorized: true,
    },
  });

  // Saving profile alone does NOT notify admin
  assert.equal(h.notifications.size, 0);

  // Another store trying same CNPJ is rejected
  await assert.rejects(
    () =>
      h.service.saveProfile({
        storeId: 'store-mei-2',
        email: 'm2@loja.com',
        input: {
          isMei: true,
          cnpj: '11.222.333/0001-81',
          storeName: 'Clone',
          city: 'Redenção - PA',
          whatsapp: '(94) 99999-2222',
          noticesAuthorized: true,
        },
      }),
    (err) => err instanceof MeiProgramError && err.errorCode === 'duplicate_cnpj' && err.statusCode === 409
  );

  // Entering queue creates EXACTLY 1 notification for Admin Master
  const { entry } = await h.service.enterQueue({ storeId: 'store-mei-1', email: 'm1@loja.com' });
  assert.equal(entry.status, 'novo');
  assert.equal(h.notifications.size, 1);
  assert.equal(h.notifications.get('notif-mei-store-mei-1').type, MEI_NOTIFICATION_TYPE);

  // Duplicate queue entry blocked
  await assert.rejects(
    () => h.service.enterQueue({ storeId: 'store-mei-1', email: 'm1@loja.com' }),
    (err) => err instanceof MeiProgramError && err.errorCode === 'already_in_queue'
  );
});

test('approval requires checking MEI condition and sendMeiNotice targets ONLY authorized MEI stores', async () => {
  const h = createHarness();

  await h.service.saveProfile({
    storeId: 'normal-1',
    input: { isMei: false, storeName: 'Não MEI' },
  });
  await h.service.saveProfile({
    storeId: 'mei-1',
    input: {
      isMei: true,
      cnpj: '11.222.333/0001-81',
      storeName: 'Loja MEI 1',
      city: 'Redenção - PA',
      whatsapp: '94999991111',
      noticesAuthorized: true,
    },
  });
  await h.service.enterQueue({ storeId: 'mei-1' });

  // Approval without confirming MEI condition fails
  await assert.rejects(
    () =>
      h.service.reviewQueueEntry({
        entryId: 'mei-1',
        decision: 'aprovado',
        actor: { uid: 'admin', email: 'kaciodev@gmail.com' },
        meiVerified: false,
      }),
    (err) => err instanceof MeiProgramError && err.errorCode === 'mei_verification_required'
  );

  // Approval with MEI verification succeeds
  const approved = await h.service.reviewQueueEntry({
    entryId: 'mei-1',
    decision: 'aprovado',
    actor: { uid: 'admin', email: 'kaciodev@gmail.com' },
    meiVerified: true,
  });
  assert.equal(approved.status, 'aprovado');
  assert.equal(approved.meiVerified, true);
  assert.equal(h.notifications.get('notif-mei-mei-1').read, true);

  // Sending notice without confirmation fails
  await assert.rejects(
    () =>
      h.service.sendMeiNotice({
        actor: { uid: 'admin', email: 'kaciodev@gmail.com' },
        input: { title: 'Aviso', message: 'Mensagem de teste', confirmed: false },
      }),
    (err) => err instanceof MeiProgramError && err.errorCode === 'confirmation_required'
  );

  // Sending notice with confirmation targets ONLY MEI stores (excludes normal-1)
  const notice = await h.service.sendMeiNotice({
    actor: { uid: 'admin', email: 'kaciodev@gmail.com' },
    input: {
      title: 'Novidade Lançamento',
      message: 'Sua loja MEI está confirmada para Redenção-PA 2027.',
      confirmed: true,
      audience: 'all', // attempted override ignored — always only_mei!
    },
  });
  assert.equal(notice.audience, 'only_mei');
  assert.equal(notice.recipientCount, 1);
  assert.deepEqual(notice.recipientStoreIds, ['mei-1']);
});
