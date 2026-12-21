import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  CloudRain,
  CloudSun,
  Compass,
  Home,
  LogOut,
  Mic,
  MicOff,
  Package,
  RotateCcw,
  Send,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken, streamChatMessage } from './api';
import { AuthScreen } from './components/AuthScreen';
import { CartPanel } from './components/CartPanel';
import { ExploreView } from './components/ExploreView';
import { GroupOrderPage } from './components/GroupOrderPage';
import { MarkdownLite } from './components/MarkdownLite';
import { OrderTracker } from './components/OrderTracker';
import { ProfileModal } from './components/ProfileModal';
import { ToolTrace } from './components/ToolTrace';
import type {
  CartView,
  ChatMessage,
  OrderPreview,
  OrderView,
  PreferencesData,
  ToolTraceEntry,
  UserProfile,
} from './types';

type Tab = 'chat' | 'explore' | 'orders';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function App() {
  const groupMatch = window.location.pathname.match(/^\/group\/([A-Za-z0-9]+)$/);
  if (groupMatch) {
    return <GroupOrderPage code={groupMatch[1]} />;
  }
  return <MainWorkspace />;
}

function dedupeOrders(list: OrderView[]): OrderView[] {
  const seen = new Set<string>();
  const out: OrderView[] = [];
  for (const o of list) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    out.push(o);
  }
  return out;
}

function upsertOrder(prev: OrderView[], incoming: OrderView): OrderView[] {
  const exists = prev.some((o) => o.id === incoming.id);
  const next = exists
    ? prev.map((o) => (o.id === incoming.id ? incoming : o))
    : [incoming, ...prev];
  return dedupeOrders(next);
}

