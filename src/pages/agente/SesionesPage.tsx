import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MessageSquare, Search,
  Users, Activity, PauseCircle,
} from "lucide-react";
import StatCard from "../../components/StatCard";
import { api, type BotSessionListItem, type BotMetrics } from "../../services/api";
import { PHASE_LABELS, PHASE_COLORS, detectBotName, previewLastMessage } from "../../utils/botSession";
import SessionAvatar from "../../components/agente/SessionAvatar";

function relativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return "Ahora";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7)  return `${days}d`;
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  if (date.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
  return date.toLocaleDateString("es-CO", opts);
}


export default function SesionesPage() {
  const navigate = useNavigate();
  const [sessions, setSessions]   = useState<BotSessionListItem[]>([]);
  const [metrics, setMetrics]     = useState<BotMetrics | null>(null);
  const [total, setTotal]         = useState(0);
  const [page, setPage]           = useState(1);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState("");
  const [phaseFilter, setPhase]   = useState("");
  const [botFilter, setBotFilter] = useState<"all" | "active" | "paused">("all");
  const [activeFilter, setActive] = useState<"all" | "active" | "closed">("all");

  const PAGE_SIZE = 25;

  const load = async () => {
    setLoading(true);
    try {
      const params: Parameters<typeof api.bot.sessions>[0] = { page, page_size: PAGE_SIZE };
      if (phaseFilter)            params.phase      = phaseFilter;
      if (botFilter === "active") params.bot_active = true;
      if (botFilter === "paused") params.bot_active = false;
      if (activeFilter === "active") params.is_active = true;
      if (activeFilter === "closed") params.is_active = false;

      const res = await api.bot.sessions(params);
      setSessions(res.data);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [page, phaseFilter, botFilter, activeFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.bot.metrics().then(setMetrics).catch(() => null);
  }, []);

  const filtered = search
    ? sessions.filter(s =>
        s.phone_number?.includes(search) ||
        s.client_name?.toLowerCase().includes(search.toLowerCase()) ||
        s.client_company?.toLowerCase().includes(search.toLowerCase()) ||
        s.session_id.includes(search)
      )
    : sessions;

  const pages = Math.ceil(total / PAGE_SIZE) || 1;

  return (
    <div className="space-y-5">

      {/* Header */}
      <div>
        <h1 className="text-fg font-bold text-xl">Conversaciones del bot</h1>
        <p className="text-fg-5 text-sm mt-0.5">Sesiones de WhatsApp con Ivonne y Coni</p>
      </div>

      {/* Stats */}
      {metrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Total sesiones"   value={String(metrics.total_sessions)}      icon={Users}         delay={0}   />
          <StatCard label="Activas"          value={String(metrics.active_sessions)}     icon={Activity}      accent delay={50}  />
          <StatCard label="Bot pausado"      value={String(metrics.bot_paused_sessions)} icon={PauseCircle}   delay={100} />
          <StatCard label="Leads capturados" value={String(metrics.total_leads)}         icon={MessageSquare} delay={150} />
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-6 pointer-events-none" />
          <input
            className="w-full bg-surface-2 border border-border text-fg pl-9 pr-4 py-2.5 text-sm placeholder:text-fg-6 outline-none focus:border-accent"
            placeholder="Buscar por teléfono, nombre o empresa..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          className="bg-surface-2 border border-border text-fg-3 text-sm px-3 py-2.5 outline-none focus:border-accent"
          value={phaseFilter}
          onChange={e => { setPhase(e.target.value); setPage(1); }}
        >
          <option value="">Todas las fases</option>
          {Object.entries(PHASE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select
          className="bg-surface-2 border border-border text-fg-3 text-sm px-3 py-2.5 outline-none focus:border-accent"
          value={botFilter}
          onChange={e => { setBotFilter(e.target.value as typeof botFilter); setPage(1); }}
        >
          <option value="all">Bot: todos</option>
          <option value="active">Bot activo</option>
          <option value="paused">Bot pausado</option>
        </select>
        <select
          className="bg-surface-2 border border-border text-fg-3 text-sm px-3 py-2.5 outline-none focus:border-accent"
          value={activeFilter}
          onChange={e => { setActive(e.target.value as typeof activeFilter); setPage(1); }}
        >
          <option value="all">Estado: todos</option>
          <option value="active">Activas</option>
          <option value="closed">Cerradas</option>
        </select>
      </div>

      {/* Conversation list — estilo lista de chats, sin caja de tabla */}
      <div>
        {loading && (
          <div className="flex items-center justify-center py-12 text-fg-5 text-sm">
            Cargando...
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="flex items-center justify-center py-12 text-fg-5 text-sm">
            Sin sesiones
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <div className="divide-y divide-border/40">
            {filtered.map(s => {
              // Solo el color de texto — en la lista la fase va como texto
              // plano (sin fondo ni borde), el estilo de pill completo
              // (PHASE_COLORS) se usa en otros lados (badges, filtros).
              const phaseColor = (PHASE_COLORS[s.phase] ?? "").match(/text-\S+/)?.[0] ?? "text-fg-6";
              const preview = s.last_message
                ? previewLastMessage(s.last_message, s.last_message_role)
                : [s.phone_number, s.client_company].filter(Boolean).join(" · ") || "Sin mensajes";
              return (
                <div
                  key={s.id}
                  onClick={() => navigate(`/agente/sesiones/${s.session_id}`)}
                  className="flex items-center gap-3.5 px-3 py-3.5 cursor-pointer hover:bg-surface-2 transition-colors rounded-lg"
                >
                  <SessionAvatar sessionId={s.session_id} name={s.client_name ?? s.phone_number} size={52} />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-fg font-semibold text-[15px] truncate">
                          {s.client_name ?? s.phone_number ?? s.session_id}
                        </p>
                        <span className="text-[10px] text-fg-6 bg-surface-3 rounded-full px-1.5 py-px flex-shrink-0">
                          {detectBotName(s.phase)}
                        </span>
                      </div>
                      <span className="text-fg-6 text-xs flex-shrink-0">
                        {relativeTime(s.updated_at)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 mt-1">
                      <p className="text-fg-5 text-[13px] truncate min-w-0 leading-snug">
                        <span className={`font-medium ${phaseColor}`}>{PHASE_LABELS[s.phase] ?? s.phase}</span>
                        <span className="text-fg-6"> · </span>
                        {preview}
                      </p>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span
                          className={`w-2 h-2 rounded-full flex-shrink-0 ${
                            s.bot_active ? "bg-emerald-400" : "bg-amber-400"
                          }`}
                          title={s.bot_active ? "Bot activo" : "Bot pausado"}
                        />
                        {s.products_count > 0 && (
                          <span className="bg-accent text-black text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0">
                            {s.products_count}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-fg-5">
          <span>{total} sesiones en total</span>
          <div className="flex gap-2">
            <button
              disabled={page === 1}
              onClick={() => setPage(p => p - 1)}
              className="px-3 py-1.5 border border-border hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Anterior
            </button>
            <span className="px-3 py-1.5 bg-surface-3 border border-border text-fg">{page} / {pages}</span>
            <button
              disabled={page === pages}
              onClick={() => setPage(p => p + 1)}
              className="px-3 py-1.5 border border-border hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
