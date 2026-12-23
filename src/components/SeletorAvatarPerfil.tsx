import React, { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Check } from 'lucide-react';
import { db } from '../firebase';

export const AVATARES_SABORO = [
  { id: 'chef-laranja', nome: 'Chef Saborô', bg: 'from-[#EA580C] to-[#C2410C]', emoji: '👨‍🍳' },
  { id: 'burger-lover', nome: 'Rei do Burger', bg: 'from-[#F59E0B] to-[#B45309]', emoji: '🍔' },
  { id: 'pizza-fan', nome: 'Mestre Pizza', bg: 'from-[#DC2626] to-[#991B1B]', emoji: '🍕' },
  { id: 'motoboy-turbo', nome: 'Entrega Turbo', bg: 'from-[#16A34A] to-[#15803D]', emoji: '🛵' },
  { id: 'cliente-vip', nome: 'Cliente VIP', bg: 'from-[#7C3AED] to-[#5B21B6]', emoji: '👑' },
  { id: 'acai-energy', nome: 'Açaí Power', bg: 'from-[#9333EA] to-[#6B21A8]', emoji: '🍧' },
  { id: 'sorriso-sabor', nome: 'Fome Zero', bg: 'from-[#0284C7] to-[#0369A1]', emoji: '😎' },
  { id: 'churras-brasa', nome: 'Na Brasa', bg: 'from-[#1F2937] to-[#111827]', emoji: '🔥' },
] as const;

export type AvatarSaboroId = (typeof AVATARES_SABORO)[number]['id'];
type AvatarSize = 'sm' | 'md' | 'lg';

type AvatarBadgeProps = {
  avatarId?: string | null;
  size?: AvatarSize;
};

export function AvatarBadge({ avatarId = 'chef-laranja', size = 'md' }: AvatarBadgeProps) {
  const avatar = AVATARES_SABORO.find((item) => item.id === avatarId) || AVATARES_SABORO[0];
  const tamanhos: Record<AvatarSize, string> = {
    sm: 'w-9 h-9 text-base',
    md: 'w-12 h-12 text-xl',
    lg: 'w-16 h-16 text-3xl',
  };

  return (
    <div
      role="img"
      aria-label={`Avatar ${avatar.nome}`}
      className={`${tamanhos[size]} rounded-full bg-gradient-to-br ${avatar.bg} border-2 border-[var(--saboro-surface)] shadow-sm flex items-center justify-center shrink-0 select-none`}
    >
      <span className="leading-none" aria-hidden="true">{avatar.emoji}</span>
    </div>
  );
}

type SeletorAvatarPerfilProps = {
  userId?: string | null;
  avatarAtual?: string;
  onSalvar?: (avatarId: AvatarSaboroId) => void;
  onErro?: (mensagem: string) => void;
};

export function SeletorAvatarPerfil({
  userId,
  avatarAtual = 'chef-laranja',
  onSalvar,
  onErro,
}: SeletorAvatarPerfilProps) {
  const [selecionado, setSelecionado] = useState<string>(avatarAtual);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setSelecionado(avatarAtual);
  }, [avatarAtual]);

  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    getDoc(doc(db, 'users', userId))
      .then((snapshot) => {
        const salvo = snapshot.exists() ? snapshot.data().avatarId : null;
        if (ativo && typeof salvo === 'string' && AVATARES_SABORO.some((item) => item.id === salvo)) {
          setSelecionado(salvo);
        }
      })
      .catch((error) => {
        console.error('Erro ao carregar avatar:', error);
      });
    return () => { ativo = false; };
  }, [userId]);

  const handleEscolher = async (avatarId: AvatarSaboroId) => {
    if (salvando) return;
    if (selecionado === avatarId) {
      onSalvar?.(avatarId);
      return;
    }
    const anterior = selecionado;
    setSelecionado(avatarId);

    if (!userId) {
      onSalvar?.(avatarId);
      return;
    }

    setSalvando(true);
    try {
      await setDoc(
        doc(db, 'users', userId),
        { uid: userId, avatarId, updatedAt: serverTimestamp() },
        { merge: true }
      );
      onSalvar?.(avatarId);
    } catch (error) {
      setSelecionado(anterior);
      console.error('Erro ao salvar avatar:', error);
      onErro?.('Não foi possível salvar seu avatar. Verifique sua conexão e tente novamente.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <section className="bg-[var(--saboro-surface)] rounded-2xl p-4 shadow-sm border border-[var(--saboro-border)] space-y-3" aria-label="Escolher avatar">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-extrabold text-[var(--saboro-text)] text-sm">Escolha seu Avatar</h3>
          <p className="text-[11px] text-[var(--saboro-muted)]">Sem precisar enviar foto — toque para aplicar</p>
        </div>
        {salvando && (
          <span className="text-[10px] font-bold text-[#EA580C]" role="status">Salvando...</span>
        )}
      </div>

      <div className="grid grid-cols-4 gap-3 pt-1">
        {AVATARES_SABORO.map((item) => {
          const ativo = selecionado === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => void handleEscolher(item.id)}
              disabled={salvando}
              aria-pressed={ativo}
              aria-label={`Selecionar avatar ${item.nome}`}
              className="flex flex-col items-center gap-1.5 group active:scale-95 transition disabled:opacity-60"
            >
              <span className="relative">
                <span className={`w-14 h-14 rounded-full bg-gradient-to-br ${item.bg} flex items-center justify-center text-2xl shadow-sm transition ${ativo ? 'ring-[3px] ring-[#EA580C] ring-offset-2 ring-offset-[var(--saboro-surface)]' : 'opacity-85 group-hover:opacity-100'}`}>
                  {item.emoji}
                </span>
                {ativo && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#15803D] border-2 border-[var(--saboro-surface)] text-white flex items-center justify-center">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </span>
              <span className={`text-[10px] text-center leading-tight ${ativo ? 'font-extrabold text-[#EA580C]' : 'font-medium text-[var(--saboro-muted)]'}`}>
                {item.nome}
              </span>
            </button>
          );
        })}
      </div>
      {!userId && (
        <p className="text-[10px] text-[var(--saboro-muted)]">Conecte sua conta Google para sincronizar o avatar entre dispositivos.</p>
      )}
    </section>
  );
}
