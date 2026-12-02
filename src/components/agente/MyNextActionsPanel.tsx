import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Target, Loader2, Building2, Phone, AlertTriangle, Calendar, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { api, type MyNextActionItem } from "../../services/api";

const STAGE_PILL: Record<string, string> = {
  interesado:           "bg-slate-500/15 text-slate-300 border-slate-500/30",
  contactado:           "bg-blue-500/15 text-blue-300 border-blue-500/30",
  calificado:           "bg-violet-500/15 text-violet-300 border-violet-500/30",
  cotizacion_propuesta: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  referido:             "bg-pink-500/15 text-pink-300 border-pink-500/30",
};

const STAGE_LABEL: Record<string, string> = {
  interesado:           "Interesado",
  contactado:           "Contactado",
  calificado:           "Calificado",
  cotizacion_propuesta: "Cotización",
  referido:             "Referido",
};

function formatWhen(iso: string, hoursUntil: number): string {
  const d = new Date(iso);
  const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
  const abs = Math.abs(hoursUntil);
  const relLabel =
    hoursUntil < 0 ? (abs < 24 ? `Vencida ${abs}h` : `Vencida ${Math.floor(abs / 24)}d`) :
    hoursUntil === 0 ? "Ahora" :
    hoursUntil < 24 ? `En ${hoursUntil}h` :
    `En ${Math.floor(hoursUntil / 24)}d`;
  const absLabel = d.toLocaleDateString("es-CO", {
    day: "numeric", month: "short",
  }) + (hasTime ? ` · ${d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}` : "");
  return `${relLabel} · ${absLabel}`;
}

export default function MyNextActionsPanel() {
  const nav = useNavigate();
  const [items, setItems] = useState<MyNextActionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [completingId, setCompletingId] = useState<number | null>(null);
  // Si da error (403, sin permiso, etc), ocultamos el panel entero
  const [hidden, setHidden] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await api.bot.myNextActions();
      setItems(data);
    } catch {
      setHidden(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleComplete(item: MyNextActionItem, ev: React.MouseEvent) {
    ev.stopPropagation();
    setCompletingId(item.lead_id);
    try {
      // Deja nota automatica con el texto de la accion completada
      const noteBody = `✓ Acción completada: ${item.next_action_text ?? "(sin descripción)"}`;
      await api.bot.createLeadNote(item.lead_id, { body: noteBody });
      // Limpia la proxima accion del lead
      await api.bot.updateLeadTracking(item.lead_id, {
        next_action_text: null,
        next_action_at: null,
      });
      toast.success("Acción marcada como completada");
      await load();
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo completar la acción");
    } finally {
      setCompletingId(null);
    }
  }

  if (hidden) return null;

  const overdue = items.filter(i => i.hours_until < 0);
  const today = items.filter(i => i.hours_until >= 0 && i.hours_until < 24);
  const upcoming = items.filter(i => i.hours_until >= 24);

  return (
    <div className="bg-surface-2 border border-border p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Target size={14} className="text-accent" />
          <h3 className="text-fg text-sm font-semibold">Mis próximas acciones</h3>
        </div>
        {items.length > 0 && (
          <div className="flex items-center gap-2 text-[11px]">
            {overdue.length > 0 && (
              <span className="px-1.5 py-0.5 border bg-red-500/10 text-red-300 border-red-500/30 font-medium">
                {overdue.length} vencida{overdue.length === 1 ? "" : "s"}
              </span>
            )}
            {today.length > 0 && (
              <span className="px-1.5 py-0.5 border bg-amber-500/10 text-amber-300 border-amber-500/30 font-medium">
                {today.length} hoy
              </span>
            )}
            {upcoming.length > 0 && (
              <span className="text-fg-5">{upcoming.length} próxima{upcoming.length === 1 ? "" : "s"}</span>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-fg-5 text-xs py-6 justify-center">
          <Loader2 size={13} className="animate-spin" /> Cargando...
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-fg-5 text-xs">
          <Target size={24} className="text-fg-6" />
          <span>No tienes próximas acciones registradas</span>
          <span className="text-fg-6">Agenda una desde el detalle de un lead.</span>
        </div>
      ) : (
        <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
          {items.map((it) => {
            const title = it.lead_company || it.lead_name || `Lead #${it.lead_id}`;
            const sub = it.lead_company ? it.lead_name : null;
            const isOverdue = it.hours_until < 0;
            const isToday = !isOverdue && it.hours_until < 24;
            const borderCls =
              isOverdue ? "border-red-500/30 bg-red-500/5" :
              isToday ? "border-amber-500/30 bg-amber-500/5" :
              "border-border bg-surface-3";
            return (
              <div
                key={it.lead_id}
                onClick={() => nav(`/comercial/leads?open=${it.lead_id}`)}
                className={`cursor-pointer border p-3 hover:border-accent/50 transition-colors group ${borderCls}`}
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {it.lead_company && <Building2 size={11} className="text-fg-5 shrink-0" />}
                      <span className="text-fg font-medium text-sm truncate">{title}</span>
                    </div>
                    {sub && <div className="text-fg-5 text-[11px] truncate">{sub}</div>}
                    <div className="text-fg-3 text-xs mt-1.5 line-clamp-2 whitespace-pre-wrap">
                      {it.next_action_text || <span className="italic text-fg-6">Sin descripción</span>}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${isOverdue ? "text-red-300" : isToday ? "text-amber-300" : "text-fg-5"}`}>
                        {isOverdue ? <AlertTriangle size={10} /> : <Calendar size={10} />}
                        {formatWhen(it.next_action_at, it.hours_until)}
                      </span>
                      <span className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-sm ${STAGE_PILL[it.pipeline_stage] ?? "bg-surface-4 text-fg-5 border-border"}`}>
                        {STAGE_LABEL[it.pipeline_stage] ?? it.pipeline_stage}
                      </span>
                      {it.phone_number && (
                        <span className="text-fg-6 text-[11px] flex items-center gap-1">
                          <Phone size={9} /> {it.phone_number}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleComplete(it, e)}
                    disabled={completingId === it.lead_id}
                    title="Marcar como completada"
                    className="shrink-0 flex items-center gap-1 px-2 py-1 text-[11px] font-medium
                               border border-emerald-500/30 text-emerald-300 bg-emerald-500/5
                               hover:bg-emerald-500/15 hover:border-emerald-500/50
                               transition-colors disabled:opacity-50"
                  >
                    {completingId === it.lead_id
                      ? <Loader2 size={10} className="animate-spin" />
                      : <CheckCircle2 size={10} />
                    }
                    Hecho
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
