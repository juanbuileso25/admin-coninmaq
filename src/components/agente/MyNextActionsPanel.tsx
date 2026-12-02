import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Target, Loader2, Phone, AlertTriangle, Calendar, CheckCircle2,
  MessageSquare, FileText, Wrench, Package,
} from "lucide-react";
import { toast } from "sonner";
import { api, type MyNextActionItem, type TraceabilityEntityType } from "../../services/api";

const STAGE_PILL: Record<string, string> = {
  interesado:           "bg-slate-500/15 text-slate-300 border-slate-500/30",
  contactado:           "bg-blue-500/15 text-blue-300 border-blue-500/30",
  calificado:           "bg-violet-500/15 text-violet-300 border-violet-500/30",
  cotizacion_propuesta: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  referido:             "bg-pink-500/15 text-pink-300 border-pink-500/30",
  // Status repuestos
  solicitudes_recibidas: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  cotizado:              "bg-blue-500/15 text-blue-300 border-blue-500/30",
  venta_ganada:          "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  venta_perdida:         "bg-red-500/15 text-red-300 border-red-500/30",
};

const STAGE_LABEL: Record<string, string> = {
  interesado:           "Interesado",
  contactado:           "Contactado",
  calificado:           "Calificado",
  cotizacion_propuesta: "Cotización",
  referido:             "Referido",
  solicitudes_recibidas: "Recibida",
  cotizado:              "Cotizado",
  venta_ganada:          "Ganada",
  venta_perdida:         "Perdida",
};

const ENTITY_ICON: Record<TraceabilityEntityType, { Icon: typeof MessageSquare; label: string; color: string }> = {
  bot_lead:           { Icon: MessageSquare, label: "Lead",      color: "text-blue-400"  },
  rental_machine:     { Icon: Wrench,        label: "Renta",     color: "text-emerald-400" },
  service_order:      { Icon: FileText,      label: "OS",        color: "text-purple-400" },
  spare_part_request: { Icon: Package,       label: "Repuesto",  color: "text-amber-400" },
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
  const absLabel = d.toLocaleDateString("es-CO", { day: "numeric", month: "short" })
    + (hasTime ? ` · ${d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}` : "");
  return `${relLabel} · ${absLabel}`;
}

interface Props {
  refreshKey?: number;
  // Si se pasa, el panel solo muestra acciones de ese tipo (ej. "bot_lead"
  // en /comercial/leads). Sin prop = mixto (para el dashboard global).
  entityType?: TraceabilityEntityType;
}

export default function MyNextActionsPanel({ refreshKey, entityType }: Props = {}) {
  const nav = useNavigate();
  const [items, setItems] = useState<MyNextActionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [completingKey, setCompletingKey] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await api.traceability.myNextActions(entityType);
      setItems(data);
    } catch {
      setHidden(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [refreshKey, entityType]);

  async function handleComplete(item: MyNextActionItem, ev: React.MouseEvent) {
    ev.stopPropagation();
    const key = `${item.entity_type}:${item.entity_id}`;
    setCompletingKey(key);
    try {
      const noteBody = `✓ Acción completada: ${item.next_action_text ?? "(sin descripción)"}`;
      await api.traceability.createNote(item.entity_type as TraceabilityEntityType, item.entity_id, { body: noteBody });
      await api.traceability.updateTracking(item.entity_type as TraceabilityEntityType, item.entity_id, {
        next_action_text: null, next_action_at: null,
      });
      toast.success("Acción marcada como completada");
      await load();
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo completar la acción");
    } finally {
      setCompletingKey(null);
    }
  }

  if (hidden) return null;
  if (loading) return null;
  if (items.length === 0) return null;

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
      </div>

      <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
        {items.map((it) => {
          const key = `${it.entity_type}:${it.entity_id}`;
          const isOverdue = it.hours_until < 0;
          const isToday = !isOverdue && it.hours_until < 24;
          const borderCls =
            isOverdue ? "border-red-500/30 bg-red-500/5" :
            isToday ? "border-amber-500/30 bg-amber-500/5" :
            "border-border bg-surface-3";
          const ent = ENTITY_ICON[it.entity_type as TraceabilityEntityType] ?? ENTITY_ICON.bot_lead;
          return (
            <div
              key={key}
              onClick={() => nav(it.link)}
              className={`cursor-pointer border p-3 hover:border-accent/50 transition-colors group ${borderCls}`}
            >
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`flex items-center gap-1 text-[10px] font-medium uppercase ${ent.color}`}>
                      <ent.Icon size={10} />{ent.label}
                    </span>
                    <span className="text-fg font-medium text-sm truncate">{it.title}</span>
                  </div>
                  {it.subtitle && <div className="text-fg-5 text-[11px] truncate">{it.subtitle}</div>}
                  <div className="text-fg-3 text-xs mt-1.5 line-clamp-2 whitespace-pre-wrap">
                    {it.next_action_text || <span className="italic text-fg-6">Sin descripción</span>}
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${isOverdue ? "text-red-300" : isToday ? "text-amber-300" : "text-fg-5"}`}>
                      {isOverdue ? <AlertTriangle size={10} /> : <Calendar size={10} />}
                      {formatWhen(it.next_action_at, it.hours_until)}
                    </span>
                    {it.stage && (
                      <span className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-sm ${STAGE_PILL[it.stage] ?? "bg-surface-4 text-fg-5 border-border"}`}>
                        {STAGE_LABEL[it.stage] ?? it.stage}
                      </span>
                    )}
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
                  disabled={completingKey === key}
                  title="Marcar como completada"
                  className="shrink-0 flex items-center gap-1 px-2 py-1 text-[11px] font-medium
                             border border-emerald-500/30 text-emerald-300 bg-emerald-500/5
                             hover:bg-emerald-500/15 hover:border-emerald-500/50
                             transition-colors disabled:opacity-50"
                >
                  {completingKey === key ? <Loader2 size={10} className="animate-spin" /> : <CheckCircle2 size={10} />}
                  Hecho
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
