import { useEffect, useState, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, UserCheck, TrendingUp, Hammer, DollarSign, LayoutList, Kanban, Star, CheckCircle2, Percent, UserPlus } from "lucide-react";
import StatCard from "../../components/StatCard";
import KanbanBoard from "../../components/agente/KanbanBoard";
import LeadDetailDrawer from "../../components/agente/LeadDetailDrawer";
import MyNextActionsPanel from "../../components/agente/MyNextActionsPanel";
import NuevoLeadModal from "../../components/comercial/NuevoLeadModal";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import { api, type BotLeadResponse, type BotMetrics, type PipelineColumnResponse } from "../../services/api";

function TierBreakdownCard({
  counts, delay = 0,
}: {
  counts: { A: number; B: number; no_fit: number };
  delay?: number;
}) {
  const tiers = [
    { key: "A" as const,      label: "Tier A", color: "text-green-400",  bg: "bg-green-500/15",  border: "border-green-500/30"  },
    { key: "B" as const,      label: "Tier B", color: "text-yellow-400", bg: "bg-yellow-500/15", border: "border-yellow-500/30" },
    { key: "no_fit" as const, label: "No Fit", color: "text-red-400",    bg: "bg-red-500/15",    border: "border-red-500/30"    },
  ];
  return (
    <div
      className="animate-fade-up relative bg-surface-2 border border-border p-5 flex flex-col gap-4
                 hover:border-border-light transition-all duration-200 group"
      style={{ animationDelay: `${delay}ms`, animationFillMode: "both" }}
    >
      <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-accent/0 to-transparent
                      group-hover:via-accent/50 transition-all duration-300" />

      <div className="flex items-start justify-between">
        <p className="text-fg-5 text-xs font-medium uppercase tracking-wider">Leads por tier</p>
        <div className="w-9 h-9 flex items-center justify-center rounded-sm flex-shrink-0 bg-surface-4 border border-border-light">
          <Star size={16} className="text-fg-4" />
        </div>
      </div>

      <div className="flex items-end justify-between gap-2">
        {tiers.map(t => (
          <div key={t.key} className="flex-1 flex flex-col items-center gap-1">
            <span className={`text-2xl font-bold tracking-tight ${t.color}`}>{counts[t.key]}</span>
            <span className={`px-2 py-0.5 text-[10px] font-semibold border rounded-sm ${t.bg} ${t.color} ${t.border}`}>
              {t.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TierBadge({ tier }: { tier?: string | null }) {
  if (!tier) {
    return (
      <span
        title="Lead sin calificar"
        className="px-2 py-0.5 text-[11px] font-semibold border rounded-sm bg-surface-4 text-fg-5 border-border"
      >
        Sin calificar
      </span>
    );
  }
  const styles = ({
    A:      "bg-green-500/15 text-green-400 border-green-500/30",
    B:      "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
    no_fit: "bg-red-500/15 text-red-400 border-red-500/30",
  } as Record<string, string>)[tier] ?? "bg-surface-3 text-fg-5 border-border";
  const label = tier === "no_fit" ? "No Fit" : `Tier ${tier}`;
  return (
    <span className={`px-2 py-0.5 text-[11px] font-bold border rounded-sm ${styles}`}>
      {label}
    </span>
  );
}

const COP = (n: number) => n ? `$${n.toLocaleString("es-CO")}` : "—";

type ViewMode = "lista" | "kanban";

function buildMonthOptions() {
  const options: { label: string; value: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleString("es-CO", { month: "long", year: "numeric" });
    options.push({ label: label.charAt(0).toUpperCase() + label.slice(1), value });
  }
  return options;
}
const MONTH_OPTIONS = buildMonthOptions();

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function monthStart(month: string) {
  return `${month}-01`;
}
function monthEnd(month: string) {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
}

export default function LeadsPage() {
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<ViewMode>("lista");
  const [showNewLead, setShowNewLead] = useState(false);

  // ── Rango de fechas — fuente de verdad única ───────────────────────────────
  const [dateFrom, setDateFrom] = useState(() => monthStart(MONTH_OPTIONS[0].value));
  const [dateTo,   setDateTo]   = useState(() => todayStr());

  // Preset de mes: coincide cuando dateFrom es el 1° de un mes conocido
  const monthPreset = (() => {
    if (!dateFrom) return "";
    const parts = dateFrom.split("-");
    if (parts[2] !== "01") return "";
    const val = `${parts[0]}-${parts[1]}`;
    return MONTH_OPTIONS.find(o => o.value === val)?.value ?? "";
  })();

  const applyMonthPreset = (month: string) => {
    setDateFrom(monthStart(month));
    setDateTo(monthEnd(month));
  };

  // ── Lista state ────────────────────────────────────────────────────────────
  const [leads, setLeads]             = useState<BotLeadResponse[]>([]);
  const [metrics, setMetrics]         = useState<BotMetrics | null>(null);
  const [total, setTotal]             = useState(0);
  const [page, setPage]               = useState(1);
  const [loading, setLoading]         = useState(true);
  const [search, setSearch]           = useState("");
  const [industryFilter, setIndustry] = useState("");
  const [cityFilter, setCityFilter]   = useState("");
  const [typeFilter, setType]         = useState("");
  const [tierFilter, setTier]         = useState("");
  const [vertical, setVertical]       = useState<"maquinaria" | "maquinaria_usada">("maquinaria");

  // ── Kanban state ───────────────────────────────────────────────────────────
  const [pipeline, setPipeline]               = useState<PipelineColumnResponse[]>([]);
  const [pipelineLoading, setPipelineLoading] = useState(false);
  const [kanbanSearch, setKanbanSearch]       = useState("");
  const [selectedLead, setSelectedLead]       = useState<BotLeadResponse | null>(null);
  const [searchParams, setSearchParams]       = useSearchParams();
  // Incrementar para forzar refresh del panel 'Mis proximas acciones'
  const [actionsRefreshKey, setActionsRefreshKey] = useState(0);

  // Si viene ?open=ID (desde el panel 'Mis proximas acciones' u otro link),
  // cargamos ese lead y abrimos el drawer automaticamente.
  useEffect(() => {
    const openId = searchParams.get("open");
    if (!openId) return;
    const id = Number(openId);
    if (!Number.isFinite(id)) return;
    api.bot.getLead(id)
      .then((lead) => setSelectedLead(lead))
      .catch(() => { /* lead no existe o sin permiso */ })
      .finally(() => {
        // Limpiar el query param para que no reabra si el user cierra el drawer
        const next = new URLSearchParams(searchParams);
        next.delete("open");
        setSearchParams(next, { replace: true });
      });
  }, [searchParams, setSearchParams]);

  const PAGE_SIZE = 20;

  const loadLeads = async () => {
    setLoading(true);
    try {
      const res = await api.bot.leads({
        lead_type:   vertical,
        industry:    industryFilter || undefined,
        city:        cityFilter     || undefined,
        client_type: typeFilter     || undefined,
        tier:        tierFilter     || undefined,
        date_from:   dateFrom       || undefined,
        date_to:     dateTo         || undefined,
        page,
        page_size: PAGE_SIZE,
      });
      setLeads(res.data);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  const loadPipeline = useCallback(async () => {
    setPipelineLoading(true);
    try {
      const data = await api.bot.pipeline({
        lead_type: vertical,
        search:    kanbanSearch || undefined,
        date_from: dateFrom     || undefined,
        date_to:   dateTo       || undefined,
      });
      setPipeline(data);
    } catch {
      // silencioso
    } finally {
      setPipelineLoading(false);
    }
  }, [kanbanSearch, dateFrom, dateTo, vertical]);

  // Métricas
  useEffect(() => {
    api.bot.metrics({ date_from: dateFrom || undefined, date_to: dateTo || undefined, lead_type: vertical })
      .then(setMetrics).catch(() => null);
  }, [dateFrom, dateTo, vertical]);

  // Al cambiar de vertical, volver a la página 1 (puede tener menos páginas)
  useEffect(() => { setPage(1); }, [vertical]);

  // Lista
  useEffect(() => {
    if (viewMode === "lista") loadLeads();
  }, [page, industryFilter, cityFilter, typeFilter, tierFilter, viewMode, dateFrom, dateTo, vertical]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pipeline
  useEffect(() => {
    if (viewMode === "kanban") loadPipeline();
  }, [viewMode, loadPipeline]);

  // Debounce búsqueda kanban
  useEffect(() => {
    if (viewMode !== "kanban") return;
    const t = setTimeout(() => loadPipeline(), 400);
    return () => clearTimeout(t);
  }, [kanbanSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = search
    ? leads.filter(l =>
        l.name?.toLowerCase().includes(search.toLowerCase()) ||
        l.email?.toLowerCase().includes(search.toLowerCase()) ||
        l.company?.toLowerCase().includes(search.toLowerCase()) ||
        l.phone_number?.includes(search)
      )
    : leads;

  const pages      = Math.ceil(total / PAGE_SIZE) || 1;
  const totalLeads = pipeline.reduce((acc, col) => acc + col.count, 0);

  return (
    <>
      <LeadDetailDrawer
        lead={selectedLead}
        onClose={() => setSelectedLead(null)}
        onStageChanged={() => {
          loadPipeline();
          // Refrescar el panel 'Mis proximas acciones' tambien (puede que
          // acabaran de agendar/completar una accion).
          setActionsRefreshKey((k) => k + 1);
          // Refrescar el lead abierto en vez de cerrar el drawer, asi el user
          // sigue viendo el detalle actualizado tras guardar acciones/notas/stage.
          if (selectedLead) {
            api.bot.getLead(selectedLead.id)
              .then((fresh) => setSelectedLead(fresh))
              .catch(() => { /* si falla, dejar el lead anterior */ });
          }
        }}
      />
      <div className="space-y-5">

        {/* Mis próximas acciones */}
        <MyNextActionsPanel refreshKey={actionsRefreshKey} entityType="bot_lead" />

        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-fg font-bold text-xl">Leads</h1>
            <p className="text-fg-5 text-sm mt-0.5">
              {vertical === "maquinaria" ? "Maquinaria nueva" : "Maquinaria usada"} · pipeline comercial
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setShowNewLead(true)}
              className="flex items-center gap-1.5 bg-accent hover:bg-accent-light text-zinc-900 font-semibold text-xs uppercase tracking-wider px-3 py-2 transition-all"
            >
              <UserPlus size={13} /> Nuevo lead
            </button>
            <div className="flex bg-surface-2 border border-border p-0.5">
              <button
                onClick={() => setVertical("maquinaria")}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  vertical === "maquinaria" ? "bg-accent text-black" : "text-fg-4 hover:text-fg"
                }`}
              >
                Nueva
              </button>
              <button
                onClick={() => setVertical("maquinaria_usada")}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  vertical === "maquinaria_usada" ? "bg-accent text-black" : "text-fg-4 hover:text-fg"
                }`}
              >
                Usada
              </button>
            </div>
            <div className="flex bg-surface-2 border border-border p-0.5">
              <button
                onClick={() => setViewMode("lista")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "lista" ? "bg-accent text-black" : "text-fg-4 hover:text-fg"
                }`}
              >
                <LayoutList size={13} /> Lista
              </button>
              <button
                onClick={() => setViewMode("kanban")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === "kanban" ? "bg-accent text-black" : "text-fg-4 hover:text-fg"
                }`}
              >
                <Kanban size={13} /> Pipeline
              </button>
            </div>
          </div>
        </div>

        {showNewLead && (
          <NuevoLeadModal
            onClose={() => setShowNewLead(false)}
            onCreated={() => { setShowNewLead(false); loadLeads(); }}
          />
        )}

        {/* Selector de período — fuente de verdad única */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-fg-5 text-xs uppercase tracking-wider font-medium">Métricas del período</p>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-36">
              <DatePicker value={dateFrom} onChange={v => setDateFrom(v ?? "")} placeholder="Desde" compact />
            </div>
            <span className="text-fg-6 text-xs">—</span>
            <div className="w-36">
              <DatePicker value={dateTo} onChange={v => setDateTo(v ?? "")} placeholder="Hasta" compact />
            </div>
            <div className="w-44">
              <Select value={monthPreset} onChange={applyMonthPreset} options={MONTH_OPTIONS} placeholder="Mes rápido..." compact />
            </div>
          </div>
        </div>

        {/* Stat cards */}
        {metrics && (
          <div className={`grid gap-3 ${viewMode === "kanban" ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : "grid-cols-2 lg:grid-cols-4"}`}>
            {viewMode === "lista" ? (
              <>
                <StatCard label="Total leads"    value={String(metrics.total_leads)}                                    icon={UserCheck}  accent delay={0}   />
                <StatCard label="Leads período"  value={String(metrics.leads_period)}                                   icon={TrendingUp}        delay={50}  />
                <StatCard label="Top equipo"     value={metrics.top_equipment_interest[0]?.equipment ?? "—"}            icon={Hammer}            delay={100} />
                <StatCard label="Top industria"  value={metrics.top_industries[0]?.industry          ?? "—"}            icon={UserCheck}         delay={150} />
              </>
            ) : (
              <>
                {(() => {
                  const cerradosCol = pipeline.find(c => c.stage === "cerrado");
                  const cerrados = cerradosCol?.count ?? 0;
                  // Suma: usa close_value si existe, si no cae al total de la última cotización
                  const valorCerrados = (cerradosCol?.leads ?? []).reduce(
                    (sum, l) => sum + (l.close_value ?? l.latest_quotation?.total ?? 0), 0
                  );
                  // Cotizaciones desde el stage "cotizacion_propuesta" en adelante
                  const QUOTED_STAGES = ["cotizacion_propuesta", "cerrado", "perdido", "referido"];
                  const quotedLeads = pipeline
                    .filter(c => QUOTED_STAGES.includes(c.stage))
                    .flatMap(c => c.leads ?? [])
                    .filter(l => l.latest_quotation);
                  const cotizacionesCount = quotedLeads.length;
                  const cotizacionesValor = quotedLeads.reduce(
                    (sum, l) => sum + (l.latest_quotation?.total ?? 0), 0
                  );
                  const tasaCierreLocal = cotizacionesCount > 0
                    ? Math.round((cerrados / cotizacionesCount) * 100)
                    : 0;
                  const fmt = (n: number) => new Intl.NumberFormat("es-CO", {
                    style: "currency", currency: "COP", maximumFractionDigits: 0,
                  }).format(n);
                  // Contar leads por tier en el pipeline
                  const allLeads = pipeline.flatMap(c => c.leads ?? []);
                  const tierCounts = {
                    A:      allLeads.filter(l => l.score?.tier_final === "A").length,
                    B:      allLeads.filter(l => l.score?.tier_final === "B").length,
                    no_fit: allLeads.filter(l => l.score?.tier_final === "no_fit").length,
                  };
                  return (
                    <>
                      <StatCard label="Total leads"     value={String(totalLeads)}                  icon={UserCheck}   accent delay={0}   />
                      <StatCard label="Cotizaciones"    value={fmt(cotizacionesValor)}              icon={DollarSign}         delay={50}  sub={String(cotizacionesCount)} />
                      <StatCard label="Cerrados"        value={fmt(valorCerrados)}                   icon={CheckCircle2}       delay={100} sub={String(cerrados)} />
                      <StatCard label="Tasa de cierre"  value={`${tasaCierreLocal}%`}               icon={Percent}            delay={150} sub={`${cerrados} de ${cotizacionesCount}`} />
                      <TierBreakdownCard counts={tierCounts} delay={200} />
                    </>
                  );
                })()}
              </>
            )}
          </div>
        )}

        {/* ── VISTA LISTA ──────────────────────────────────────────────────────── */}
        {viewMode === "lista" && (
          <>
            <div className="flex gap-3 flex-wrap">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-6 pointer-events-none" />
                <input
                  className="w-full bg-surface-2 border border-border text-fg pl-9 pr-4 py-2.5 text-sm placeholder:text-fg-6 outline-none focus:border-accent"
                  placeholder="Buscar por nombre, email o empresa..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>
              <input
                className="bg-surface-2 border border-border text-fg-3 text-sm px-3 py-2.5 outline-none focus:border-accent w-40"
                placeholder="Industria..."
                value={industryFilter}
                onChange={e => { setIndustry(e.target.value); setPage(1); }}
              />
              <input
                className="bg-surface-2 border border-border text-fg-3 text-sm px-3 py-2.5 outline-none focus:border-accent w-36"
                placeholder="Ciudad..."
                value={cityFilter}
                onChange={e => { setCityFilter(e.target.value); setPage(1); }}
              />
              <div className="w-36">
                <Select
                  value={typeFilter}
                  onChange={v => { setType(v); setPage(1); }}
                  placeholder="Tipo: todos"
                  clearable
                  compact
                  options={[
                    { value: "minorista", label: "Minorista" },
                    { value: "mayorista", label: "Mayorista" },
                  ]}
                />
              </div>
              <div className="w-36">
                <Select
                  value={tierFilter}
                  onChange={v => { setTier(v); setPage(1); }}
                  placeholder="Tier: todos"
                  clearable
                  compact
                  options={[
                    { value: "A",      label: "Tier A" },
                    { value: "B",      label: "Tier B" },
                    { value: "no_fit", label: "No Fit" },
                  ]}
                />
              </div>
            </div>

            <div className="bg-surface-2 border border-border overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {["Tier", "Nombre", "Empresa", "Ciudad", "Teléfono", "Email", "Cotización", "Equipo de interés", "Presupuesto", "Industria", "Fecha"].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-fg-5 text-xs uppercase tracking-wider font-medium whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading && <tr><td colSpan={11} className="px-4 py-8 text-center text-fg-5">Cargando...</td></tr>}
                  {!loading && filtered.length === 0 && <tr><td colSpan={11} className="px-4 py-8 text-center text-fg-5">Sin leads</td></tr>}
                  {!loading && filtered.map(l => (
                    <tr
                      key={l.id}
                      className="border-b border-border hover:bg-surface-3 transition-colors cursor-pointer"
                      onClick={() => navigate(`/comercial/leads/${l.id}/score`)}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          {l.score?.final_score != null
                            ? <span className="font-mono font-bold text-base text-fg leading-none">{l.score.final_score} <span className="text-fg-5 text-xs font-normal">/ 20</span></span>
                            : <span className="text-fg-6 text-sm">—</span>
                          }
                          <TierBadge tier={l.score?.tier_final} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-fg font-medium">{l.name ?? "—"}</td>
                      <td className="px-4 py-3 text-fg-4">{l.company ?? "—"}</td>
                      <td className="px-4 py-3 text-fg-4">{l.city ?? "—"}</td>
                      <td className="px-4 py-3 text-fg-4 font-mono text-xs">{l.phone_number ?? "—"}</td>
                      <td className="px-4 py-3 text-fg-4">{l.email ?? "—"}</td>
                      <td className="px-4 py-3">
                        {l.latest_quotation ? (
                          <a
                            href={l.latest_quotation.pdf_url ?? "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            className="text-accent text-xs hover:underline font-mono"
                          >
                            {l.latest_quotation.quotation_number}
                          </a>
                        ) : (
                          <span className="text-fg-6">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-fg-4">{l.equipment_interest ?? "—"}</td>
                      <td className="px-4 py-3 text-fg-4">{l.budget_text || (l.budget_value ? COP(l.budget_value) : null) || "—"}</td>
                      <td className="px-4 py-3 text-fg-4">{l.industry ?? "—"}</td>
                      <td className="px-4 py-3 text-fg-5 text-xs whitespace-nowrap">
                        {new Date(l.created_at).toLocaleDateString("es-CO")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pages > 1 && (
              <div className="flex items-center justify-between text-sm text-fg-5">
                <span>{total} leads en total</span>
                <div className="flex gap-2">
                  <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                    className="px-3 py-1.5 border border-border hover:bg-surface-3 disabled:opacity-40 transition-colors">
                    Anterior
                  </button>
                  <span className="px-3 py-1.5 bg-surface-3 border border-border text-fg">{page} / {pages}</span>
                  <button disabled={page === pages} onClick={() => setPage(p => p + 1)}
                    className="px-3 py-1.5 border border-border hover:bg-surface-3 disabled:opacity-40 transition-colors">
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* ── VISTA KANBAN ─────────────────────────────────────────────────────── */}
        {viewMode === "kanban" && (
          <>
            <div className="relative max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-6 pointer-events-none" />
              <input
                className="w-full bg-surface-2 border border-border text-fg pl-9 pr-4 py-2.5 text-sm placeholder:text-fg-6 outline-none focus:border-accent"
                placeholder="Buscar lead por nombre, email o empresa..."
                value={kanbanSearch}
                onChange={e => setKanbanSearch(e.target.value)}
              />
            </div>

            {pipelineLoading ? (
              <div className="flex items-center justify-center py-20 text-fg-5 text-sm">
                Cargando pipeline...
              </div>
            ) : (
              <KanbanBoard
                columns={pipeline}
                onLeadClick={(lead: BotLeadResponse) => setSelectedLead(lead)}
                onRefresh={loadPipeline}
              />
            )}
          </>
        )}

      </div>
    </>
  );
}
