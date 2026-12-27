import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  checkMotoboyDeleteWithServer,
  createMotoboyDeliveryFirestore,
  deleteMotoboyAdminFirestore,
  deleteMotoboyDeliveryFirestore,
  enterMotoboyMasterViewWithAudit,
  saveMotoboyAdminFirestore,
  subscribeAllMotoboyDeliveries,
  subscribeAllMotoboys,
  type MotoboyDeliveryDoc,
  type MotoboyProfileDoc,
} from '../firebase';
import type { Restaurant } from '../types/saboro';
import {
  cleanMotoboyUid,
  formatMotoboyName,
  formatMotoboyPhone,
  formatMotoboyPlate,
  normalizeMotoboySearch,
} from '../utils/motoboyFormat';
import { SaboroMotoboyApp } from './SaboroMotoboyApp';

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

const ACTIVE_DELIVERY_STATUSES = new Set([
  'aceita',
  'no_restaurante',
  'em_rota',
  'no_cliente',
]);

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const AdminMasterMotoboysSection: React.FC<AdminMasterMotoboysSectionProps> = ({
  stores,
  onToast,
}) => {
  const [motoboys, setMotoboys] = useState<MotoboyProfileDoc[]>([]);
  const [deliveries, setDeliveries] = useState<MotoboyDeliveryDoc[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDetailsUid, setExpandedDetailsUid] = useState<string | null>(null);

  // Add motoboy form
  const [showAddMotoboy, setShowAddMotoboy] = useState(false);
  const [uidInput, setUidInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [plateInput, setPlateInput] = useState('');
  const [pixInput, setPixInput] = useState('');
  const [cityInput, setCityInput] = useState('Redenção - PA');
  const [savingMotoboy, setSavingMotoboy] = useState(false);

  // Edit motoboy modal
  const [editingMotoboy, setEditingMotoboy] = useState<MotoboyProfileDoc | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPlate, setEditPlate] = useState('');
  const [editCity, setEditCity] = useState('Redenção - PA');
  const [editPix, setEditPix] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Toggle Ativo confirmation modal
  const [toggleTarget, setToggleTarget] = useState<MotoboyProfileDoc | null>(null);
  const [togglingAtivo, setTogglingAtivo] = useState(false);

  // Delete confirmation / blocked modal
  const [deleteTarget, setDeleteTarget] = useState<MotoboyProfileDoc | null>(null);
  const [deletingMotoboy, setDeletingMotoboy] = useState(false);
  const [serverDeleteError, setServerDeleteError] = useState<string | null>(null);

  // Read-only Master Mode view
  const [enteringUid, setEnteringUid] = useState<string | null>(null);
  const [viewingMotoboy, setViewingMotoboy] = useState<MotoboyProfileDoc | null>(null);

  // Add real delivery form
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

  const filteredMotoboys = useMemo(() => {
    const q = normalizeMotoboySearch(searchQuery);
    const qDigits = searchQuery.replace(/\D/g, '');
    const qPlate = searchQuery.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!q) return motoboys;
    return motoboys.filter((m) => {
      const nameMatch = normalizeMotoboySearch(formatMotoboyName(m.name)).includes(q);
      const phoneFormatted = formatMotoboyPhone(m.phone);
      const phoneDigits = (m.phone || '').replace(/\D/g, '');
      const phoneMatch =
        phoneFormatted.toLowerCase().includes(q) ||
        (qDigits.length > 0 && phoneDigits.includes(qDigits));
      const plateNormalized = (m.plate || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const plateMatch =
        (m.plate || '').toLowerCase().includes(q) ||
        (qPlate.length > 0 && plateNormalized.includes(qPlate));
      const uidMatch = m.uid.toLowerCase().includes(q);
      return nameMatch || phoneMatch || plateMatch || uidMatch;
    });
  }, [motoboys, searchQuery]);

  const getMotoboyPendingInfo = (uid: string) => {
    let activeCount = 0;
    let pendingPix = 0;
    for (const d of deliveries) {
      if (d.courierUid !== uid) continue;
      if (ACTIVE_DELIVERY_STATUSES.has(d.status)) {
        activeCount += 1;
      } else if (d.status === 'entregue' && d.pixStatus === 'aguardando_pix') {
        pendingPix += (Number(d.baseEarnings) || 0) + (Number(d.bonus) || 0);
      }
    }
    return {
      activeCount,
      pendingPix: Math.round(pendingPix * 100) / 100,
    };
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      onToast('UID copiado!');
    } catch {
      onToast(uid);
    }
  };

  const handleEnterAsMotoboy = async (m: MotoboyProfileDoc) => {
    if (enteringUid) return;
    setEnteringUid(m.uid);
    const displayName = formatMotoboyName(m.name);
    const res = await enterMotoboyMasterViewWithAudit(m.uid, displayName);
    setEnteringUid(null);
    if (!res.ok) {
      onToast(res.error || 'Acesso negado pelo servidor.');
      return;
    }
    setViewingMotoboy({
      ...m,
      name: displayName,
      phone: formatMotoboyPhone(m.phone),
      plate: formatMotoboyPlate(m.plate),
    });
  };

  const openEditModal = (m: MotoboyProfileDoc) => {
    setEditingMotoboy(m);
    setEditName(formatMotoboyName(m.name));
    setEditPhone(formatMotoboyPhone(m.phone));
    setEditPlate(formatMotoboyPlate(m.plate));
    setEditCity(m.city || 'Redenção - PA');
    setEditPix(m.pixKey || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMotoboy) return;
    const cleanName = formatMotoboyName(editName);
    const cleanPhone = formatMotoboyPhone(editPhone);
    const cleanPlate = formatMotoboyPlate(editPlate);
    const cleanCity = editCity.trim() || 'Redenção - PA';
    const cleanPix = editPix.trim();
    if (cleanName.length < 2) {
      onToast('Informe o nome completo do motoboy.');
      return;
    }
    setSavingEdit(true);
    const res = await saveMotoboyAdminFirestore({
      uid: editingMotoboy.uid,
      storeId: editingMotoboy.storeId,
      name: cleanName,
      email: editingMotoboy.email,
      photoUrl: editingMotoboy.photoUrl,
      phone: cleanPhone,
      plate: cleanPlate,
      pixKey: cleanPix,
      city: cleanCity,
      ativo: editingMotoboy.ativo,
      online: editingMotoboy.online,
      existingCreatedAt: editingMotoboy.createdAt,
    });
    setSavingEdit(false);
    if (!res.ok) {
      onToast(res.error || 'Não foi possível salvar as alterações.');
      return;
    }
    setEditingMotoboy(null);
    onToast(`Dados de ${cleanName} atualizados!`);
  };

  const handleCreateMotoboy = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formatMotoboyName(nameInput);
    const cleanUid = cleanMotoboyUid(uidInput);
    if (!cleanUid || !cleanName) {
      onToast('Informe o UID Google e o nome do motoboy.');
      return;
    }
    setSavingMotoboy(true);
    const res = await saveMotoboyAdminFirestore({
      uid: cleanUid,
      name: cleanName,
      plate: formatMotoboyPlate(plateInput),
      phone: formatMotoboyPhone(phoneInput),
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

  const handleConfirmToggleAtivo = async () => {
    if (!toggleTarget || togglingAtivo) return;
    const m = toggleTarget;
    const nextAtivo = !m.ativo;
    const cleanName = formatMotoboyName(m.name);
    setTogglingAtivo(true);
    const res = await saveMotoboyAdminFirestore({
      uid: m.uid,
      storeId: m.storeId,
      name: cleanName,
      email: m.email,
      photoUrl: m.photoUrl,
      plate: formatMotoboyPlate(m.plate),
      phone: formatMotoboyPhone(m.phone),
      pixKey: m.pixKey,
      city: m.city,
      ativo: nextAtivo,
      online: nextAtivo ? m.online : false,
      existingCreatedAt: m.createdAt,
    });
    setTogglingAtivo(false);
    setToggleTarget(null);
    if (!res.ok) {
      onToast(res.error || 'Não foi possível atualizar status.');
      return;
    }
    onToast(nextAtivo ? `${cleanName} ativado!` : `${cleanName} desativado.`);
  };

  const handleOpenDeleteModal = (m: MotoboyProfileDoc) => {
    setServerDeleteError(null);
    setDeleteTarget(m);
  };

  const handleConfirmDeleteMotoboy = async () => {
    if (!deleteTarget || deletingMotoboy) return;
    const info = getMotoboyPendingInfo(deleteTarget.uid);
    if (info.activeCount > 0 || info.pendingPix > 0) {
      return;
    }
    setDeletingMotoboy(true);
    setServerDeleteError(null);
    const serverCheck = await checkMotoboyDeleteWithServer(deleteTarget.uid);
    if (!serverCheck.ok) {
      setDeletingMotoboy(false);
      setServerDeleteError(
        serverCheck.error || 'Exclusão bloqueada pelo servidor.'
      );
      return;
    }
    const ok = await deleteMotoboyAdminFirestore(deleteTarget.uid);
    setDeletingMotoboy(false);
    const removedName = formatMotoboyName(deleteTarget.name);
    setDeleteTarget(null);
    onToast(ok ? `${removedName} removido.` : 'Não foi possível remover.');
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

  const deletePendingInfo = deleteTarget
    ? getMotoboyPendingInfo(deleteTarget.uid)
    : { activeCount: 0, pendingPix: 0 };
  const isDeleteBlocked =
    deletePendingInfo.activeCount > 0 || deletePendingInfo.pendingPix > 0;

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
              Adicione e gerencie entregadores reais pelo UID Google.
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
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                onChange={(e) => setUidInput(cleanMotoboyUid(e.target.value))}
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
                onChange={(e) => setPhoneInput(formatMotoboyPhone(e.target.value))}
                className="h-10 px-3 rounded-xl bg-white border border-[#EADFCF] text-xs font-medium text-[#1F1713]"
              />
              <input
                type="text"
                placeholder="Placa da moto"
                value={plateInput}
                onChange={(e) => setPlateInput(formatMotoboyPlate(e.target.value))}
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

        {/* Busca por nome, telefone ou placa */}
        {motoboys.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-[#7A6658] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome, telefone ou placa..."
              aria-label="Buscar motoboy por nome, telefone ou placa"
              className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-medium text-[#1F1713] placeholder:text-[#9A8577] focus:outline-none focus:border-[#D92027]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#7A6658] hover:text-[#1F1713] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {motoboys.length === 0 ? (
          <p className="text-xs text-[#7A6658] py-4 text-center">
            Nenhum motoboy real cadastrado ainda. Peça o UID Google do entregador (exibido ao entrar em /motoboy) e cadastre acima.
          </p>
        ) : filteredMotoboys.length === 0 ? (
          <p className="text-xs text-[#7A6658] py-4 text-center">
            Nenhum motoboy encontrado para &ldquo;{searchQuery}&rdquo;.
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredMotoboys.map((m) => {
              const displayName = formatMotoboyName(m.name);
              const displayPhone = m.phone ? formatMotoboyPhone(m.phone) : 'Sem telefone';
              const displayPlate = m.plate ? formatMotoboyPlate(m.plate) : 'Sem placa';
              const isExpanded = expandedDetailsUid === m.uid;
              const isEntering = enteringUid === m.uid;

              return (
                <article
                  key={m.uid}
                  className="rounded-2xl border border-[#EADFCF] bg-[#FFFBF5] p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold text-[#1F1713] truncate">
                        {displayName}
                      </p>
                      <p className="text-[11px] text-[#7A6658] mt-0.5 tabular-nums">
                        {displayPhone} · {displayPlate} · {m.city || 'Redenção - PA'}
                      </p>
                    </div>

                    {/* Chave Ativo / Inativo com confirmação */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={m.ativo}
                      aria-label={`${m.ativo ? 'Desativar' : 'Ativar'} ${displayName}`}
                      onClick={() => setToggleTarget(m)}
                      className="inline-flex items-center gap-2 shrink-0 cursor-pointer group"
                    >
                      <span
                        className={`text-[11px] font-extrabold ${
                          m.ativo ? 'text-emerald-700' : 'text-[#7A6658]'
                        }`}
                      >
                        {m.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                      <span
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          m.ativo ? 'bg-emerald-600' : 'bg-[#D6C7B5]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                            m.ativo ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  {/* Ações do card */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isEntering}
                      onClick={() => void handleEnterAsMotoboy(m)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#1F1713] hover:bg-[#352923] disabled:opacity-60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isEntering ? 'Validando...' : 'Entrar como motoboy'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(m)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#EADFCF] hover:border-[#D92027]/40 text-[#1F1713] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setExpandedDetailsUid((prev) => (prev === m.uid ? null : m.uid))
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-[#7A6658] hover:text-[#1F1713] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Detalhes</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label={`Excluir ${displayName}`}
                      onClick={() => handleOpenDeleteModal(m)}
                      className="min-h-[36px] min-w-[36px] ml-auto rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Detalhes recolhidos (UID + Copiar + PIX) */}
                  {isExpanded && (
                    <div className="rounded-xl bg-[#FFF8EE] border border-[#EADFCF] p-3 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-[#7A6658]">UID: </span>
                          <code className="text-[#1F1713] font-semibold break-all">
                            {m.uid}
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyUid(m.uid)}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-[#EADFCF] hover:border-[#D92027]/40 text-[#1F1713] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </button>
                      </div>
                      <p className="text-[#1F1713] break-all">
                        <span className="font-bold text-[#7A6658]">PIX: </span>
                        {m.pixKey || '—'}
                      </p>
                      {m.email && (
                        <p className="text-[#1F1713] break-all">
                          <span className="font-bold text-[#7A6658]">E-mail: </span>
                          {m.email}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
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
                    {d.courierName ? ` · Motoboy: ${formatMotoboyName(d.courierName)}` : ''}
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

      {/* Modal: Editar Motoboy */}
      {editingMotoboy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar motoboy"
          className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-md bg-white rounded-3xl border border-[#EADFCF] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1F1713]">
                Editar motoboy
              </h3>
              <button
                type="button"
                aria-label="Fechar edição"
                onClick={() => setEditingMotoboy(null)}
                className="w-9 h-9 rounded-full bg-[#FFF8EE] text-[#7A6658] hover:text-[#1F1713] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#1F1713]">Nome</span>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Nome completo"
                  maxLength={120}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-medium text-[#1F1713] focus:outline-none focus:border-[#D92027]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#1F1713]">Telefone</span>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(formatMotoboyPhone(e.target.value))}
                    placeholder="(94) 99999-9999"
                    maxLength={20}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-medium text-[#1F1713] focus:outline-none focus:border-[#D92027]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#1F1713]">Placa</span>
                  <input
                    type="text"
                    value={editPlate}
                    onChange={(e) => setEditPlate(formatMotoboyPlate(e.target.value))}
                    placeholder="ABC-1D23"
                    maxLength={10}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-medium uppercase text-[#1F1713] focus:outline-none focus:border-[#D92027]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#1F1713]">Cidade</span>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  placeholder="Redenção - PA"
                  maxLength={100}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-medium text-[#1F1713] focus:outline-none focus:border-[#D92027]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#1F1713]">Chave PIX</span>
                <input
                  type="text"
                  value={editPix}
                  onChange={(e) => setEditPix(e.target.value)}
                  placeholder="CPF, celular ou e-mail"
                  maxLength={160}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-medium text-[#1F1713] focus:outline-none focus:border-[#D92027]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditingMotoboy(null)}
                className="min-h-[44px] rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-bold text-[#1F1713] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[44px] rounded-xl bg-[#D92027] hover:bg-[#B8141A] disabled:opacity-60 text-xs font-extrabold text-white cursor-pointer"
              >
                {savingEdit ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Confirmação Ativo / Inativo */}
      {toggleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar mudança de status"
          className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white rounded-3xl border border-[#EADFCF] p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-extrabold text-[#1F1713]">
              {toggleTarget.ativo
                ? `Desativar ${formatMotoboyName(toggleTarget.name)}?`
                : `Ativar ${formatMotoboyName(toggleTarget.name)}?`}
            </h3>
            <p className="text-xs text-[#7A6658] leading-relaxed">
              {toggleTarget.ativo
                ? 'Ao desativar, o motoboy fica offline e deixa de receber novas entregas até ser ativado novamente.'
                : 'Ao ativar, o motoboy volta a ter acesso às corridas disponíveis no app.'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={togglingAtivo}
                onClick={() => setToggleTarget(null)}
                className="min-h-[44px] rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-bold text-[#1F1713] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={togglingAtivo}
                onClick={() => void handleConfirmToggleAtivo()}
                className={`min-h-[44px] rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-60 ${
                  toggleTarget.ativo
                    ? 'bg-[#D92027] hover:bg-[#B8141A]'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {togglingAtivo ? 'Salvando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmação / Bloqueio de Exclusão */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Excluir motoboy"
          className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white rounded-3xl border border-[#EADFCF] p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-2.5">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  isDeleteBlocked || serverDeleteError
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-red-50 text-[#D92027]'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-[#1F1713]">
                  {isDeleteBlocked || serverDeleteError
                    ? 'Exclusão bloqueada'
                    : `Excluir ${formatMotoboyName(deleteTarget.name)}?`}
                </h3>
                {isDeleteBlocked ? (
                  <p className="text-xs text-[#7A6658] leading-relaxed">
                    Não é possível excluir enquanto houver pendências:
                    {deletePendingInfo.activeCount > 0 && (
                      <>
                        {' '}
                        <strong>
                          {deletePendingInfo.activeCount} entrega(s) em andamento
                        </strong>
                      </>
                    )}
                    {deletePendingInfo.activeCount > 0 && deletePendingInfo.pendingPix > 0 && ' e '}
                    {deletePendingInfo.pendingPix > 0 && (
                      <>
                        <strong>{formatBRL(deletePendingInfo.pendingPix)} a pagar</strong>
                      </>
                    )}
                    .
                  </p>
                ) : serverDeleteError ? (
                  <p className="text-xs text-[#D92027] font-semibold leading-relaxed">
                    {serverDeleteError}
                  </p>
                ) : (
                  <p className="text-xs text-[#7A6658] leading-relaxed">
                    Esta ação remove o cadastro de{' '}
                    <strong>{formatMotoboyName(deleteTarget.name)}</strong> e o acesso dele ao
                    painel de motoboy.
                  </p>
                )}
              </div>
            </div>

            {isDeleteBlocked || serverDeleteError ? (
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setServerDeleteError(null);
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#1F1713] text-white text-xs font-extrabold cursor-pointer"
              >
                Entendi
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={deletingMotoboy}
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[44px] rounded-xl bg-[#FFF8EE] border border-[#EADFCF] text-xs font-bold text-[#1F1713] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deletingMotoboy}
                  onClick={() => void handleConfirmDeleteMotoboy()}
                  className="min-h-[44px] rounded-xl bg-[#D92027] hover:bg-[#B8141A] disabled:opacity-60 text-xs font-extrabold text-white cursor-pointer"
                >
                  {deletingMotoboy ? 'Verificando...' : 'Excluir'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Overlay: Modo Master (somente visualização) */}
      {viewingMotoboy && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#FDF6EC]">
          <SaboroMotoboyApp
            impersonateMotoboy={viewingMotoboy}
            isMasterReadOnly
            onExitMasterMode={() => setViewingMotoboy(null)}
          />
        </div>
      )}
    </div>
  );
};
