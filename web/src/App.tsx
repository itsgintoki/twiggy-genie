import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  CloudRain,
  CloudSun,
  Compass,
  LogOut,
  Mic,
  MicOff,
  Package,
  RotateCcw,
  Send,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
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

function MainWorkspace() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [prefs, setPrefs] = useState<PreferencesData | null>(null);
  const [authReady, setAuthReady] = useState(false);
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
    setOrders(res.orders);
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
    setOrders(ordRes.orders);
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
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === updated.id);
          if (exists) return prev.map((o) => (o.id === updated.id ? updated : o));
          return [updated, ...prev];
        });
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
          setOrders((prev) => {
            const exists = prev.some((x) => x.id === o.id);
            return exists ? prev.map((x) => (x.id === o.id ? o : x)) : [o, ...prev];
          });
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
    await refreshWorkspace();
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setStoredToken(null);
    setUser(null);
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
      setOrders((prev) => [order, ...prev]);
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
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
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
      <div className="flex min-h-screen items-center justify-center">
        <div className="nb-card bg-[#FFE14D] px-6 py-4 font-mono text-sm font-bold uppercase">
          Booting Twiggy Genie...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthed={handleAuthed} />;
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

  const promptBgColors = ['bg-[#FFE14D]', 'bg-[#B8F255]', 'bg-[#5CE1FF]', 'bg-white'];

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Top Brutalist Navbar */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b-[3px] border-[#111111] bg-white px-3 py-2.5 lg:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="nb-card-sm flex h-10 w-10 shrink-0 items-center justify-center bg-[#FF5C1A] text-white -rotate-2">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div className="hidden sm:block">
            <div className="font-display text-base font-bold uppercase leading-none text-[#111111]">
              Twiggy Genie
            </div>
            <div className="mt-0.5 font-mono text-[10px] font-bold uppercase text-neutral-600">
              {agentMode
                ? agentMode.provider === 'deterministic'
                  ? 'MCP LOCAL PLANNER (₹0)'
                  : `MCP · ${agentMode.provider.toUpperCase()}`
                : 'MCP STREAMABLE HTTP'}
            </div>
          </div>

          <nav className="ml-1 flex items-center gap-1.5">
            {(
              [
                { id: 'chat', label: 'Genie', icon: Bot },
                { id: 'explore', label: 'Menu', icon: Compass },
                { id: 'orders', label: `Orders${orders.length ? ` [${orders.length}]` : ''}`, icon: Package },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`nb-btn inline-flex items-center gap-1.5 px-3 py-1.5 font-display text-xs font-bold uppercase ${
                    active ? 'bg-[#111111] text-[#FFE14D]' : 'bg-white text-[#111111] hover:bg-[#FFE14D]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="nb-btn hidden md:inline-flex items-center gap-1.5 bg-[#B8F255] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#111111]"
            title="Edit safety profile & copy MCP Bearer token"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{user.diet}</span>
            <span>·</span>
            <span>{user.city}</span>
            {user.allergens.length > 0 && (
              <span className="border border-[#111111] bg-[#FF3B5C] px-1 text-[10px] text-white">
                NO {user.allergens.join(', ')}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="nb-btn bg-[#5CE1FF] p-2 text-[#111111]"
            title="Profile & MCP Key"
          >
            <Settings2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="nb-btn relative lg:hidden bg-[#FFE14D] p-2 text-[#111111]"
            aria-label="Open order ticket"
          >
            <ShoppingBag className="h-4 w-4" />
            {cart && cart.item_count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center border-2 border-[#111111] bg-[#FF5C1A] font-mono text-[10px] font-bold text-white">
                {cart.item_count}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="nb-btn bg-white p-2 text-[#111111] hover:bg-[#FF3B5C] hover:text-white"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <main className="flex flex-1 flex-col min-w-0 overflow-hidden">
          {tab === 'chat' && (
            <>
              {/* Live SSE order banner pushed directly into chat (G3) */}
              {activeOrder && (
                <div className="shrink-0 border-b-[3px] border-[#111111] bg-[#FFE14D]/55 px-4 py-2.5 lg:px-6">
                  <OrderTracker order={activeOrder} onCancel={handleCancelOrder} compact />
                </div>
              )}

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto px-4 py-5 lg:px-8">
                <div className="mx-auto max-w-3xl space-y-5">
                  {messages.length === 0 && (
                    <div className="pt-2">
                      <div className="nb-card-lg bg-white p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="nb-stamp inline-flex items-center gap-1.5 bg-[#FF5C1A] px-2.5 py-1 text-[11px] text-white">
                            <Sparkles className="h-3.5 w-3.5" />
                            {prefs?.time_of_day.slot || 'Ready'} · {user.city}
                          </span>

                          {weather && (
                            <span className="nb-stamp inline-flex items-center gap-1.5 bg-[#5CE1FF] px-2.5 py-1 text-[11px] text-[#111111]">
                              {weather.is_rainy ? (
                                <CloudRain className="h-3.5 w-3.5" />
                              ) : (
                                <CloudSun className="h-3.5 w-3.5" />
                              )}
                              {weather.temp_c}°C · {weather.condition}
                            </span>
                          )}
                        </div>

                        <h1 className="mt-4 font-display text-3xl font-bold uppercase leading-tight text-[#111111]">
                          {prefs?.time_of_day.greeting || 'Hey'} {user.name.split(' ')[0]},
                          <br />
                          <span className="inline-block bg-[#FFE14D] px-1.5 border-2 border-[#111111] mt-1">
                            what are we ordering?
                          </span>
                        </h1>

                        <p className="mt-3 text-xs font-semibold leading-relaxed text-neutral-700">
                          {weather?.mood_tip ||
                            `Enforcing ${user.diet} diet${user.allergens.length > 0 ? ` & blocking ${user.allergens.join(', ')}` : ''} inside /mcp. Try English, Hinglish, or voice!`}
                        </p>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {quickPrompts.map((p, i) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => sendMessage(p)}
                            className={`nb-btn flex items-start gap-3 p-3.5 text-left ${promptBgColors[i % promptBgColors.length]}`}
                          >
                            <span className="nb-stamp shrink-0 bg-[#111111] px-1.5 py-0.5 text-[10px] text-[#FFE14D]">
                              0{i + 1}
                            </span>
                            <span className="text-xs font-bold leading-snug text-[#111111]">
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
                        className={`max-w-[92%] sm:max-w-[82%] px-4 py-3 ${
                          msg.role === 'user'
                            ? 'border-2 border-[#111111] bg-[#111111] text-white shadow-[4px_4px_0_#FF5C1A] text-sm font-semibold'
                            : 'nb-card bg-white text-[#111111]'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <p className="leading-relaxed">{msg.content}</p>
                        ) : msg.content ? (
                          <MarkdownLite content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#111111]">
                            <span className="inline-block h-2.5 w-2.5 animate-pulse border border-[#111111] bg-[#FF5C1A]" />
                            Calling Twiggy /mcp tools...
                          </div>
                        )}

                        {msg.role === 'assistant' && msg.meta?.latency_ms !== undefined && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t-2 border-dashed border-[#111111]/25 pt-1.5 font-mono text-[10px] font-bold uppercase text-neutral-600">
                            <span>{msg.meta.latency_ms}ms</span>
                            {msg.meta.provider && <span>· {msg.meta.provider}</span>}
                            {msg.meta.cost_usd ? (
                              <span>· \${msg.meta.cost_usd.toFixed(5)}</span>
                            ) : (
                              <span className="bg-[#B8F255] border border-[#111111] px-1 text-[#111111]">
                                $0
                              </span>
                            )}
                            {msg.meta.fallback_used && (
                              <span
                                className="border border-[#111111] bg-[#FFE14D] px-1 text-[#111111]"
                                title={msg.meta.fallback_reason || 'LLM fallback used'}
                              >
                                FALLBACK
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

              {/* Neo-Brutalist Composer */}
              <div className="shrink-0 border-t-[3px] border-[#111111] bg-[#FFE14D] px-3 py-3 lg:px-8">
                <div className="mx-auto max-w-3xl">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendMessage();
                    }}
                    className="flex items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className={`nb-btn shrink-0 p-2.5 ${
                        listening
                          ? 'bg-[#FF3B5C] text-white animate-pulse'
                          : 'bg-white text-[#111111]'
                      }`}
                      title="Voice ordering (Speech-to-Text)"
                    >
                      {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    </button>

                    <input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder='Try "spicy veg under ₹300 in 30 min", "make it two", or "haan confirm"...'
                      className="nb-input flex-1 px-3.5 py-2.5 text-sm font-semibold placeholder:text-neutral-500"
                    />

                    <button
                      type="button"
                      onClick={() => setSpeakReplies((v) => !v)}
                      className={`nb-btn hidden sm:inline-flex shrink-0 p-2.5 ${
                        speakReplies ? 'bg-[#B8F255] text-[#111111]' : 'bg-white text-[#111111]'
                      }`}
                      title="Toggle spoken replies (Text-to-Speech)"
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
                        className="nb-btn hidden sm:inline-flex shrink-0 bg-white p-2.5 text-[#111111]"
                        title="New conversation"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={sending || !input.trim()}
                      className="nb-btn shrink-0 inline-flex items-center gap-1.5 bg-[#111111] px-4 py-2.5 font-display text-xs font-bold uppercase text-[#FFE14D]"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">Send</span>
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
            <div className="flex-1 overflow-y-auto p-4 lg:p-6">
              <div className="mx-auto max-w-3xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold uppercase text-[#111111]">
                    Live Orders (SSE Stream)
                  </h2>
                  <button
                    type="button"
                    onClick={() => setProfileOpen(true)}
                    className="nb-btn bg-[#5CE1FF] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#111111]"
                  >
                    MCP Config &amp; Token
                  </button>
                </div>
                {orders.length === 0 ? (
                  <div className="nb-card bg-white p-10 text-center font-mono text-xs font-bold uppercase text-neutral-600">
                    No orders yet. Ask Genie to build your first meal!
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
        <div className="hidden lg:block w-[340px] shrink-0">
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
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55 lg:hidden">
          <div className="relative h-full w-full max-w-sm bg-[#FFF8EB]">
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              className="nb-btn absolute right-3 top-3 z-10 bg-white p-1.5 text-[#111111]"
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
          className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 border-2 border-[#111111] px-4 py-2.5 font-mono text-xs font-bold uppercase shadow-[4px_4px_0_#111111] ${
            toast.tone === 'err' ? 'bg-[#FF3B5C] text-white' : 'bg-[#B8F255] text-[#111111]'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
export default App;
