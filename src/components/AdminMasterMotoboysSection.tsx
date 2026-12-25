import React, { useEffect, useState } from 'react';
import { Bike, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import {
  createMotoboyDeliveryFirestore,
  deleteMotoboyAdminFirestore,
  deleteMotoboyDeliveryFirestore,
  saveMotoboyAdminFirestore,
  subscribeAllMotoboyDeliveries,
  subscribeAllMotoboys,
  type MotoboyDeliveryDoc,
  type MotoboyProfileDoc,
} from '../firebase';
import type { Restaurant } from '../types/saboro';

interface AdminMasterMotoboysSectionProps {
  stores: Restaurant[];
  onToast: (msg: string) => void;
}

const STATUS_LABELS: Record<string, string> = {
  disponivel: 'Disponível',
  aceita: 'Aceita',
  no_restaurante: 'No restaurante',
  em_rota: 'Em rota',
  no_cliente: 'No cliente',
  entregue: 'Entregue',
  cancelada: 'Cancelada',
};

export const AdminMasterMotoboysSection: React.FC<AdminMasterMotoboysSectionProps> = ({
  stores,
  onToast,
}) => {
  const [motoboys, setMotoboys] = useState<MotoboyProfileDoc[]>([]);
  const [deliveries, setDeliveries] = useState<MotoboyDeliveryDoc[]>([]);

  const [showAddMotoboy, setShowAddMotoboy] = useState(false);
  const [uidInput, setUidInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [plateInput, setPlateInput] = useState('');
  const [pixInput, setPixInput] = useState('');
  const [cityInput, setCityInput] = useState('Redenção - PA');
  const [savingMotoboy, setSavingMotoboy] = useState(false);

  const [showAddDelivery, setShowAddDelivery] = useState(false);
  const [delStoreId, setDelStoreId] = useState(stores[0]?.id || '');
  const [delOrderNumber, setDelOrderNumber] = useState('');
  const [delPickupNeighborhood, setDelPickupNeighborhood] = useState('Centro');
  const [delCustomerName, setDelCustomerName] = useState('');
  const [delCustomerAddress, setDelCustomerAddress] = useState('');
  const [delDeliveryNeighborhood, setDelDeliveryNeighborhood] = useState('');
  const [delCustomerPhone, setDelCustomerPhone] = useState('');
  const [delDistanceKm, setDelDistanceKm] = useState('2.0');
  const [delBaseEarnings, setDelBaseEarnings] = useState('7.00');
  const [delIsFome20, setDelIsFome20] = useState(false);
  const [delBonus, setDelBonus] = useState('0');
  const [savingDelivery, setSavingDelivery] = useState(false);

  useEffect(() => {
    const unsub1 = subscribeAllMotoboys(setMotoboys);
    const unsub2 = subscribeAllMotoboyDeliveries(setDeliveries);
    return () => {
      unsub1();
      unsub2();
    };
  }, []);

  const realStores = stores.filter((s) => !s.isDemo);

  const handleCreateMotoboy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uidInput.trim() || !nameInput.trim()) {
      onToast('Informe o UID Google e o nome do motoboy.');
      return;
    }
    setSavingMotoboy(true);
    const res = await saveMotoboyAdminFirestore({
      uid: uidInput.trim(),
      name: nameInput.trim(),
      plate: plateInput.trim().toUpperCase(),
      phone: phoneInput.trim(),
      pixKey: pixInput.trim(),
      city: cityInput.trim() || 'Redenção - PA',
      ativo: true,
    });
    setSavingMotoboy(false);
    if (!res.ok) {
      onToast(res.error || 'Não foi possível cadastrar o motoboy.');
      return;
    }
    setUidInput('');
    setNameInput('');
    setPhoneInput('');
    setPlateInput('');
    setPixInput('');
    setShowAddMotoboy(false);
    onToast('Motoboy real cadastrado e ativado!');
  };

  const handleToggleAtivo = async (m: MotoboyProfileDoc) => {
    const res = await saveMotoboyAdminFirestore({
      uid: m.uid,
      name: m.name,
      email: m.email,
      photoUrl: m.photoUrl,
      plate: m.plate,
      phone: m.phone,
      pixKey: m.pixKey,
      city: m.city,
      ativo: !m.ativo,
      online: m.online,
      existingCreatedAt: m.createdAt,
    });
    if (!res.ok) {
      onToast(res.error || 'Não foi possível atualizar status.');
      return;
    }
    onToast(m.ativo ? `${m.name} desativado.` : `${m.name} aprovado e ativado!`);
  };

  const handleDeleteMotoboy = async (m: MotoboyProfileDoc) => {
    const ok = await deleteMotoboyAdminFirestore(m.uid);
    onToast(ok ? `${m.name} removido.` : 'Não foi possível remover.');
  };

  const handleCreateDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedStore =
      realStores.find((s) => s.id === delStoreId) ||
      stores.find((s) => s.id === delStoreId) ||
      realStores[0];
    if (!selectedStore) {
      onToast('Selecione um restaurante real.');
      return;
    }
    if (!delOrderNumber.trim() || !delCustomerName.trim() || !delCustomerAddress.trim()) {
      onToast('Preencha número do pedido, nome e endereço do cliente.');
      return;
    }
    setSavingDelivery(true);
    const res = await createMotoboyDeliveryFirestore({
      orderNumber: delOrderNumber.trim(),
      restaurantId: selectedStore.id,
      restaurantName: selectedStore.name,
      restaurantAddress: selectedStore.city || 'Redenção - PA',
      restaurantPhone: selectedStore.whatsappNumber || '',
      pickupNeighborhood: delPickupNeighborhood.trim() || 'Centro',
      deliveryNeighborhood: delDeliveryNeighborhood.trim(),
      customerName: delCustomerName.trim(),
      customerAddress: delCustomerAddress.trim(),
      customerPhone: delCustomerPhone.trim(),
      city: selectedStore.city || 'Redenção - PA',
      distanceKm: Number(delDistanceKm.replace(',', '.')) || 0,
      baseEarnings: Number(delBaseEarnings.replace(',', '.')) || 0,
      isFome20: delIsFome20,
      bonus: delIsFome20 ? Number(delBonus.replace(',', '.')) || 0 : 0,
    });
    setSavingDelivery(false);
    if (!res.ok) {
      onToast(res.error || 'Erro ao publicar entrega.');
      return;
    }
    setDelOrderNumber('');
    setDelCustomerName('');
    setDelCustomerAddress('');
    setDelDeliveryNeighborhood('');
    setDelCustomerPhone('');
    setShowAddDelivery(false);
    onToast('Entrega real enviada para os motoboys ativos!');
  };

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white rounded-2xl border border-[#EADFCF] p-3.5 text-center">
          <p className="text-xl font-black text-[#1F1713] tabular-nums">{motoboys.length}</p>
          <p className="text-[11px] font-bold text-[#7A6658]">Cadastrados</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#EADFCF] p-3.5 text-center">
          <p className="text-xl font-black text-emerald-700 tabular-nums">
            {motoboys.filter((m) => m.ativo).length}
          </p>
          <p className="text-[11px] font-bold text-[#7A6658]">Ativos</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#EADFCF] p-3.5 text-center">
          <p className="text-xl font-black text-[#D92027] tabular-nums">
            {deliveries.filter((d) => d.status === 'disponivel').length}
          </p>
          <p className="text-[11px] font-bold text-[#7A6658]">Corridas abertas</p>
        </div>
      </div>

      {/* Cadastro real de Motoboys */}
      <section className="bg-white rounded-3xl border border-[#EADFCF] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#1F1713] flex items-center gap-2">
              <Bike className="w-4 h-4 text-[#D92027]" />
              <span>Motoboys reais (nuvem)</span>
            </h2>
            <p className="text-xs text-[#7A6658]">
              Aprove autocadastros ou adicione um entregador real pelo UID Google.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddMotoboy((v) => !v)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#D92027] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showAddMotoboy ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAddMotoboy ? 'Cancelar' : 'Adicionar motoboy'}</span>
          </button>
        </div>

        {showAddMotoboy && (
          <form
            onSubmit={(e) => void handleCreateMotoboy(e)}
            className="rounded-2xl bg-[#FFF8EE] border border-[#EADFCF] p-4 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="UID Google do motoboy"
                value={uidInput}
                onChange={(e) => setUidInput(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Nome completo"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="tel"
                placeholder="WhatsApp (94) 99999-9999"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Placa da moto"
                value={plateInput}
                onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium uppercase text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Chave PIX"
                value={pixInput}
                onChange={(e) => setPixInput(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Cidade"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
            </div>
            <button
              type="submit"
              disabled={savingMotoboy}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {savingMotoboy ? 'Salvando...' : 'Salvar e ativar motoboy'}
            </button>
          </form>
        )}

        {motoboys.length === 0 ? (
          <p className="text-xs text-[#7A6658] py-4 text-center">
            Nenhum motoboy real cadastrado ainda. Peça para o entregador entrar em /motoboy com Google ou adicione acima.
          </p>
        ) : (
          <div className="space-y-2.5">
            {motoboys.map((m) => (
              <div
                key={m.uid}
                className="rounded-2xl border border-[#EADFCF] bg-[#FFFBF5] p-3.5 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#1F1713] truncate">{m.name}</p>
                  <p className="text-[11px] text-[#7A6658] truncate">
                    {m.phone || 'Sem telefone'} · {m.plate || 'Sem placa'} · {m.city}
                  </p>
                  <p className="text-[10px] text-[#9A8577] truncate">
                    UID: {m.uid} · PIX: {m.pixKey || '—'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleAtivo(m)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer ${
                      m.ativo
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-100 text-amber-900 border border-amber-300'
                    }`}
                  >
                    {m.ativo ? 'Ativo ✓' : 'Aprovar / Ativar'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${m.name}`}
                    onClick={() => void handleDeleteMotoboy(m)}
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Despacho real de entregas */}
      <section className="bg-white rounded-3xl border border-[#EADFCF] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#1F1713]">
              Corridas reais
            </h2>
            <p className="text-xs text-[#7A6658]">
              Publique uma entrega real para aparecer imediatamente no app do motoboy.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddDelivery((v) => !v)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FFB52E] hover:bg-[#eab024] text-[#1F1713] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showAddDelivery ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAddDelivery ? 'Cancelar' : 'Nova corrida real'}</span>
          </button>
        </div>

        {showAddDelivery && (
          <form
            onSubmit={(e) => void handleCreateDelivery(e)}
            className="rounded-2xl bg-[#FFF8EE] border border-[#EADFCF] p-4 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={delStoreId}
                onChange={(e) => setDelStoreId(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              >
                <option value="">Selecione a loja...</option>
                {(realStores.length > 0 ? realStores : stores).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Nº do pedido (ex: #105)"
                value={delOrderNumber}
                onChange={(e) => setDelOrderNumber(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Nome do cliente"
                value={delCustomerName}
                onChange={(e) => setDelCustomerName(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="tel"
                placeholder="WhatsApp do cliente"
                value={delCustomerPhone}
                onChange={(e) => setDelCustomerPhone(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Endereço do cliente"
                value={delCustomerAddress}
                onChange={(e) => setDelCustomerAddress(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713] sm:col-span-2"
              />
              <input
                type="text"
                placeholder="Bairro retirada"
                value={delPickupNeighborhood}
                onChange={(e) => setDelPickupNeighborhood(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Bairro entrega"
                value={delDeliveryNeighborhood}
                onChange={(e) => setDelDeliveryNeighborhood(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Distância km (ex: 2.4)"
                value={delDistanceKm}
                onChange={(e) => setDelDistanceKm(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Valor da entrega R$ (ex: 7.00)"
                value={delBaseEarnings}
                onChange={(e) => setDelBaseEarnings(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1F1713]">
                <input
                  type="checkbox"
                  checked={delIsFome20}
                  onChange={(e) => setDelIsFome20(e.target.checked)}
                />
                FOME 20 min (bônus)
              </label>
              {delIsFome20 && (
                <input
                  type="text"
                  placeholder="Bônus R$"
                  value={delBonus}
                  onChange={(e) => setDelBonus(e.target.value)}
                  className="h-9 w-28 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={savingDelivery}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D92027] hover:bg-[#B8141A] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {savingDelivery ? 'Publicando...' : 'Publicar corrida real'}
            </button>
          </form>
        )}

        {deliveries.length === 0 ? (
          <p className="text-xs text-[#7A6658] py-4 text-center">
            Nenhuma corrida real cadastrada ainda.
          </p>
        ) : (
          <div className="space-y-2.5">
            {deliveries.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl border border-[#EADFCF] bg-[#FFFBF5] p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#1F1713] truncate">
                    {d.orderNumber} · {d.restaurantName} → {d.customerName}
                  </p>
                  <p className="text-[11px] text-[#7A6658] truncate">
                    {STATUS_LABELS[d.status] || d.status} · R${' '}
                    {(d.baseEarnings + d.bonus).toFixed(2).replace('.', ',')}
                    {d.courierName ? ` · Motoboy: ${d.courierName}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {d.status === 'entregue' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {d.pixStatus === 'recebido' ? 'PIX pago' : 'Aguardando PIX'}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remover corrida ${d.orderNumber}`}
                    onClick={async () => {
                      const ok = await deleteMotoboyDeliveryFirestore(d.id);
                      onToast(ok ? 'Corrida removida.' : 'Erro ao remover corrida.');
                    }}
                    className="min-h-[34px] min-w-[34px] rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
