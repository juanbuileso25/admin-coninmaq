import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Bot, BotOff, Send, RefreshCw, Info, X,
  Mail, MapPin, Briefcase, Megaphone, Tag, Wallet, FileText, ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { api, type BotSessionDetail, type BotMessageResponse } from "../../services/api";
import { useAbility } from "../../context/AbilityContext";
import { ChatMessageGroup, detectBotName } from "../../components/agente/ChatViewer";
import SessionAvatar from "../../components/agente/SessionAvatar";
import { CHAT_COLORS as C } from "../../utils/chatTheme";
import {
  PHASE_LABELS, VERTICAL_LABELS, ACTIVITY_LABELS, CHANNEL_LABELS,
} from "../../utils/botSession";

function formatDateLabel(d: string) {
  const date  = new Date(d);
  const today = new Date();
  const yest  = new Date(today);
  yest.setDate(yest.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Hoy";
  if (date.toDateString() === yest.toDateString())  return "Ayer";
  const thisYear = today.getFullYear();
  const opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
  if (date.getFullYear() !== thisYear) opts.year = "numeric";
  return date.toLocaleDateString("es-CO", opts);
}
function getDateKey(d: string) { return new Date(d).toLocaleDateString("es-CO"); }

function fmtCOP(n: number) {
  return `$${n.toLocaleString("es-CO")}`;
}

type InfoRow = { icon: typeof MapPin; label: string; value: string };

type ClientInfo = {
  displayName: string | null;
  rows: InfoRow[];
  lastQuotation: { number?: string; url?: string } | null;
};

// Ivonne y Coni guardan el client_data_cache con esquemas completamente
// distintos (nombres de campo en inglés vs español, estructura plana vs
// anidada) — esta función es la única que necesita saber la diferencia;
// el resto de la página solo consume ClientInfo ya resuelto.
function resolveClientInfo(
  dc: Record<string, unknown>,
  session: BotSessionDetail,
  botName: string,
): ClientInfo {
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

  if (botName === "Ivonne") {
    const fullName = [dc.first_name, dc.middle_name, dc.last_name]
      .filter((p): p is string => typeof p === "string" && p.trim() !== "")
      .join(" ") || null;

    const rows: InfoRow[] = [];
    const city = str(dc.city);
    if (city) rows.push({ icon: MapPin, label: "Ciudad", value: city });
    const activity = str(dc.economic_activity);
    if (activity) rows.push({ icon: Briefcase, label: "Actividad económica", value: ACTIVITY_LABELS[activity] ?? activity });
    const channel = str(dc.channel_code);
    if (channel) rows.push({ icon: Megaphone, label: "Canal de origen", value: CHANNEL_LABELS[channel] ?? channel });
    const vertical = str(dc.vertical);
    if (vertical) rows.push({ icon: Tag, label: "Interés", value: VERTICAL_LABELS[vertical] ?? vertical });
    const budget = dc.budget_cop;
    if (typeof budget === "number" && budget > 0) rows.push({ icon: Wallet, label: "Presupuesto", value: fmtCOP(budget) });

    return {
      displayName: fullName ?? session.lead_name ?? session.phone_number,
      rows,
      lastQuotation: dc.last_quotation_number || dc.last_page_url
        ? { number: str(dc.last_quotation_number) ?? undefined, url: str(dc.last_page_url) ?? undefined }
        : null,
    };
  }

  // Coni (legacy)
  const rows: InfoRow[] = [];
  const company = str(dc.cliente_empresa);
  if (company) rows.push({ icon: Briefcase, label: "Empresa", value: company });
  const email = str(dc.cliente_email);
  if (email) rows.push({ icon: Mail, label: "Correo", value: email });
  const tipo = str(dc.tipo_cliente);
  if (tipo) rows.push({ icon: Tag, label: "Tipo", value: tipo });

  return {
    displayName: str(dc.cliente_nombre) ?? session.lead_name ?? session.phone_number,
    rows,
    lastQuotation: null,
  };
}

// ── Página principal ──────────────────────────────────────────────────────────

export default function SesionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate      = useNavigate();
  const ability       = useAbility();
  const canUpdate     = ability.can("update", "BotSession");

  const [session, setSession]   = useState<BotSessionDetail | null>(null);
  const [loading, setLoading]   = useState(true);
  const [message, setMessage]   = useState("");
  const [sending, setSending]   = useState(false);
  const [toggling, setToggling] = useState(false);
  const [showInfo, setShowInfo] = useState(true);

  const bottomRef  = useRef<HTMLDivElement>(null);
  const abortRef   = useRef<AbortController | null>(null);
  const lastMsgId  = useRef<number>(0);

  // Carga inicial
  const load = async (silent = false) => {
    if (!sessionId) return;
    if (!silent) setLoading(true);
    try {
      const s = await api.bot.session(sessionId);
      setSession(s);
      const last = s.messages.at(-1);
      if (last) lastMsgId.current = last.id;
    } catch {
      if (!silent) {
        toast.error("No se encontró la sesión");
        navigate("/agente/sesiones");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // SSE via fetch — soporta Authorization header, sin token en URL
  useEffect(() => {
    if (!sessionId) return;

    let cancelled = false;
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const connect = async () => {
      const token = localStorage.getItem("coninmaq_token") ?? sessionStorage.getItem("coninmaq_token") ?? "";

      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/bot/sessions/${sessionId}/events?after_id=${lastMsgId.current}`,
          { headers: { Authorization: `Bearer ${token}` }, signal: ctrl.signal }
        );
        if (!res.ok || !res.body) return;

        const reader  = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            try {
              const msg: BotMessageResponse = JSON.parse(line.slice(5).trim());
              lastMsgId.current = Math.max(lastMsgId.current, msg.id);
              setSession(prev => {
                if (!prev) return prev;
                if (prev.messages.some(m => m.id === msg.id)) return prev;
                // Si hay un mensaje optimista (id < 0) con el mismo contenido, reemplazarlo
                const tempIdx = prev.messages.findIndex(
                  m => m.id < 0 && m.role === msg.role && m.content === msg.content
                );
                if (tempIdx !== -1) {
                  const msgs = [...prev.messages];
                  msgs[tempIdx] = msg;
                  return { ...prev, messages: msgs };
                }
                return { ...prev, messages: [...prev.messages, msg] };
              });
            } catch { /* línea no parseable, ignorar */ }
          }
        }
      } catch (e: unknown) {
        if ((e as { name?: string }).name === "AbortError") return;
        if (!cancelled) setTimeout(connect, 3000);
      }
    };

    // Esperar que load() termine y lastMsgId.current esté inicializado
    const t = setTimeout(connect, 800);
    return () => {
      cancelled = true;
      clearTimeout(t);
      ctrl.abort();
    };
  }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages.length]);

  const toggleBot = async () => {
    if (!session) return;
    setToggling(true);
    // Actualización optimista del estado del bot
    const nextActive = !session.bot_active;
    setSession(prev => prev ? { ...prev, bot_active: nextActive } : prev);
    try {
      const updated = await api.bot.patchSession(session.session_id, { bot_active: nextActive });
      setSession(updated);
      toast.success(updated.bot_active ? "Bot reactivado" : "Bot pausado — ahora puede atender usted");
    } catch {
      // Revertir si falló
      setSession(prev => prev ? { ...prev, bot_active: !nextActive } : prev);
      toast.error("Error al cambiar estado del bot");
    } finally {
      setToggling(false);
    }
  };

  const sendMessage = async () => {
    if (!session || !message.trim() || session.bot_active) return;
    const text = message.trim();
    setMessage("");

    // Actualización optimista — el mensaje aparece al instante
    const tempId = -Date.now();
    const tempMsg: BotMessageResponse = {
      id: tempId,
      role: "advisor",
      content: text,
      created_at: new Date().toISOString(),
    };
    setSession(prev => prev ? { ...prev, messages: [...prev.messages, tempMsg] } : prev);

    setSending(true);
    try {
      await api.bot.sendMessage(session.session_id, text);
      // El SSE se encarga de reemplazar el mensaje optimista con el real
    } catch {
      toast.error("No se pudo enviar el mensaje");
      setSession(prev => prev
        ? { ...prev, messages: prev.messages.filter(m => m.id !== tempId) }
        : prev
      );
    } finally {
      setSending(false);
    }
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (loading) {
    return (
      <div
        className="flex items-center justify-center h-full rounded-xl text-sm"
        style={{ backgroundColor: C.bg, color: C.textSecondary, border: "1px solid rgba(127,127,127,0.25)" }}
      >
        Cargando conversación...
      </div>
    );
  }

  if (!session) return null;

  const dc = session.client_data_cache ?? {};
  const botName = detectBotName(session.phase);
  const clientInfo = resolveClientInfo(dc, session, botName);

  // Agrupar mensajes consecutivos del mismo rol + separadores de fecha
  const groups: BotMessageResponse[][] = [];
  for (const msg of session.messages) {
    const last = groups[groups.length - 1];
    if (last && last[0].role === msg.role) last.push(msg);
    else groups.push([msg]);
  }

  type ChatItem =
    | { kind: "date"; label: string }
    | { kind: "group"; messages: BotMessageResponse[] };

  const chatItems: ChatItem[] = [];
  let lastDateKey = "";
  for (const group of groups) {
    const key = getDateKey(group[0].created_at);
    if (key !== lastDateKey) {
      chatItems.push({ kind: "date", label: formatDateLabel(group[0].created_at) });
      lastDateKey = key;
    }
    chatItems.push({ kind: "group", messages: group });
  }

  return (
    <div
      className="flex flex-col h-full rounded-xl overflow-hidden"
      style={{ border: "1px solid rgba(127,127,127,0.25)" }}
    >

      {/* Header — una sola barra oscura, como la cabecera de un chat de WhatsApp */}
      <div
        className="flex items-center justify-between gap-2 px-2 py-2 flex-shrink-0"
        style={{ backgroundColor: C.panel, borderBottom: `1px solid ${C.divider}` }}
      >
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <button
            onClick={() => navigate("/agente/sesiones")}
            title="Volver"
            className="flex items-center justify-center w-9 h-9 rounded-full flex-shrink-0 hover:bg-[#182229] transition-colors"
            style={{ color: C.textSecondary }}
          >
            <ArrowLeft size={18} />
          </button>

          <button
            onClick={() => setShowInfo(v => !v)}
            title="Ver datos del contacto"
            className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-lg px-2 py-1 hover:bg-[#182229] transition-colors"
          >
            <SessionAvatar sessionId={session.session_id} name={clientInfo.displayName} size={40} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-[15px] truncate" style={{ color: C.textPrimary }}>
                  {clientInfo.displayName ?? session.session_id}
                </span>
                <span
                  className="text-[9px] font-bold px-1.5 py-0.5 rounded flex-shrink-0"
                  style={{ backgroundColor: "#0b2b24", color: C.accent }}
                >
                  {botName}
                </span>
              </div>
              <p className="text-xs truncate" style={{ color: C.textSecondary }}>
                {PHASE_LABELS[session.phase] ?? session.phase}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => load()}
            title="Actualizar"
            className="flex items-center justify-center w-9 h-9 rounded-full hover:bg-[#182229] transition-colors"
            style={{ color: C.textSecondary }}
          >
            <RefreshCw size={16} />
          </button>
          {canUpdate && (
            <button
              onClick={toggleBot}
              disabled={toggling}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                session.bot_active
                  ? "bg-amber-500/15 border border-amber-500/40 text-amber-400 hover:bg-amber-500/25"
                  : "bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25"
              }`}
            >
              {session.bot_active
                ? <><BotOff size={13} /> <span className="hidden sm:inline">Pausar</span></>
                : <><Bot    size={13} /> <span className="hidden sm:inline">Reactivar</span></>
              }
            </button>
          )}
          <button
            onClick={() => setShowInfo(v => !v)}
            title="Datos del contacto"
            className="hidden lg:flex items-center justify-center w-9 h-9 rounded-full hover:bg-[#182229] transition-colors flex-shrink-0"
            style={{ color: showInfo ? C.accent : C.textSecondary }}
          >
            <Info size={17} />
          </button>
        </div>
      </div>

      {/* Cuerpo — chat + panel de info, misma superficie oscura de principio a fin */}
      <div className="flex flex-col lg:flex-row flex-1 min-h-0 overflow-hidden">

        {/* Chat */}
        <div className="flex-1 flex flex-col min-h-0 lg:min-h-[400px]" style={{ backgroundColor: C.bg }}>
          {/* Banner bot pausado */}
          {!session.bot_active && (
            <div className="flex items-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-amber-400 text-xs font-medium flex-shrink-0">
              <BotOff size={12} />
              Bot pausado — los mensajes que escribas se envían directamente al cliente por WhatsApp
            </div>
          )}

          {/* Mensajes */}
          <div className="flex-1 overflow-y-auto p-4">
            <div className="flex flex-col gap-3">
              {chatItems.map((item, i) =>
                item.kind === "date" ? (
                  <div key={`d${i}`} className="flex justify-center my-1">
                    <span
                      className="text-[11px] px-3 py-1 rounded-full"
                      style={{ backgroundColor: C.datePill, color: C.dateTxt }}
                    >
                      {item.label}
                    </span>
                  </div>
                ) : (
                  <ChatMessageGroup key={`g${i}`} messages={item.messages} botName={botName} />
                )
              )}
              <div ref={bottomRef} />
            </div>
          </div>

          {/* Input */}
          {canUpdate && (
            <div
              className="p-3 flex gap-2 flex-shrink-0"
              style={{ backgroundColor: C.panel, borderTop: `1px solid ${C.divider}` }}
            >
              <textarea
                rows={2}
                className="flex-1 text-sm px-3 py-2 resize-none outline-none rounded-lg"
                style={{ backgroundColor: C.composerInput, border: "none", color: C.textPrimary }}
                placeholder={
                  session.bot_active
                    ? "El bot está activo — pausa el bot para escribir al cliente."
                    : "Escribir mensaje como asesor (Enter para enviar)..."
                }
                value={message}
                onChange={e => setMessage(e.target.value)}
                onKeyDown={handleKey}
                disabled={sending || session.bot_active}
              />
              <button
                onClick={sendMessage}
                disabled={sending || !message.trim() || session.bot_active}
                className="w-11 flex-shrink-0 flex items-center justify-center font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors rounded-full"
                style={{ backgroundColor: C.accent, color: "#0b1014" }}
              >
                <Send size={15} />
              </button>
            </div>
          )}
        </div>

        {/* Panel de datos del contacto — colapsable, misma superficie oscura del header */}
        {showInfo && (
          <div
            className="w-full lg:w-80 xl:w-96 lg:flex-shrink-0 flex flex-col overflow-y-auto"
            style={{ backgroundColor: C.panel, borderLeft: `1px solid ${C.divider}`, borderTop: `1px solid ${C.divider}` }}
          >
            <div
              className="flex items-center justify-between px-4 py-3 flex-shrink-0 lg:hidden"
              style={{ borderBottom: `1px solid ${C.divider}` }}
            >
              <span className="text-sm font-semibold" style={{ color: C.textPrimary }}>Datos del contacto</span>
              <button
                onClick={() => setShowInfo(false)}
                className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-[#1f2c34] transition-colors"
                style={{ color: C.textSecondary }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Avatar grande + nombre + teléfono + estado — como el panel de info de un contacto */}
            <div
              className="flex flex-col items-center gap-2 px-4 py-6 flex-shrink-0"
              style={{ borderBottom: `1px solid ${C.divider}` }}
            >
              <SessionAvatar sessionId={session.session_id} name={clientInfo.displayName} size={88} />
              <div className="text-center mt-1">
                <p className="font-semibold text-base" style={{ color: C.textPrimary }}>
                  {clientInfo.displayName ?? session.session_id}
                </p>
                {session.phone_number && (
                  <p className="font-mono text-xs mt-0.5" style={{ color: C.textSecondary }}>
                    {session.phone_number}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3 mt-1.5 text-xs">
                <span className="flex items-center gap-1.5" style={{ color: C.textSecondary }}>
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: session.bot_active ? C.accent : "#f0b429" }}
                  />
                  {session.bot_active ? "Bot activo" : "Bot pausado"}
                </span>
                <span className="flex items-center gap-1.5" style={{ color: C.textSecondary }}>
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: session.is_active ? C.accent : "#6b7280" }}
                  />
                  {session.is_active ? "Sesión abierta" : "Cerrada"}
                </span>
              </div>
            </div>

            {/* Cliente — campos resueltos según el bot que llevó la conversación */}
            {clientInfo.rows.length > 0 && (
              <InfoSection title="Información del cliente">
                {clientInfo.rows.map(({ icon: Icon, label, value }) => (
                  <FieldRow key={label} icon={Icon} label={label} value={value} />
                ))}
              </InfoSection>
            )}

            {/* Última cotización (Ivonne) */}
            {clientInfo.lastQuotation && (
              <InfoSection title="Última cotización">
                <div className="flex items-start gap-3">
                  <FileText size={15} className="mt-0.5 flex-shrink-0" style={{ color: C.textSecondary }} />
                  <div className="flex flex-col gap-1 min-w-0">
                    {clientInfo.lastQuotation.number && (
                      <span className="font-mono text-xs" style={{ color: C.textPrimary }}>
                        {clientInfo.lastQuotation.number}
                      </span>
                    )}
                    {clientInfo.lastQuotation.url && (
                      <a
                        href={clientInfo.lastQuotation.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-xs hover:underline"
                        style={{ color: C.accent }}
                      >
                        Ver cotización <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                </div>
              </InfoSection>
            )}

            {/* Equipos (Coni) */}
            {session.accumulated_products.length > 0 && (
              <InfoSection title="Equipos">
                <div className="flex flex-col gap-3">
                  {(session.accumulated_products as Record<string, unknown>[]).map((p, i) => (
                    <div key={i}>
                      <p className="text-sm font-medium leading-snug" style={{ color: C.textPrimary }}>
                        {String(p.nombre_oficial ?? p.nombre ?? "—")}
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: C.textSecondary }}>
                        x{String(p.cantidad ?? 1)}
                        {p.precio_base
                          ? ` · $${Number(p.precio_base).toLocaleString("es-CO")}`
                          : " · Consultar precio"
                        }
                      </p>
                    </div>
                  ))}
                </div>
              </InfoSection>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-4 flex flex-col gap-3 flex-shrink-0" style={{ borderBottom: `1px solid ${C.divider}` }}>
      <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: C.textSecondary }}>
        {title}
      </p>
      {children}
    </div>
  );
}

function FieldRow({ icon: Icon, label, value }: { icon: typeof MapPin; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <Icon size={15} className="mt-0.5 flex-shrink-0" style={{ color: C.textSecondary }} />
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-[10px] uppercase tracking-wide" style={{ color: C.textSecondary }}>{label}</span>
        <span className="text-sm break-words leading-snug" style={{ color: C.textPrimary }}>{value}</span>
      </div>
    </div>
  );
}
