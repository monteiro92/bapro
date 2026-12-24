import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, MapPin, RotateCcw, Send, Star, X } from 'lucide-react';
import type {
  BoostRequest,
  Neighborhood,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  RestaurantId,
} from '../types/saboro';
import {
  buildCityStoresForSaboroIa,
  requestSaboroIaRecommendation,
  type SaboroIaHistoryTurn,
  type SaboroIaRecommendation,
} from '../utils/saboroIaClient';
import {
  buildSaboroQuickPrompts,
  pickRandomMenuItem,
  SURPRISE_PROMPT_LABEL,
} from '../utils/saboroQuickPrompts';

type SaboroIaModalProps = {
  isOpen: boolean;
  stores: Restaurant[];
  stories: PromoStory[];
  promoCards: PromoCarouselCard[];
  boostRequests: BoostRequest[];
  currentNeighborhood: Neighborhood;
  hasChosenNeighborhood: boolean;
  onClose: () => void;
  onOpenStore: (storeId: RestaurantId) => void;
};

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  recommendations?: SaboroIaRecommendation[];
  isError?: boolean;
};

function cleanAssistantReplyText(rawText: string): string {
  return rawText
    .replace(
      /\[([^\]]+)\]\(\s*(?:https?:\/\/[^\s)]+)?\/loja\/[A-Za-z0-9_%-]+\/?(?:\?[^\s)]*)?\s*\)/gi,
      (_full, label: string) => {
        const trimmed = String(label || '').trim();
        if (/^(?:abrir|ver|acessar)?\s*(?:o\s*)?(?:card[aá]pio|loja|link|menu|aqui)$/i.test(trimmed)) {
          return '';
        }
        return trimmed;
      }
    )
    .replace(
      /\s*[\(\[]\s*(?:https?:\/\/[^\s\)\]]+)?\/loja\/[A-Za-z0-9_%-]+\/?(?:\?[^\s\)\]]*)?\s*[\)\]]/gi,
      ''
    )
    .replace(/\s*\[id:\s*[^\]]+\]/gi, '')
    .replace(
      /\s*(?:https?:\/\/[^\s,;!?)]+)?\/loja\/[A-Za-z0-9_%-]+\/?(?:\?[^\s,;!?)]*)?/gi,
      ''
    )
    .replace(/\(\s*\)|\[\s*\]/g, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;])(?=[A-Za-zÀ-ÿ])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function SaboroIaModal({
  isOpen,
  stores,
  stories,
  promoCards,
  boostRequests,
  currentNeighborhood,
  hasChosenNeighborhood,
  onClose,
  onOpenStore,
}: SaboroIaModalProps) {
  const [cityScope, setCityScope] = useState<string | undefined>(undefined);
  const [inputValue, setInputValue] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const cityContext = useMemo(
    () =>
      buildCityStoresForSaboroIa({
        stores,
        stories,
        promoCards,
        boostRequests,
        currentNeighborhood,
        hasChosenNeighborhood,
        cityScope,
      }),
    [
      stores,
      stories,
      promoCards,
      boostRequests,
      currentNeighborhood,
      hasChosenNeighborhood,
      cityScope,
    ]
  );

  const openStores = useMemo(
    () => [...cityContext.sponsoredStores, ...cityContext.organicStores],
    [cityContext.organicStores, cityContext.sponsoredStores]
  );

  const quickPrompts = useMemo(
    () => (isOpen ? buildSaboroQuickPrompts(openStores, new Date()) : []),
    [isOpen, openStores]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => {
        scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, messages.length, isLoading]);

  if (!isOpen) return null;

  const totalOpenCount =
    cityContext.sponsoredStores.length + cityContext.organicStores.length;

  const sendPrompt = async (rawPrompt: string, displayText?: string) => {
    const prompt = rawPrompt.trim();
    const visibleText = (displayText ?? rawPrompt).trim();
    if (!prompt || !visibleText || isLoading) return;

    setLastFailedPrompt(null);
    setInputValue('');

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: visibleText,
    };

    const history: SaboroIaHistoryTurn[] = messages
      .filter((m) => !m.isError)
      .slice(-6)
      .map((m) => ({
        role: m.role,
        text: m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const result = await requestSaboroIaRecommendation({
        message: prompt,
        cityName: cityContext.cityName,
        history,
        sponsoredStores: cityContext.sponsoredStores,
        organicStores: cityContext.organicStores,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `ia-${Date.now()}`,
          role: 'assistant',
          text: result.reply,
          recommendations: result.recommendations,
        },
      ]);
    } catch (err) {
      const errMessage =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível consultar a Saborô IA agora.';
      setLastFailedPrompt(prompt);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: errMessage,
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(inputValue);
  };

  const handleQuickPromptClick = (label: string) => {
    if (label === SURPRISE_PROMPT_LABEL) {
      const randomPick = pickRandomMenuItem(openStores);
      if (randomPick) {
        const pricePart =
          randomPick.effectivePrice > 0
            ? ` (R$ ${randomPick.effectivePrice.toFixed(2).replace('.', ',')})`
            : '';
        void sendPrompt(
          `Me surpreenda! Indique especificamente o item "${randomPick.itemName}"${pricePart} da loja "${randomPick.storeName}", escolhido aleatoriamente entre os cardápios abertos.`,
          SURPRISE_PROMPT_LABEL
        );
        return;
      }
    }
    void sendPrompt(label);
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="saboro-ia-title"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 popup-backdrop-opening"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] sm:max-w-[520px] h-[88dvh] sm:h-[82dvh] max-h-[720px] bg-[#FAF7F2] dark:bg-[#1A1310] text-[#241B19] dark:text-[#FFF7F2] border-t sm:border border-[#E9E1DC] dark:border-[#3A2924] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden popup-card-opening"
      >
        {/* Drag handle mobile */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-[#D8CFC8] dark:bg-[#3A2924]" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-[#E9E1DC] dark:border-[#3A2924] bg-white dark:bg-[#221815] shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-10 h-10 rounded-full overflow-hidden bg-[#FFF6E0] border border-[#F59E0B]/45 shadow-xs shrink-0">
                  <img
                    src="/pwa-512x512.png?v=3"
                    alt="Saborô IA"
                    className="w-full h-full object-cover object-top"
                  />
                </span>
                <div className="min-w-0">
                  <h2
                    id="saboro-ia-title"
                    className="text-lg font-black tracking-tight text-[#241B19] dark:text-[#FFF7F2] leading-tight"
                  >
                    Saborô <span className="text-[#D92027]">IA</span>
                  </h2>
                  <p className="text-xs font-semibold text-[#5C534F] dark:text-[#B9A9A2] truncate">
                    Indicações reais dos cardápios abertos hoje
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setLastFailedPrompt(null);
                  }}
                  aria-label="Nova conversa"
                  title="Nova conversa"
                  className="w-11 h-11 rounded-full bg-[#FAF7F2] dark:bg-[#2A1C18] border border-[#E5DDD5] dark:border-[#3A2924] text-[#5C534F] dark:text-[#D6C7C0] hover:text-[#241B19] dark:hover:text-white flex items-center justify-center transition active:scale-95"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={2.2} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar Saborô IA"
                className="w-11 h-11 rounded-full bg-[#FAF7F2] dark:bg-[#2A1C18] border border-[#E5DDD5] dark:border-[#3A2924] text-[#241B19] dark:text-[#FFF7F2] hover:bg-[#EDE6DF] dark:hover:bg-[#3A2924] flex items-center justify-center transition active:scale-95"
              >
                <X className="w-5 h-5" strokeWidth={2.4} />
              </button>
            </div>
          </div>

          {/* Escopo de cidade e contagem de lojas */}
          <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0 text-xs font-bold text-[#5C534F] dark:text-[#B9A9A2]">
              <MapPin className="w-3.5 h-3.5 text-[#D92027] shrink-0" />
              <label htmlFor="saboro-ia-city" className="sr-only">
                Cidade das recomendações
              </label>
              <select
                id="saboro-ia-city"
                value={cityScope || (cityContext.cityName.includes(',') ? 'all' : cityContext.cityName)}
                onChange={(e) => setCityScope(e.target.value)}
                className="bg-[#FAF7F2] dark:bg-[#2A1C18] border border-[#E5DDD5] dark:border-[#3A2924] rounded-lg px-2 py-1 text-xs font-extrabold text-[#241B19] dark:text-[#FFF7F2] focus:outline-none focus:ring-2 focus:ring-[#D92027]/30 max-w-[200px] truncate"
              >
                {!cityContext.availableCities.includes(currentNeighborhood.cityState) && (
                  <option value={currentNeighborhood.cityState}>
                    {currentNeighborhood.cityState}
                  </option>
                )}
                {cityContext.availableCities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
                <option value="all">Todas as cidades</option>
              </select>
            </div>

            <span className="text-[11px] font-bold text-[#5C534F] dark:text-[#B9A9A2] tabular-nums">
              {totalOpenCount} {totalOpenCount === 1 ? 'loja aberta' : 'lojas abertas'}
              {cityContext.sponsoredStores.length > 0
                ? ` · ${cityContext.sponsoredStores.length} em destaque`
                : ''}
            </span>
          </div>
        </div>

        {/* Conversa / Resultados */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#221815] border border-[#E9E1DC] dark:border-[#3A2924] p-4 shadow-xs">
                <p className="text-sm font-extrabold text-[#241B19] dark:text-[#FFF7F2]">
                  O que bateu a vontade hoje?
                </p>
                <p className="text-xs text-[#5C534F] dark:text-[#B9A9A2] mt-1 leading-relaxed">
                  Me conte o prato, estilo de comida ou faixa de preço que você procura. Eu comparo os cardápios abertos na cidade e mando o link direto para pedir.
                </p>
              </div>

              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#5C534F] dark:text-[#B9A9A2] mb-2">
                  Sugestões rápidas
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleQuickPromptClick(prompt)}
                      disabled={isLoading}
                      className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#221815] border border-[#E5DDD5] dark:border-[#3A2924] hover:border-[#D92027]/50 text-left text-xs font-extrabold text-[#241B19] dark:text-[#FFF7F2] transition active:scale-[0.99] flex items-center justify-between gap-2"
                    >
                      <span>{prompt}</span>
                      <ArrowUpRight className="w-4 h-4 text-[#D92027] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#241B19] dark:bg-[#D92027] text-white px-4 py-2.5 text-sm font-semibold shadow-xs">
                    {msg.text}
                  </div>
                ) : msg.isError ? (
                  <div className="w-full rounded-2xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-800 dark:text-red-200 space-y-2">
                    <p className="font-bold">{msg.text}</p>
                    {lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendPrompt(lastFailedPrompt)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#D92027] text-white font-extrabold text-xs inline-flex items-center gap-1.5 active:scale-95 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Tentar novamente
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="w-full space-y-3">
                    <div className="rounded-2xl rounded-bl-md bg-white dark:bg-[#221815] border border-[#E9E1DC] dark:border-[#3A2924] px-4 py-3 text-sm leading-relaxed text-[#241B19] dark:text-[#FFF7F2] shadow-xs">
                      {cleanAssistantReplyText(msg.text)}
                    </div>

                    {msg.recommendations && msg.recommendations.length > 0 && (
                      <div className="space-y-2.5">
                        {msg.recommendations.map((rec) => (
                          <div
                            key={`${msg.id}-${rec.storeId}`}
                            className={`rounded-2xl bg-white dark:bg-[#221815] border p-3.5 shadow-xs transition ${
                              rec.isSponsored
                                ? 'border-[#F2A20C]/60 dark:border-[#F2A20C]/40'
                                : 'border-[#E9E1DC] dark:border-[#3A2924]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h3 className="text-[15px] font-black text-[#241B19] dark:text-[#FFF7F2] leading-tight">
                                    {rec.storeName}
                                  </h3>
                                  {rec.isSponsored && (
                                    <span className="text-xs font-extrabold text-[#92400E] dark:text-[#FBBF24]">
                                      (⭐ Destaque)
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-semibold text-[#5C534F] dark:text-[#B9A9A2] mt-0.5 tabular-nums flex items-center gap-1 flex-wrap">
                                  <span>{rec.category}</span>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-0.5 text-[#92400E] dark:text-[#FBBF24] font-extrabold">
                                    <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                                    {rec.rating.toFixed(1)}
                                  </span>
                                  <span>·</span>
                                  <span>{rec.eta}</span>
                                  <span>·</span>
                                  <span>{rec.deliveryFeeText}</span>
                                </p>
                              </div>
                            </div>

                            {rec.reason && (
                              <p className="mt-2 text-xs text-[#4A413D] dark:text-[#D6C7C0] leading-relaxed">
                                {rec.reason}
                              </p>
                            )}

                            {rec.suggestedItems.length > 0 && (
                              <ul className="mt-2.5 space-y-1 border-t border-[#F0EAE4] dark:border-[#3A2924] pt-2">
                                {rec.suggestedItems.map((itemText, idx) => (
                                  <li
                                    key={idx}
                                    className="text-xs font-bold text-[#241B19] dark:text-[#FFF7F2] flex items-start gap-1.5 tabular-nums"
                                  >
                                    <span className="text-[#D92027] shrink-0">•</span>
                                    <span>{itemText}</span>
                                  </li>
                                ))}
                              </ul>
                            )}

                            <a
                              href={rec.menuPath}
                              onClick={(e) => {
                                e.preventDefault();
                                onOpenStore(rec.storeId);
                              }}
                              className="mt-3 min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#D92027] hover:bg-[#B8141A] text-white text-xs font-extrabold flex items-center justify-between gap-2 transition active:scale-[0.99]"
                            >
                              <span>Abrir cardápio de {rec.storeName}</span>
                              <ArrowUpRight className="w-4 h-4 shrink-0" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {isLoading && (
            <div className="rounded-2xl rounded-bl-md bg-white dark:bg-[#221815] border border-[#E9E1DC] dark:border-[#3A2924] px-4 py-3 text-xs font-bold text-[#5C534F] dark:text-[#B9A9A2] flex items-center gap-2">
              <img
                src="/pwa-512x512.png?v=3"
                alt=""
                aria-hidden="true"
                className="w-5 h-5 rounded-full object-cover object-top bg-[#FFF6E0] animate-pulse shrink-0"
              />
              <span>Analisando os cardápios abertos na cidade...</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="px-4 sm:px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom,0px))] bg-white dark:bg-[#221815] border-t border-[#E9E1DC] dark:border-[#3A2924] shrink-0"
        >
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ex: Quero um açaí até R$ 25 ou um lanche..."
              maxLength={400}
              disabled={isLoading}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-full bg-[#FAF7F2] dark:bg-[#2A1C18] border border-[#E5DDD5] dark:border-[#3A2924] text-sm font-medium text-[#241B19] dark:text-[#FFF7F2] placeholder:text-[#786D68] focus:outline-none focus:ring-2 focus:ring-[#D92027]/30"
            />
            <button
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              aria-label="Enviar pedido para Saborô IA"
              className="min-h-[44px] min-w-[44px] px-4 rounded-full bg-[#D92027] hover:bg-[#B8141A] disabled:opacity-45 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 shrink-0"
            >
              <Send className="w-4 h-4" strokeWidth={2.3} />
              <span className="hidden sm:inline">Pedir</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