function MainWorkspace() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [prefs, setPrefs] = useState<PreferencesData | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [showHome, setShowHome] = useState(false);
  const [agentMode, setAgentMode] = useState<{ provider: string; model: string } | null>(null);

  const [tab, setTab] = useState<Tab>('chat');
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const [cart, setCart] = useState<CartView | null>(null);
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueAck, setHighValueAck] = useState(false);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);

  // Bonus: Voice ordering state
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((t) => (t?.msg === msg ? null : t)), 3500);
  }, []);

  const refreshCart = useCallback(async () => {
    const c = await api.cart();
    setCart(c);
  }, []);

  const refreshOrders = useCallback(async () => {
    const res = await api.orders();
    setOrders(dedupeOrders(res.orders));
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const [meRes, cartRes, ordRes, chatRes] = await Promise.all([
      api.me(),
      api.cart(),
      api.orders(),
      api.chatHistory(),
    ]);
    setUser(meRes.user);
    setPrefs(meRes.preferences);
    setCart(cartRes);
    setOrders(dedupeOrders(ordRes.orders));
    setMessages(chatRes.messages);
  }, []);

  useEffect(() => {
    api.health().then((h) => setAgentMode(h.agent_mode)).catch(() => {});
    const token = getStoredToken();
    if (!token) {
      setAuthReady(true);
      return;
    }
    refreshWorkspace()
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setAuthReady(true));
  }, [refreshWorkspace]);

  // Live SSE order tracking stream (G3)
  useEffect(() => {
    if (!user) return;
    const token = getStoredToken();
    if (!token) return;

    const es = new EventSource(`/api/orders/stream?token=${encodeURIComponent(token)}`);
    es.addEventListener('order_update', (ev) => {
      try {
        const updated = JSON.parse((ev as MessageEvent).data) as OrderView;
        setOrders((prev) => upsertOrder(prev, updated));
      } catch {
        // ignore parse error
      }
    });
    return () => es.close();
  }, [user]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const speakText = (text: string) => {
    if (!speakReplies || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/[*_`>#]/g, '').slice(0, 320);
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = 'en-IN';
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis issues
    }
  };

  const toggleVoiceInput = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice input is not supported in this browser (try Chrome or Edge).', 'err');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setInput('');
    setTab('chat');

    const userMsg: ChatMessage = {
      id: `local_u_${Date.now()}`,
      role: 'user',
      content: text,
      tool_calls: [],
    };
    const assistantId = `local_a_${Date.now()}`;
    const placeholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      tool_calls: [],
      streaming: true,
    };

    setMessages((prev) => [...prev, userMsg, placeholder]);
    setSending(true);

    let streamedText = '';
    const collectedTools: ToolTraceEntry[] = [];

    try {
      await streamChatMessage(text, {
        onToolEnd: (entry) => {
          collectedTools.push(entry);
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, tool_calls: [...collectedTools] } : m))
          );
        },
        onDelta: (chunk) => {
          streamedText += chunk;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: streamedText } : m))
          );
        },
        onPreview: (p) => {
          setPreview(p);
          setHighValueAck(false);
        },
        onOrder: (o) => {
          setOrders((prev) => upsertOrder(prev, o));
          if (o.status === 'PLACED') {
            setPreview(null);
            setHighValueAck(false);
          }
        },
        onDone: (res) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: res.reply,
                    tool_calls: res.tool_calls,
                    streaming: false,
                    meta: {
                      preview: res.preview,
                      order: res.order,
                      provider: res.provider,
                      model: res.model,
                      latency_ms: res.latency_ms,
                      cost_usd: res.cost_usd,
                      fallback_used: res.fallback_used,
                      fallback_reason: res.fallback_reason,
                    },
                  }
                : m
            )
          );
          speakText(res.reply);
        },
        onError: (msg) => {
          showToast(msg, 'err');
        },
      });
      await Promise.all([refreshCart(), refreshOrders()]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Something went wrong';
      showToast(errMsg, 'err');
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, content: `Error: ${errMsg}`, streaming: false } : m
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handleAuthed = async (token: string, authedUser: UserProfile) => {
    setStoredToken(token);
    setUser(authedUser);
    setShowHome(false);
    await refreshWorkspace();
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setStoredToken(null);
    setUser(null);
    setShowHome(false);
    setCart(null);
    setPreview(null);
    setMessages([]);
    setOrders([]);
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    setCartBusy(true);
    try {
      const updated = await api.updateCartItem(dishId, qty);
      setCart(updated);
      setPreview(null);
      setHighValueAck(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update cart', 'err');
    } finally {
      setCartBusy(false);
    }
  };

  const handleClearCart = async () => {
    setCartBusy(true);
    try {
      const updated = await api.clearCart();
      setCart(updated);
      setPreview(null);
      setHighValueAck(false);
    } finally {
      setCartBusy(false);
    }
  };

  const handlePreviewOrder = async () => {
    setCartBusy(true);
    try {
      const p = await api.previewOrder();
      setPreview(p);
      setHighValueAck(false);
      showToast(`Confirmation ID issued: ${p.confirmation_id}`, 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not preview order', 'err');
    } finally {
      setCartBusy(false);
    }
  };

  const handleConfirmOrder = async (confirmationId: string, highValueConfirmed: boolean) => {
    setCartBusy(true);
    try {
      const order = await api.placeOrder(confirmationId, highValueConfirmed);
      setOrders((prev) => upsertOrder(prev, order));
      setPreview(null);
      setHighValueAck(false);
      await refreshCart();
      showToast(`Order ${order.id} placed! Tracking live.`, 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order blocked', 'err');
    } finally {
      setCartBusy(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const updated = await api.cancelOrder(orderId);
      setOrders((prev) => upsertOrder(prev, updated));
      showToast(`Order ${orderId} cancelled`, 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not cancel order', 'err');
    }
  };

  const handleClearChat = async () => {
    await api.clearChat();
    setMessages([]);
    setPreview(null);
    setHighValueAck(false);
  };

  if (!authReady) {
    return (
      <div className="ed-canvas flex min-h-screen items-center justify-center">
        <div className="ed-surface inline-flex items-center gap-2.5 rounded-full px-5 py-2.5 text-xs font-medium tracking-wide text-[#5C564F]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#C84B31]" />
          Loading Twiggy...
        </div>
      </div>
    );
  }

  if (!user || showHome) {
    return (
      <AuthScreen
        onAuthed={handleAuthed}
        currentUser={user}
        onEnterWorkspace={() => setShowHome(false)}
      />
    );
  }

  const activeOrder = orders.find(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'
  );

  const weather = prefs?.weather;

  const quickPrompts = [
    ...(prefs?.usual_prompt ? [prefs.usual_prompt] : []),
    ...(prefs?.time_of_day.suggestionPrompts || []),
    'Order something spicy under ₹300 arriving in 30 minutes',
    'Bhai kuch teekha veg mangwa do 300 ke andar',
  ].slice(0, 4);

  const firstName = user.name.split(' ')[0];

  return (
    <div className="ed-workspace-bg flex h-screen flex-col overflow-hidden text-[#181614]">
      {/* Crisp Editorial Top Header */}
      <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-[#E6DFD4] bg-white/90 px-3 py-2.5 backdrop-blur-xl lg:px-5">
        {/* Left: Segmented pill nav including Home front page */}
        <nav className="inline-flex w-fit items-center gap-0.5 rounded-full bg-[#F2ECE2] p-1">
          <button
            type="button"
            onClick={() => setShowHome(true)}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-medium text-[#5C564F] transition hover:bg-white/70 hover:text-[#181614]"
            title="View front page"
            aria-label="Front page"
          >
            <Home className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Home</span>
          </button>
          {(
            [
              { id: 'chat', label: 'Chat', icon: Bot },
              { id: 'explore', label: 'Explore', icon: Compass },
              {
                id: 'orders',
                label: orders.length ? `Orders (${orders.length})` : 'Orders',
                icon: Package,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-wide transition ${
                  active
                    ? 'bg-white text-[#181614] shadow-[0_2px_8px_rgba(24,22,20,0.08)]'
                    : 'text-[#5C564F] hover:bg-white/50 hover:text-[#181614]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Center: Clickable Serif italic wordmark */}
        <button
          type="button"
          onClick={() => setShowHome(true)}
          className="flex flex-col items-center transition hover:opacity-75"
          title="Back to front page"
        >
          <span className="font-wordmark text-2xl leading-none text-[#181614] sm:text-[28px]">
            Twiggy
          </span>
          <span className="mt-0.5 hidden font-mono text-[9px] uppercase tracking-[0.16em] text-[#8A837A] sm:block">
            {agentMode
              ? agentMode.provider === 'deterministic'
                ? 'MCP Local · $0'
                : `MCP · ${agentMode.provider}`
              : 'MCP Streamable HTTP'}
          </span>
        </button>

        {/* Right: Profile & utility pills */}
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="ed-pill-ghost hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-[#181614]"
            title="Edit safety profile & copy MCP Bearer token"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#1B6B4A]" />
            <span className="capitalize">{user.diet}</span>
            <span className="text-[#D5CCBE]">·</span>
            <span className="text-[#5C564F]">{user.city}</span>
            {user.allergens.length > 0 && (
              <span
                className="ml-0.5 h-1.5 w-1.5 rounded-full bg-[#C84B31]"
                title={`Blocking: ${user.allergens.join(', ')}`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6DFD4] bg-white text-[#5C564F] transition hover:bg-[#EFEAE1] hover:text-[#181614]"
            title="Profile & MCP Key"
            aria-label="Profile & MCP Key"
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#E6DFD4] bg-white text-[#181614] transition hover:bg-[#EFEAE1] lg:hidden"
            aria-label="Open order bag"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {cart && cart.item_count > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#C84B31] font-mono text-[9px] font-bold text-white">
                {cart.item_count}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6DFD4] bg-white text-[#5C564F] transition hover:border-[#F5C9C9] hover:bg-[#FDEEEE] hover:text-[#A62B2B]"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {tab === 'chat' && (
            <>
              {/* Live SSE order banner */}
              {activeOrder && (
                <div className="shrink-0 border-b border-[#E6DFD4] bg-[#FBF9F5] px-4 py-2.5 lg:px-8">
                  <div className="mx-auto max-w-3xl">
                    <OrderTracker order={activeOrder} onCancel={handleCancelOrder} compact />
                  </div>
                </div>
              )}

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
                <div className="mx-auto max-w-3xl space-y-5">
                  {messages.length === 0 && (
                    <div className="py-4 sm:py-8">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5C564F]">
                          <span className="h-2 w-2 rounded-full bg-[#C84B31]" />
                          {prefs?.time_of_day.slot || 'Ready'} · {user.city}
                        </span>

                        {weather && (
                          <span className="ed-badge-neutral inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-[10px]">
                            {weather.is_rainy ? (
                              <CloudRain className="h-3 w-3 text-[#1B6B4A]" />
                            ) : (
                              <CloudSun className="h-3 w-3 text-[#C84B31]" />
                            )}
                            {weather.temp_c}°C · {weather.condition}
                          </span>
                        )}
                      </div>

                      <h1 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-[#181614] sm:text-[42px] sm:leading-[1.08]">
                        {prefs?.time_of_day.greeting || 'Good evening'},{' '}
                        <span className="font-wordmark text-[1.14em] font-normal text-[#181614]">
                          {firstName}
                        </span>
                      </h1>

                      <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5C564F]">
                        {weather?.mood_tip ||
                          `Enforcing ${user.diet} diet${user.allergens.length > 0 ? ` and blocking ${user.allergens.join(', ')}` : ''} inside /mcp. Try English, Hinglish, or voice.`}
                      </p>

                      <div className="ed-hairline my-6 border-t" />

                      <div className="grid gap-3 sm:grid-cols-2">
                        {quickPrompts.map((p, i) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => sendMessage(p)}
                            className="ed-surface-hover group flex items-start gap-3.5 rounded-2xl p-4 text-left"
                          >
                            <span className="mt-0.5 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#C84B31]">
                              0{i + 1}
                            </span>
                            <span className="text-[13px] font-medium leading-snug text-[#2C2824] group-hover:text-[#181614]">
                              &ldquo;{p}&rdquo;
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[92%] sm:max-w-[82%] ${
                          msg.role === 'user'
                            ? 'rounded-3xl rounded-br-md bg-[#181614] px-4 py-2.5 text-sm font-medium text-white shadow-[0_6px_20px_rgba(24,22,20,0.14)]'
                            : 'ed-surface rounded-3xl rounded-bl-md px-5 py-4 text-[#181614]'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <p className="leading-relaxed">{msg.content}</p>
                        ) : msg.content ? (
                          <MarkdownLite content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-wider text-[#5C564F]">
                            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#C84B31]" />
                            Calling Twiggy /mcp tools...
                          </div>
                        )}

                        {msg.role === 'assistant' && msg.meta?.latency_ms !== undefined && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#EFEAE1] pt-2 font-mono text-[10px] uppercase tracking-wider text-[#8A837A]">
                            <span className="tabular-nums">{msg.meta.latency_ms}ms</span>
                            {msg.meta.provider && <span>· {msg.meta.provider}</span>}
                            {msg.meta.cost_usd ? (
                              <span className="tabular-nums">
                                · ${msg.meta.cost_usd.toFixed(5)}
                              </span>
                            ) : (
                              <span className="ed-badge-emerald px-1.5 py-0.5 text-[9px] leading-none">
                                $0
                              </span>
                            )}
                            {msg.meta.fallback_used && (
                              <span
                                className="ed-badge-amber px-1.5 py-0.5 text-[9px] leading-none"
                                title={msg.meta.fallback_reason || 'LLM fallback used'}
                              >
                                Fallback
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {msg.role === 'assistant' && msg.tool_calls.length > 0 && (
                        <div className="w-full max-w-[92%] sm:max-w-[82%]">
                          <ToolTrace calls={msg.tool_calls} />
                        </div>
                      )}
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
              </div>

              {/* Clean Floating White Pill Composer */}
              <div className="shrink-0 px-3 pb-4 pt-2 lg:px-8">
                <div className="mx-auto max-w-3xl">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendMessage();
                    }}
                    className="ed-surface flex items-center gap-1.5 rounded-full p-1.5 shadow-[0_10px_30px_rgba(24,22,20,0.08)]"
                  >
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                        listening
                          ? 'animate-pulse bg-[#C84B31] text-white'
                          : 'text-[#5C564F] hover:bg-[#EFEAE1] hover:text-[#181614]'
                      }`}
                      title="Voice ordering (Speech-to-Text)"
                      aria-label="Voice ordering"
                    >
                      {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    </button>

                    <input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder='Ask for "spicy veg under ₹300 in 30 min" or "haan confirm"...'
                      className="flex-1 bg-transparent px-2 py-1.5 text-sm text-[#181614] placeholder:text-[#9B948B] focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => setSpeakReplies((v) => !v)}
                      className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-full transition sm:flex ${
                        speakReplies
                          ? 'bg-[#E6F2EC] text-[#1B6B4A]'
                          : 'text-[#8A837A] hover:bg-[#EFEAE1] hover:text-[#181614]'
                      }`}
                      title="Toggle spoken replies (Text-to-Speech)"
                      aria-label="Toggle spoken replies"
                    >
                      {speakReplies ? (
                        <Volume2 className="h-4 w-4" />
                      ) : (
                        <VolumeX className="h-4 w-4" />
                      )}
                    </button>

                    {messages.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearChat}
                        className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8A837A] transition hover:bg-[#EFEAE1] hover:text-[#181614] sm:flex"
                        title="New conversation"
                        aria-label="New conversation"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={sending || !input.trim()}
                      className="ed-pill-primary inline-flex h-9 shrink-0 items-center gap-1.5 px-4 text-xs"
                    >
                      <span className="hidden sm:inline">Send</span>
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            </>
          )}

          {tab === 'explore' && (
            <ExploreView
              user={user}
              onAddedToCart={() => {
                refreshCart();
                setPreview(null);
              }}
              onToast={showToast}
            />
          )}

          {tab === 'orders' && (
            <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
              <div className="mx-auto max-w-3xl space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5C564F]">
                      <span className="h-2 w-2 rounded-full bg-[#1B6B4A]" />
                      Real-time SSE stream
                    </span>
                    <h2 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#181614]">
                      Live Orders
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProfileOpen(true)}
                    className="ed-pill-ghost px-4 py-1.5 text-xs"
                  >
                    MCP Key &amp; Config
                  </button>
                </div>
                {orders.length === 0 ? (
                  <div className="ed-surface rounded-3xl p-12 text-center text-sm text-[#8A837A]">
                    No orders yet. Ask Twiggy to craft your first meal.
                  </div>
                ) : (
                  orders.map((order) => (
                    <OrderTracker
                      key={order.id}
                      order={order}
                      onCancel={handleCancelOrder}
                    />
                  ))
                )}
              </div>
            </div>
          )}
        </main>

        {/* Desktop Right Cart Panel */}
        <div className="hidden w-[348px] shrink-0 lg:block">
          <CartPanel
            cart={cart}
            preview={preview}
            highValueAcknowledged={highValueAck}
            busy={cartBusy}
            onUpdateQty={handleUpdateQty}
            onClear={handleClearCart}
            onPreview={handlePreviewOrder}
            onConfirmOrder={handleConfirmOrder}
            onAcknowledgeHighValue={() => setHighValueAck(true)}
          />
        </div>
      </div>

      {/* Mobile Cart Drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#181614]/45 backdrop-blur-sm lg:hidden">
          <div className="relative h-full w-full max-w-sm bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#E6DFD4] bg-white text-[#5C564F] hover:bg-[#EFEAE1] hover:text-[#181614]"
              aria-label="Close bag"
            >
              <X className="h-4 w-4" />
            </button>
            <CartPanel
              cart={cart}
              preview={preview}
              highValueAcknowledged={highValueAck}
              busy={cartBusy}
              onUpdateQty={handleUpdateQty}
              onClear={handleClearCart}
              onPreview={handlePreviewOrder}
              onConfirmOrder={handleConfirmOrder}
              onAcknowledgeHighValue={() => setHighValueAck(true)}
            />
          </div>
        </div>
      )}

      {profileOpen && (
        <ProfileModal
          user={user}
          onClose={() => setProfileOpen(false)}
          onUpdated={async (updated) => {
            setUser(updated);
            await refreshWorkspace();
            showToast('Profile safety rules updated', 'ok');
          }}
        />
      )}

      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 z-50 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium shadow-[0_12px_32px_rgba(24,22,20,0.16)] ${
            toast.tone === 'err'
              ? 'border-[#F5C9C9] bg-[#FDEEEE] text-[#A62B2B]'
              : 'border-[#E6DFD4] bg-[#181614] text-white'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              toast.tone === 'err' ? 'bg-[#A62B2B]' : 'bg-[#6EE7B7]'
            }`}
          />
          {toast.msg}
        </div>
      )}
    </div>
  );
}
export default App;
