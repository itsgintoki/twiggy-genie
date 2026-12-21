import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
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
  // Public shareable group order route check (/group/:code)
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
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-sm text-stone-500">
        Loading Twiggy Genie...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthed={handleAuthed} />;
  }

  const activeOrder = orders.find(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'
  );

  const quickPrompts = [
    ...(prefs?.usual_prompt ? [prefs.usual_prompt] : []),
    ...(prefs?.time_of_day.suggestionPrompts || []),
    'Order something spicy under ₹300 arriving in 30 minutes',
    'Bhai kuch teekha veg mangwa do 300 ke andar',
  ].slice(0, 4);

  return (
    <div className="flex h-screen flex-col bg-[#FAF8F5] overflow-hidden">
      {/* Top Navbar */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-200/90 bg-white px-4 py-3 lg:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-600 text-white shadow-sm">
            <UtensilsCrossed className="h-4.5 w-4.5" />
          </div>
          <div className="hidden sm:block">
            <div className="font-display text-sm font-extrabold text-stone-900 leading-tight">
              Twiggy Genie
            </div>
            <div className="text-[11px] text-stone-500 leading-tight">
              {agentMode
                ? `MCP Agent · ${agentMode.provider === 'deterministic' ? 'Local Planner' : agentMode.model}`
                : 'MCP Streamable HTTP'}
            </div>
          </div>

          <nav className="ml-2 flex items-center rounded-xl bg-stone-100 p-1">
            {(
              [
                { id: 'chat', label: 'Genie', icon: Bot },
                { id: 'explore', label: 'Menu', icon: Compass },
                { id: 'orders', label: `Orders${orders.length ? ` (${orders.length})` : ''}`, icon: Package },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    tab === item.id
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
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
            className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-orange-300 transition-colors"
            title="Edit profile & copy MCP Bearer token"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span className="capitalize font-semibold">{user.diet}</span>
            <span className="text-stone-400">·</span>
            <span>{user.city}</span>
            {user.allergens.length > 0 && (
              <>
                <span className="text-stone-400">·</span>
                <span className="text-red-600 font-medium">
                  No {user.allergens.join(', ')}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="rounded-lg border border-stone-200 p-2 text-stone-600 hover:bg-stone-50"
            title="Profile & MCP Key"
          >
            <Settings2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="relative lg:hidden rounded-lg border border-stone-200 p-2 text-stone-700 hover:bg-stone-50"
            aria-label="Open cart"
          >
            <ShoppingBag className="h-4 w-4" />
            {cart && cart.item_count > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-orange-600 text-[10px] font-bold text-white">
                {cart.item_count}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-stone-200 p-2 text-stone-500 hover:bg-red-50 hover:text-red-600"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Split Content */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Main Area */}
        <main className="flex flex-1 flex-col min-w-0 overflow-hidden">
          {tab === 'chat' && (
            <>
              {/* Live order banner pushed directly into chat via SSE (G3) */}
              {activeOrder && (
                <div className="shrink-0 border-b border-orange-100 bg-orange-50/40 px-4 py-2.5 lg:px-6">
                  <OrderTracker order={activeOrder} onCancel={handleCancelOrder} compact />
                </div>
              )}

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto px-4 py-5 lg:px-8">
                <div className="mx-auto max-w-3xl space-y-5">
                  {messages.length === 0 && (
                    <div className="pt-4 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-200">
                        <Sparkles className="h-6 w-6" />
                      </div>
                      <h1 className="font-display text-2xl font-extrabold text-stone-900">
                        {prefs?.time_of_day.greeting || 'Hi'} {user.name.split(' ')[0]}, what are you craving?
                      </h1>
                      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-stone-500">
                        {prefs?.time_of_day.slot} in <strong>{user.city}</strong> · Enforcing{' '}
                        <strong className="capitalize">{user.diet}</strong> diet
                        {user.allergens.length > 0 ? ` & no ${user.allergens.join(', ')}` : ''} via real MCP tools. Speak English or Hinglish.
                      </p>

                      <div className="mt-6 grid gap-2 sm:grid-cols-2 text-left">
                        {quickPrompts.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => sendMessage(p)}
                            className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs font-medium text-stone-700 shadow-xs hover:border-orange-300 hover:bg-orange-50/40 transition-all"
                          >
                            &ldquo;{p}&rdquo;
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
                        className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                          msg.role === 'user'
                            ? 'bg-[#1C1917] text-white text-sm'
                            : 'border border-stone-200/80 bg-white text-stone-800 shadow-xs'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <p className="leading-relaxed">{msg.content}</p>
                        ) : msg.content ? (
                          <MarkdownLite content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-stone-400">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-orange-500" />
                            Calling Twiggy MCP tools...
                          </div>
                        )}

                        {msg.role === 'assistant' && msg.meta?.latency_ms !== undefined && (
                          <div className="mt-2 flex items-center gap-2 border-t border-stone-100 pt-1.5 text-[10px] text-stone-400">
                            <span>{msg.meta.latency_ms}ms</span>
                            {msg.meta.provider && <span>· {msg.meta.provider}</span>}
                            {msg.meta.cost_usd ? (
                              <span>· \${msg.meta.cost_usd.toFixed(5)}</span>
                            ) : null}
                          </div>
                        )}
                      </div>

                      {msg.role === 'assistant' && msg.tool_calls.length > 0 && (
                        <div className="w-full max-w-[90%] sm:max-w-[82%]">
                          <ToolTrace calls={msg.tool_calls} />
                        </div>
                      )}
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
              </div>

              {/* Composer */}
              <div className="shrink-0 border-t border-stone-200/80 bg-white px-4 py-3 lg:px-8">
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
                      className={`shrink-0 rounded-xl border p-2.5 transition-colors ${
                        listening
                          ? 'border-red-400 bg-red-50 text-red-600 animate-pulse'
                          : 'border-stone-200 bg-[#FAF8F5] text-stone-600 hover:border-orange-300'
                      }`}
                      title="Voice ordering (Speech-to-Text)"
                    >
                      {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    </button>

                    <input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder='Try "spicy veg under ₹300 in 30 min", "make it two", or "haan confirm"...'
                      className="flex-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-sm outline-none focus:border-orange-500 focus:bg-white transition-colors"
                    />

                    <button
                      type="button"
                      onClick={() => setSpeakReplies((v) => !v)}
                      className={`hidden sm:inline-flex shrink-0 rounded-xl border p-2.5 transition-colors ${
                        speakReplies
                          ? 'border-orange-300 bg-orange-50 text-orange-700'
                          : 'border-stone-200 bg-[#FAF8F5] text-stone-500'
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
                        className="hidden sm:inline-flex shrink-0 rounded-xl border border-stone-200 bg-[#FAF8F5] p-2.5 text-stone-500 hover:text-stone-900"
                        title="New conversation"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={sending || !input.trim()}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-40 transition-colors"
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
            <div className="flex-1 overflow-y-auto p-5 lg:p-6">
              <div className="mx-auto max-w-3xl space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-stone-900">
                    Your Orders (Live SSE Updates)
                  </h2>
                  <button
                    type="button"
                    onClick={() => setProfileOpen(true)}
                    className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-orange-300"
                  >
                    MCP Config &amp; Token
                  </button>
                </div>
                {orders.length === 0 ? (
                  <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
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
        <div className="hidden lg:block w-[330px] shrink-0">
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
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 lg:hidden">
          <div className="relative h-full w-full max-w-sm bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-lg bg-stone-100 p-1.5 text-stone-600"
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
          className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg ${
            toast.tone === 'err' ? 'bg-red-700 text-white' : 'bg-[#1C1917] text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
export default App;
