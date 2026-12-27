import React, { useEffect, useState } from 'react';
import { BellRing, Bike, Plus, Trash2, X } from 'lucide-react';
import {
  deleteMotoboyByOwnerFirestore,
  saveMotoboyByOwnerFirestore,
  subscribeOwnerMotoboys,
  updateMotoboyActiveByOwnerFirestore,
  type MotoboyProfileDoc,
} from '../firebase';
import type { BranchOrder } from '../types/saboro';
import { triggerServerPushNotification } from '../utils/webPushClient';
import {
  cleanMotoboyUid,
  formatMotoboyName,
  formatMotoboyPhone,
  formatMotoboyPlate,
} from '../utils/motoboyFormat';

interface OwnerMotoboysSectionProps {
  storeId: string;
  storeName: string;
  storeCity: string;
  orders: BranchOrder[];
  onToast: (msg: string) => void;
}

export const OwnerMotoboysSection: React.FC<OwnerMotoboysSectionProps> = ({
  storeId,
  storeName,
  storeCity,
  orders,
  onToast,
}) => {
  const [motoboys, setMotoboys] = useState<MotoboyProfileDoc[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [uidInput, setUidInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [plateInput, setPlateInput] = useState('');
  const [pixInput, setPixInput] = useState('');
  const [cityInput, setCityInput] = useState(storeCity || 'Redenção - PA');
  const [saving, setSaving] = useState(false);
  const [notifyingUid, setNotifyingUid] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');

  useEffect(() => {
    const unsub = subscribeOwnerMotoboys(storeId, setMotoboys);
    return () => unsub();
  }, [storeId]);

  const activeOrders = orders.filter(
    (o) => o.status === 'pix_recebido' || o.status === 'em_rota'
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = cleanMotoboyUid(uidInput);
    if (!cleanUid || !nameInput.trim()) {
      onToast('Informe o UID Google e o nome do motoboy.');
      return;
    }
    setSaving(true);
    const res = await saveMotoboyByOwnerFirestore({
      uid: cleanUid,
      name: formatMotoboyName(nameInput),
      phone: formatMotoboyPhone(phoneInput),
      plate: formatMotoboyPlate(plateInput),
      pixKey: pixInput.trim(),
      city: cityInput.trim() || storeCity || 'Redenção - PA',
      ativo: true,
    });
    setSaving(false);
    if (!res.ok) {
      onToast(res.error || 'Não foi possível cadastrar o motoboy.');
      return;
    }
    setUidInput('');
    setNameInput('');
    setPhoneInput('');
    setPlateInput('');
    setPixInput('');
    setShowForm(false);
    onToast('Motoboy cadastrado e ativado!');
  };

  const handleToggleAtivo = async (m: MotoboyProfileDoc) => {
    const res = await updateMotoboyActiveByOwnerFirestore(m.uid, !m.ativo);
    if (!res.ok) {
      onToast(res.error || 'Não foi possível atualizar o status.');
      return;
    }
    const label = formatMotoboyName(m.name);
    onToast(m.ativo ? `${label} desativado.` : `${label} ativado!`);
  };

  const handleDelete = async (m: MotoboyProfileDoc) => {
    const ok = await deleteMotoboyByOwnerFirestore(m.uid);
    onToast(ok ? `${m.name} removido.` : 'Não foi possível remover.');
  };

  const handleNotifyMotoboy = async (m: MotoboyProfileDoc) => {
    const order =
      activeOrders.find((o) => o.id === selectedOrderId) || activeOrders[0];
    const cleanCode = order ? order.id.replace(/^#/, '') : 'RETIRADA';
    setNotifyingUid(m.uid);
    await triggerServerPushNotification(
      'delivery_assigned',
      {
        storeId,
        storeName,
        orderId: cleanCode,
        orderCode: cleanCode,
        motoboyUid: m.uid,
      },
      `assign-${storeId}-${cleanCode}-${m.uid}-${Date.now()}`
    );
    setNotifyingUid(null);
    onToast(`Aviso de entrega enviado para ${m.name}!`);
  };

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 sm:p-5 space-y-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#1F1A17] flex items-center gap-2">
              <Bike className="w-4 h-4 text-[#C62F2B]" />
              <span>Motoboys da loja</span>
            </h2>
            <p className="text-xs text-[#6E5C52]">
              Cadastre seus entregadores pelo UID Google exibido ao entrar em /motoboy.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#C62F2B] hover:bg-[#A92420] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? 'Cancelar' : 'Cadastrar motoboy'}</span>
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={(e) => void handleSave(e)}
            className="rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="UID Google do motoboy"
                value={uidInput}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                onChange={(e) => setUidInput(cleanMotoboyUid(e.target.value))}
                className="h-10 px-3 rounded-xl bg-white border border-[#E9DCC8] text-xs font-medium text-[#1F1A17]"
              />
              <input
                type="text"
                placeholder="Nome completo"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#E9DCC8] text-xs font-medium text-[#1F1A17]"
              />
              <input
                type="tel"
                placeholder="WhatsApp (94) 99999-9999"
                value={phoneInput}
                onChange={(e) => setPhoneInput(formatMotoboyPhone(e.target.value))}
                className="h-10 px-3 rounded-xl bg-white border border-[#E9DCC8] text-xs font-medium text-[#1F1A17]"
              />
              <input
                type="text"
                placeholder="Placa da moto"
                value={plateInput}
                onChange={(e) => setPlateInput(formatMotoboyPlate(e.target.value))}
                className="h-10 px-3 rounded-xl bg-white border border-[#E9DCC8] text-xs font-medium uppercase text-[#1F1A17]"
              />
              <input
                type="text"
                placeholder="Chave PIX"
                value={pixInput}
                onChange={(e) => setPixInput(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#E9DCC8] text-xs font-medium text-[#1F1A17]"
              />
              <input
                type="text"
                placeholder="Cidade"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#E9DCC8] text-xs font-medium text-[#1F1A17]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Salvar e ativar'}
            </button>
          </form>
        )}

        {activeOrders.length > 0 && motoboys.length > 0 && (
          <div className="rounded-2xl bg-[#FFF8EE] border border-[#EADFCF] p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-[#5A463A]">
              Pedido para chamar o motoboy:
            </label>
            <select
              value={selectedOrderId || activeOrders[0]?.id || ''}
              onChange={(e) => setSelectedOrderId(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#E9DCC8] text-xs font-bold text-[#1F1A17]"
            >
              {activeOrders.map((ord) => (
                <option key={ord.id} value={ord.id}>
                  Pedido {ord.id} · R$ {ord.total.toFixed(2).replace('.', ',')}
                </option>
              ))}
            </select>
          </div>
        )}

        {motoboys.length === 0 ? (
          <p className="text-xs text-[#6E5C52] py-4 text-center">
            Nenhum motoboy cadastrado na sua loja ainda. Peça ao entregador para abrir{' '}
            <strong>saboro.pro/motoboy</strong>, copiar o UID Google e cadastre acima.
          </p>
        ) : (
          <div className="space-y-2.5">
            {motoboys.map((m) => (
              <div
                key={m.uid}
                className="rounded-2xl border border-[#E9DCC8] bg-[#FFFBF5] p-3.5 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#1F1A17] truncate">
                    {formatMotoboyName(m.name)}
                  </p>
                  <p className="text-[11px] text-[#6E5C52] truncate">
                    {m.city} · {m.ativo ? 'Ativo' : 'Inativo'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {m.ativo && (
                    <button
                      type="button"
                      disabled={notifyingUid === m.uid}
                      onClick={() => void handleNotifyMotoboy(m)}
                      className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#C62F2B] hover:bg-[#A92420] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>{notifyingUid === m.uid ? 'Enviando...' : 'Chamar entrega'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleToggleAtivo(m)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer ${
                      m.ativo
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-100 text-amber-900 border border-amber-300'
                    }`}
                  >
                    {m.ativo ? 'Ativo' : 'Ativar'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${m.name}`}
                    onClick={() => void handleDelete(m)}
                    className="min-h-[36px] min-w-[36px] rounded-full bg-red-50 hover:bg-red-100 text-[#C62F2B] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
