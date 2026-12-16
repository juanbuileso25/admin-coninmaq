import { useEffect, useState } from "react";
import { AlertCircle, Loader2, Trophy, Gauge, CheckCircle2, XCircle, DollarSign, FileText } from "lucide-react";
import { api, type AdvisorMetrics } from "../../../services/api";

function formatCOP(v: number): string {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(v);
}

export default function DashboardVendedoresTab({ showDevNotes = false }: { showDevNotes?: boolean }) {
  const [metrics, setMetrics] = useState<AdvisorMetrics[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.advisors.metrics()
      .then(setMetrics)
      .catch(() => setMetrics([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4 animate-fade-up">
      {showDevNotes && (
        <div className="bg-amber-500/5 border border-amber-500/30 p-4 flex items-start gap-3">
          <AlertCircle size={16} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-200/90">
            <div className="font-semibold mb-1">Pendiente (no bloquea esta vista)</div>
            <ul className="list-disc list-inside mt-1 space-y-0.5 text-amber-200/80">
              <li>Meta mensual por vendedor — requiere definir una cuota de negocio (tabla <code className="bg-amber-900/40 px-1">advisor_targets</code>)</li>
              <li>CSAT ligado a quien atendió — requiere agregar <code className="bg-amber-900/40 px-1">advisor_id</code>/<code className="bg-amber-900/40 px-1">user_id</code> a <code className="bg-amber-900/40 px-1">customer_reviews</code> y capturarlo en la encuesta del bot</li>
            </ul>
          </div>
        </div>
      )}

      <p className="text-fg-5 text-[11px]">
        Incluye leads atendidos por handoff de Ivonne y cotizaciones creadas manualmente en el
        admin por cualquier usuario, tenga o no perfil de asesor.
      </p>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 size={20} className="animate-spin text-accent" /></div>
      ) : !metrics || metrics.length === 0 ? (
        <div className="border border-dashed border-border px-4 py-10 text-center text-fg-5 text-xs">
          Sin vendedores activos ni cotizaciones registradas todavía
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {metrics.map((a, i) => {
            const hasProfile = a.current_load != null && a.max_capacity != null;
            const loadPct = hasProfile && a.max_capacity! > 0
              ? Math.min(100, Math.round((a.current_load! / a.max_capacity!) * 100))
              : 0;
            return (
              <div key={a.advisor_id ?? a.user_id ?? i} className="bg-surface-2 border border-border p-4 relative">
                {i === 0 && (a.value_won > 0 || a.quotations_value > 0) && (
                  <div className="absolute top-2 right-2 bg-accent/20 text-accent text-[10px] px-2 py-0.5 flex items-center gap-1 font-bold">
                    <Trophy size={10} /> Top
                  </div>
                )}
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-full bg-surface-4 border border-accent/40 flex items-center justify-center text-fg-4 text-xs font-bold shrink-0">
                    {a.name.split(" ").map(p => p[0]).slice(0, 2).join("").toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-fg-3 text-sm font-semibold truncate">{a.name}</div>
                    <div className="text-fg-6 text-[10px] uppercase tracking-wider">
                      {hasProfile ? `${a.total_leads} leads atendidos` : "Sin perfil de asesor"}
                    </div>
                  </div>
                </div>

                {hasProfile && (
                  <div className="mb-3">
                    <div className="flex items-center justify-between text-[10px] text-fg-5 mb-1">
                      <span className="uppercase tracking-wider flex items-center gap-1"><Gauge size={10} /> Carga actual</span>
                      <span className="text-fg-3">{a.current_load} / {a.max_capacity}</span>
                    </div>
                    <div className="h-1.5 bg-surface-4">
                      <div
                        className={`h-full ${loadPct >= 100 ? "bg-red-400" : loadPct >= 70 ? "bg-amber-400" : "bg-accent/60"}`}
                        style={{ width: `${loadPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="bg-surface-4/60 p-2 border border-border/50">
                    <div className="text-fg-6 text-[9px] uppercase flex items-center gap-1"><CheckCircle2 size={9} /> Ganados</div>
                    <div className="text-emerald-400 text-lg font-bold">{a.leads_won}</div>
                  </div>
                  <div className="bg-surface-4/60 p-2 border border-border/50">
                    <div className="text-fg-6 text-[9px] uppercase flex items-center gap-1"><XCircle size={9} /> Perdidos</div>
                    <div className="text-red-400 text-lg font-bold">{a.leads_lost}</div>
                  </div>
                  <div className="bg-surface-4/60 p-2 border border-border/50">
                    <div className="text-fg-6 text-[9px] uppercase">Cierre</div>
                    <div className="text-fg-3 text-lg font-bold">{a.win_rate_pct}%</div>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-surface-4/60 p-2 border border-border/50">
                    <div className="text-fg-6 text-[9px] uppercase flex items-center gap-1"><FileText size={9} /> Cotizaciones</div>
                    <div className="text-fg-3 text-lg font-bold">{a.quotations_created}</div>
                  </div>
                  <div className="bg-surface-4/60 p-2 border border-border/50">
                    <div className="text-fg-6 text-[9px] uppercase">Valor cotizado</div>
                    <div className="text-fg-3 text-sm font-bold">{formatCOP(a.quotations_value)}</div>
                  </div>
                </div>

                <div className="mt-2 pt-2 border-t border-border/50 flex items-center justify-between">
                  <span className="text-fg-6 text-[10px] uppercase flex items-center gap-1"><DollarSign size={10} /> Valor ganado</span>
                  <span className="text-fg text-sm font-bold">{formatCOP(a.value_won)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
