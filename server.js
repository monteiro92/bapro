import crypto from 'crypto';
import express from 'express';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const distIndex = path.join(distDir, 'index.html');

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');

let buildingPromise = null;
function ensureDistBuild() {
  if (fs.existsSync(distIndex)) return Promise.resolve(true);
  if (!buildingPromise) {
    buildingPromise = import('vite')
      .then(({ build }) => build())
      .catch((err) => {
        console.error('Erro ao gerar build:', err);
      })
      .finally(() => {
        buildingPromise = null;
      });
  }
  return buildingPromise;
}

const appletConfigPath = path.join(__dirname, 'firebase-applet-config.json');
let appletConfig = {};
try {
  if (fs.existsSync(appletConfigPath)) {
    appletConfig = JSON.parse(fs.readFileSync(appletConfigPath, 'utf8'));
  }
} catch (err) {
  console.warn('Não foi possível ler firebase-applet-config.json:', err);
}

function parseServiceAccountEnv(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return null;
  let cleaned = rawValue.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  const parsed = JSON.parse(cleaned);
  if (parsed && typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return parsed;
}

const rawFirebaseCredential =
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
  process.env.FIREBASE_SERVICE_ACCOUNT ||
  '';
let parsedCredential = null;
let firebaseCredentialParseError = null;
if (rawFirebaseCredential) {
  try {
    parsedCredential = parseServiceAccountEnv(rawFirebaseCredential);
  } catch (err) {
    firebaseCredentialParseError = err.message;
    console.error('Credencial Firebase Admin inválida no ambiente:', err.message);
  }
}

const firebaseProjectId =
  process.env.FIREBASE_PROJECT_ID ||
  parsedCredential?.project_id ||
  appletConfig.projectId;
const firestoreDatabaseId =
  process.env.FIRESTORE_DATABASE_ID || appletConfig.firestoreDatabaseId || '';

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({
      credential: parsedCredential ? cert(parsedCredential) : applicationDefault(),
      ...(firebaseProjectId ? { projectId: firebaseProjectId } : {}),
    });

const adminAuth = getAuth(adminApp);
const adminDb =
  firestoreDatabaseId && firestoreDatabaseId !== '(default)'
    ? getFirestore(adminApp, firestoreDatabaseId)
    : getFirestore(adminApp);
const ASAAS_API_KEY = process.env.ASAAS_API_KEY;
const ASAAS_BASE_URL = (process.env.ASAAS_BASE_URL || 'https://api.asaas.com/v3').replace(/\/+$/, '');
const ASAAS_WEBHOOK_TOKEN = (process.env.ASAAS_WEBHOOK_TOKEN || '').trim();
const BOOST_PLANS = {
  destaque_7d: { type: 'destaque', title: 'Destaque Restaurante por 7 dias', value: 29.9 },
  cupom_10: { type: 'cupom', title: 'Pacote 10 Cupons', value: 19.9, quantity: 10 },
  cupom_30: { type: 'cupom', title: 'Pacote 30 Cupons', value: 44.9, quantity: 30 },
  selo_verificado_30d: { type: 'selo', title: 'Selo Loja Verificada por 30 dias', value: 24.9, durationDays: 30 },
};

async function requireUser(req, res, next) {
  try {
    const authorization = req.headers.authorization || '';
    const match = authorization.match(/^Bearer (.+)$/i);
    if (!match) return res.status(401).json({ error: 'Sessão não autenticada.' });
    req.user = await adminAuth.verifyIdToken(match[1]);
    return next();
  } catch {
    return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
}

async function asaasRequest(pathname, options = {}) {
  if (!ASAAS_API_KEY) throw new Error('ASAAS_API_KEY não configurada no servidor.');
  const response = await fetch(`${ASAAS_BASE_URL}${pathname}`, {
    ...options,
    headers: {
      access_token: ASAAS_API_KEY,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error('Asaas API error', response.status, data);
    throw new Error(data.errors?.[0]?.description || 'Falha na comunicação com o Asaas.');
  }
  return data;
}

app.use(express.json({ limit: '1mb' }));



app.post('/api/asaas-pix', requireUser, async (req, res) => {
  try {
    if (req.user.firebase?.sign_in_provider === 'anonymous') {
      return res.status(403).json({ error: 'O modo demo não pode gerar cobranças reais.' });
    }
    const { planoId, bannerUrl, descontoDestaque } = req.body || {};
    const plan = BOOST_PLANS[planoId];
    if (!plan) return res.status(400).json({ error: 'Plano inválido.' });

    const storeRef = adminDb.collection('stores').doc(req.user.uid);
    const storeSnap = await storeRef.get();
    if (!storeSnap.exists || storeSnap.data().ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Loja não encontrada para esta conta.' });
    }
    const store = storeSnap.data();
    const safeBanner = typeof bannerUrl === 'string' && (
      bannerUrl.startsWith('https://firebasestorage.googleapis.com/') ||
      bannerUrl.startsWith('https://images.unsplash.com/')
    ) ? bannerUrl : null;
    if (plan.type === 'destaque' && !safeBanner) {
      return res.status(400).json({ error: 'Envie uma foto válida ou selecione uma foto pronta.' });
    }
    const discount = ['30%', '50%', '60%'].includes(descontoDestaque) ? descontoDestaque : '50%';
    const customer = await asaasRequest('/customers', {
      method: 'POST',
      body: JSON.stringify({
        name: String(store.nome || 'Parceiro Saborô').slice(0, 120),
        email: req.user.email || store.email || undefined,
        externalReference: req.user.uid,
      }),
    });
    const payment = await asaasRequest('/payments', {
      method: 'POST',
      body: JSON.stringify({
        customer: customer.id,
        billingType: 'PIX',
        value: plan.value,
        dueDate: new Date().toISOString().slice(0, 10),
        description: `Saborô - ${plan.title}`,
        externalReference: req.user.uid,
      }),
    });
    const paymentRef = adminDb.collection('asaas_payments').doc(payment.id);
    await paymentRef.set({
      paymentId: payment.id,
      lojaId: req.user.uid,
      planoId,
      status: 'PENDING',
      valor: plan.value,
      tipo: plan.type,
      quantidade: plan.quantity || null,
      bannerUrl: plan.type === 'destaque' ? safeBanner : null,
      descontoDestaque: discount,
      createdAt: FieldValue.serverTimestamp(),
    });
    const qr = await asaasRequest(`/payments/${encodeURIComponent(payment.id)}/pixQrCode`);
    if (!qr.payload) throw new Error('Asaas não retornou o código PIX.');
    return res.json({ paymentId: payment.id, payload: qr.payload, encodedImage: qr.encodedImage || null });
  } catch (error) {
    console.error('Erro ao criar PIX Saborô:', error);
    return res.status(502).json({ error: error.message || 'Não foi possível gerar o PIX.' });
  }
});

app.post('/api/asaas-simulate-paid', requireUser, async (req, res) => {
  try {
    if (process.env.ASAAS_ENABLE_TEST_SIMULATION !== 'true') {
      return res.status(404).json({ error: 'Simulação de pagamento desativada neste ambiente.' });
    }
    if (req.user.firebase?.sign_in_provider !== 'anonymous') {
      return res.status(403).json({ error: 'A simulação está disponível somente para sessões do Modo Demo.' });
    }
    const { planoId, bannerUrl, descontoDestaque } = req.body || {};
    const plan = BOOST_PLANS[planoId];
    if (!plan) return res.status(400).json({ error: 'Plano inválido.' });
    const storeRef = adminDb.collection('stores').doc(req.user.uid);
    const storeSnap = await storeRef.get();
    if (!storeSnap.exists || storeSnap.data().ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Loja demo não encontrada.' });
    }
    const store = storeSnap.data();
    const safeBanner = typeof bannerUrl === 'string' && (
      bannerUrl.startsWith('https://firebasestorage.googleapis.com/') ||
      bannerUrl.startsWith('https://images.unsplash.com/')
    ) ? bannerUrl : null;
    if (plan.type === 'destaque' && !safeBanner) {
      return res.status(400).json({ error: 'Selecione um banner pronto ou envie uma foto para o Storage.' });
    }
    const discount = ['30%', '50%', '60%'].includes(descontoDestaque) ? descontoDestaque : '50%';
    const paymentId = 'TEST_' + req.user.uid + '_' + Date.now();
    const paymentRef = adminDb.collection('asaas_payments').doc(paymentId);
    const storeName = String(store.nome || 'Restaurante Parceiro').trim() || 'Saborô';
    const city = String(store.cidade || 'Balsas').trim() || 'Balsas';
    await adminDb.runTransaction(async (transaction) => {
      const freshStore = await transaction.get(storeRef);
      if (!freshStore.exists) throw new Error('Loja demo não encontrada.');
      if (plan.type === 'destaque') {
        const expiryIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const highlightRef = adminDb.collection('destaques_ativos').doc(req.user.uid);
        transaction.set(storeRef, { nome: storeName, cidade: city, emDestaque: true, destaqueAte: expiryIso, bannerUrl: safeBanner, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        transaction.set(highlightRef, { lojaId: req.user.uid, lojaNome: storeName, cidade: city, descontoTexto: discount, bannerUrl: safeBanner, icone: '🔥', ativo: true, expiraEm: expiryIso, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      } else if (plan.type === 'selo') {
        const expiryIso = new Date(Date.now() + Number(plan.durationDays || 30) * 24 * 60 * 60 * 1000).toISOString();
        transaction.set(storeRef, { seloVerificado: true, seloAte: expiryIso, seloQualidade: 'Super Experiência', emDestaque: true, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      } else {
        transaction.set(storeRef, { saldoCupons: FieldValue.increment(Number(plan.quantity || 0)), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }
      transaction.set(paymentRef, { paymentId, lojaId: req.user.uid, planoId, status: 'RECEIVED', valor: plan.value, tipo: plan.type, quantidade: plan.quantity || null, bannerUrl: plan.type === 'destaque' ? safeBanner : null, descontoDestaque: discount, ambiente: 'DEMO', createdAt: FieldValue.serverTimestamp(), confirmedAt: FieldValue.serverTimestamp(), asaasEvent: 'TEST_SIMULATION' });
    });
    return res.json({ ok: true, paymentId, status: 'RECEIVED', ambiente: 'DEMO' });
  } catch (error) {
    console.error('Erro na simulação de pagamento Saborô:', error);
    return res.status(500).json({ error: 'Não foi possível concluir a simulação.' });
  }
});
app.get('/api/asaas-payment/:paymentId', requireUser, async (req, res) => {
  try {
    const snap = await adminDb.collection('asaas_payments').doc(req.params.paymentId).get();
    if (!snap.exists || snap.data().lojaId !== req.user.uid) {
      return res.status(404).json({ error: 'Pagamento não encontrado.' });
    }
    return res.json({ status: snap.data().status });
  } catch (error) {
    console.error('Erro ao consultar pagamento:', error);
    return res.status(500).json({ error: 'Não foi possível consultar o pagamento.' });
  }
});

app.post('/api/asaas-webhook', async (req, res) => {
  try {
    const incomingToken = String(req.headers['asaas-access-token'] || '').trim();
    const tokenValid =
      ASAAS_WEBHOOK_TOKEN.length > 0 &&
      incomingToken.length === ASAAS_WEBHOOK_TOKEN.length &&
      crypto.timingSafeEqual(Buffer.from(incomingToken), Buffer.from(ASAAS_WEBHOOK_TOKEN));
    if (!tokenValid) {
      return res.status(401).json({ error: 'Webhook não autorizado.' });
    }
    const paymentId = req.body?.payment?.id;
    const event = req.body?.event;
    if (!paymentId || !['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'].includes(event)) {
      return res.status(200).json({ received: true });
    }
    // Nunca confiar apenas no corpo do webhook: consulta o pagamento diretamente na API Asaas.
    const verifiedPayment = await asaasRequest(`/payments/${encodeURIComponent(paymentId)}`);
    if (verifiedPayment.status !== 'RECEIVED') return res.status(200).json({ received: true });

    const paymentRef = adminDb.collection('asaas_payments').doc(paymentId);
    await adminDb.runTransaction(async (transaction) => {
      const paymentSnap = await transaction.get(paymentRef);
      if (!paymentSnap.exists) throw new Error('Pagamento não registrado.');
      const paymentData = paymentSnap.data();
      if (paymentData.status === 'RECEIVED') return;
      if (Number(verifiedPayment.value) !== Number(paymentData.valor)) {
        throw new Error('Valor recebido não corresponde ao pedido.');
      }
      const storeRef = adminDb.collection('stores').doc(paymentData.lojaId);
      const storeSnap = await transaction.get(storeRef);
      if (!storeSnap.exists) throw new Error('Loja do pagamento não encontrada.');
      if (paymentData.tipo === 'destaque') {
        const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        const expiryIso = expires.toISOString();
        const highlightRef = adminDb.collection('destaques_ativos').doc(paymentData.lojaId);
        transaction.update(storeRef, {
          emDestaque: true,
          destaqueAte: expiryIso,
          bannerUrl: paymentData.bannerUrl,
          updatedAt: FieldValue.serverTimestamp(),
        });
        transaction.set(highlightRef, {
          lojaId: paymentData.lojaId,
          lojaNome: String(storeSnap.data().nome || '').trim() || 'Saborô',
          cidade: String(storeSnap.data().cidade || '').trim() || 'Balsas',
          descontoTexto: paymentData.descontoDestaque || '50%',
          bannerUrl: paymentData.bannerUrl,
          icone: '🔥',
          ativo: true,
          expiraEm: expiryIso,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      } else if (paymentData.tipo === 'selo') {
        const expiryIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        transaction.update(storeRef, {
          seloVerificado: true,
          seloAte: expiryIso,
          seloQualidade: 'Super Experiência',
          emDestaque: true,
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else if (paymentData.tipo === 'cupom') {
        transaction.update(storeRef, {
          saldoCupons: FieldValue.increment(Number(paymentData.quantidade || 0)),
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        throw new Error('Tipo de benefício inválido.');
      }
      transaction.update(paymentRef, {
        status: 'RECEIVED',
        confirmedAt: FieldValue.serverTimestamp(),
        asaasEvent: event,
      });
    });
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('Erro no webhook Asaas:', error);
    return res.status(500).json({ error: 'Falha ao processar webhook.' });
  }
});

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true, built: fs.existsSync(distIndex) });
});

app.use(
  express.static(distDir, {
    setHeaders(res, filePath) {
      if (
        filePath.endsWith('sw.js') ||
        filePath.endsWith('manifest.json') ||
        filePath.endsWith('index.html')
      ) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);

app.get('*', async (_req, res) => {
  if (!fs.existsSync(distIndex)) {
    await ensureDistBuild();
  }
  if (fs.existsSync(distIndex)) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(distIndex);
  }
  return res.status(200).send('<!doctype html><html><head><meta http-equiv="refresh" content="2"><title>Saborô.</title></head><body>Preparando Saborô...</body></html>');
});

// Sobe o servidor imediatamente para evitar 503 na inicialização da hospedagem
app.listen(port, () => {
  console.log(`Saborô. servidor ativo na porta ${port}`);
  if (!fs.existsSync(distIndex)) {
    ensureDistBuild();
  }
});
