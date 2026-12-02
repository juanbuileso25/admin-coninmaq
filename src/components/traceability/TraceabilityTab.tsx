import { useEffect, useState } from "react";
import {
  Pin, Pencil, Trash2, Loader2, MessageSquare, Target,
  FileText, ArrowRight, Clock, ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  type NoteResponse,
  type TrackingResponse,
  type TimelineEvent,
  type TraceabilityEntityType,
  type PipelineStage,
  PIPELINE_STAGE_LABELS,
} from "../../services/api";
import DatePicker from "../ui/DatePicker";

interface Props {
  entityType: TraceabilityEntityType;
  entityId: string | number;
  currentUserId: string | null;
  onChanged?: () => void;
}

// Slots de hora habituales en horario comercial. Si necesitan precision
// (ej. 10:17am) pueden escribir en el select o pedir que agreguemos mas.
const TIME_SLOTS = [
  "08:00", "08:30", "09:00", "09:30", "10:00", "10:30",
  "11:00", "11:30", "12:00", "12:30", "13:00", "13:30",
  "14:00", "14:30", "15:00", "15:30", "16:00", "16:30",
  "17:00", "17:30", "18:00",
];

// Chips de atajos rapidos. compute() devuelve [date, time] para el estado.
// time="" significa "todo el dia" (equivalente a 00:00 local).
function pad(n: number): string { return String(n).padStart(2, "0"); }
function toYmd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const QUICK_CHIPS: { label: string; compute: () => [string, string] }[] = [
  {
    label: "Hoy 5pm",
    compute: () => { const d = new Date(); return [toYmd(d), "17:00"]; },
  },
  {
    label: "Mañana 9am",
    compute: () => {
      const d = new Date(); d.setDate(d.getDate() + 1);
      return [toYmd(d), "09:00"];
    },
  },
  {
    label: "En 3 días",
    compute: () => {
      const d = new Date(); d.setDate(d.getDate() + 3);
      return [toYmd(d), "09:00"];
    },
  },
  {
    label: "Próxima semana",
    compute: () => {
      const d = new Date(); d.setDate(d.getDate() + 7);
      return [toYmd(d), "09:00"];
    },
  },
  {
    label: "En 2 semanas",
    compute: () => {
      const d = new Date(); d.setDate(d.getDate() + 14);
      return [toYmd(d), ""];
    },
  },
];


function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "hace un momento";
  if (mins < 60) return `hace ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `hace ${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `hace ${days}d`;
  return new Date(iso).toLocaleDateString("es-CO");
}

export default function TraceabilityTab({ entityType, entityId, currentUserId, onChanged }: Props) {
  const [notes, setNotes] = useState<NoteResponse[]>([]);
  const [tracking, setTracking] = useState<TrackingResponse | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const [newNoteBody, setNewNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");

  const [actionText, setActionText] = useState("");
  // Separo fecha y hora para mejor UX: DatePicker + Select de hora. Vacíos = no hay accion
  // agendada. actionTime = "" significa "todo el día" (equivale a 00:00 local).
  const [actionDate, setActionDate] = useState<string>("");  // "YYYY-MM-DD"
  const [actionTime, setActionTime] = useState<string>("");  // "HH:mm" o ""
  const [savingAction, setSavingAction] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [n, t, tl] = await Promise.all([
        api.traceability.notes(entityType, entityId),
        api.traceability.tracking(entityType, entityId),
        api.traceability.timeline(entityType, entityId),
      ]);
      setNotes(n);
      setTracking(t);
      setTimeline(tl);
      setActionText(t.next_action_text ?? "");
      // ISO UTC → fecha YYYY-MM-DD + hora HH:mm en hora local.
      // Si la hora es 00:00 interpretamos "todo el día" (no muestra hora).
      if (t.next_action_at) {
        const d = new Date(t.next_action_at);
        const pad = (n: number) => String(n).padStart(2, "0");
        setActionDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
        const isAllDay = d.getHours() === 0 && d.getMinutes() === 0;
        setActionTime(isAllDay ? "" : `${pad(d.getHours())}:${pad(d.getMinutes())}`);
      } else {
        setActionDate("");
        setActionTime("");
      }
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "Error al cargar historial");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); /* eslint-disable-next-line */ }, [entityType, entityId]);

  async function handleAddNote() {
    if (!newNoteBody.trim()) return;
    setSavingNote(true);
    try {
      await api.traceability.createNote(entityType, entityId, { body: newNoteBody.trim() });
      setNewNoteBody("");
      await loadAll();
      onChanged?.();
      toast.success("Nota agregada");
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo agregar la nota");
    } finally {
      setSavingNote(false);
    }
  }

  async function handleTogglePin(note: NoteResponse) {
    try {
      await api.traceability.updateNote(entityType, entityId, note.id, { is_pinned: !note.is_pinned });
      await loadAll();
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo actualizar la nota");
    }
  }

  async function handleEditSave(note: NoteResponse) {
    if (!editingBody.trim()) return;
    try {
      await api.traceability.updateNote(entityType, entityId, note.id, { body: editingBody.trim() });
      setEditingNoteId(null);
      setEditingBody("");
      await loadAll();
      toast.success("Nota actualizada");
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo actualizar la nota");
    }
  }

  async function handleDelete(note: NoteResponse) {
    if (!confirm("¿Eliminar esta nota?")) return;
    try {
      await api.traceability.deleteNote(entityType, entityId, note.id);
      await loadAll();
      onChanged?.();
      toast.success("Nota eliminada");
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo eliminar la nota");
    }
  }

  async function handleSaveAction() {
    setSavingAction(true);
    try {
      // Combino fecha + hora local en un ISO UTC. Si no hay fecha, null.
      // Si no hay hora, uso 00:00 (interpretado como "todo el día").
      let isoUtc: string | null = null;
      if (actionDate) {
        const timePart = actionTime || "00:00";
        isoUtc = new Date(`${actionDate}T${timePart}`).toISOString();
      }
      await api.traceability.updateTracking(entityType, entityId, {
        next_action_text: actionText || null,
        next_action_at: isoUtc,
      });
      await loadAll();
      onChanged?.();
      toast.success("Próxima acción guardada");
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo guardar la próxima acción");
    } finally {
      setSavingAction(false);
    }
  }

  // Badge según cuántas horas faltan (positivo) o pasaron (negativo)
  const hoursLeft = tracking?.hours_until_action;
  const actionBadge = (() => {
    if (hoursLeft == null) return null;
    const abs = Math.abs(hoursLeft);
    const fmt = (h: number) =>
      h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
    if (hoursLeft < 0)
      return { text: `Vencida hace ${fmt(abs)}`, cls: "text-red-300 bg-red-500/10 border-red-500/30" };
    if (hoursLeft <= 24)
      return { text: `En ${fmt(hoursLeft)}`, cls: "text-amber-300 bg-amber-500/10 border-amber-500/30" };
    if (hoursLeft <= 72)
      return { text: `En ${fmt(hoursLeft)}`, cls: "text-amber-300 bg-amber-500/10 border-amber-500/30" };
    return { text: `En ${fmt(hoursLeft)}`, cls: "text-fg-4 bg-surface-3 border-border" };
  })();

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-fg-5 text-xs py-6 justify-center">
        <Loader2 size={13} className="animate-spin" /> Cargando historial...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ── Próxima acción ───────────────────────────────────────────────── */}
      <div className="bg-surface-3 border border-border p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-fg-3 text-xs font-semibold">
            <Target size={13} className="text-accent" /> Próxima acción
          </div>
          {actionBadge && (
            <span className={`text-[10px] font-medium px-2 py-0.5 border ${actionBadge.cls}`}>
              {actionBadge.text}
            </span>
          )}
        </div>
        <textarea
          value={actionText}
          onChange={(e) => setActionText(e.target.value)}
          rows={2}
          placeholder="¿Qué hay que hacer con este lead?"
          className="w-full bg-surface-2 border border-border text-fg-2 text-xs px-2.5 py-2 outline-none focus:border-accent resize-none placeholder:text-fg-6"
        />
        {/* Chips de atajos rapidos */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_CHIPS.map((chip) => {
            const [d, t] = chip.compute();
            const isActive = actionDate === d && (actionTime || "") === t;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => { setActionDate(d); setActionTime(t); }}
                className={`px-2 py-1 text-[10px] font-medium border transition-all
                  ${isActive
                    ? "bg-accent/15 border-accent text-accent"
                    : "bg-surface-2 border-border text-fg-4 hover:border-accent/40 hover:text-fg-2"}`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Fecha + hora */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex-1 min-w-[150px]">
            <DatePicker
              value={actionDate}
              onChange={(v) => setActionDate(v ?? "")}
              placeholder="Elegir fecha"
              compact
            />
          </div>
          <div className="relative">
            <select
              value={actionTime}
              onChange={(e) => setActionTime(e.target.value)}
              className="bg-surface-2 border border-border text-fg-2 text-xs pl-2.5 pr-7 py-2 outline-none focus:border-accent appearance-none cursor-pointer"
              title="Hora (opcional). 'Todo el dia' si no eliges hora."
            >
              <option value="">Todo el día</option>
              {TIME_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-5 pointer-events-none" />
          </div>
          {(actionDate || actionTime) && (
            <button
              type="button"
              onClick={() => { setActionDate(""); setActionTime(""); }}
              className="px-2 py-2 text-xs text-fg-5 hover:text-fg-2 transition-colors border border-border"
              title="Quitar fecha"
            >
              ✕
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveAction}
            disabled={savingAction}
            className="ml-auto px-3 py-2 text-xs font-semibold bg-accent hover:bg-accent-light text-zinc-900 transition-all disabled:opacity-50"
          >
            {savingAction ? "..." : "Guardar"}
          </button>
        </div>
      </div>

      {/* ── Agregar nota ─────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 text-fg-3 text-xs font-semibold mb-2">
          <MessageSquare size={13} /> Notas ({notes.length})
        </div>
        <div className="bg-surface-3 border border-border p-3 space-y-2">
          <textarea
            value={newNoteBody}
            onChange={(e) => setNewNoteBody(e.target.value)}
            rows={2}
            placeholder="Agrega una nota sobre este lead..."
            className="w-full bg-surface-2 border border-border text-fg-2 text-xs px-2.5 py-2 outline-none focus:border-accent resize-none placeholder:text-fg-6"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleAddNote}
              disabled={!newNoteBody.trim() || savingNote}
              className="px-3 py-1.5 text-xs font-semibold bg-accent hover:bg-accent-light text-zinc-900 transition-all disabled:opacity-40"
            >
              {savingNote ? "Guardando..." : "Agregar nota"}
            </button>
          </div>
        </div>

        {/* Lista de notas */}
        {notes.length > 0 && (
          <div className="mt-3 space-y-2">
            {notes.map((n) => {
              const isAuthor = n.author_id && n.author_id === currentUserId;
              const isEditing = editingNoteId === n.id;
              return (
                <div key={n.id} className={`border p-3 ${n.is_pinned ? "bg-amber-500/5 border-amber-500/30" : "bg-surface-3 border-border"}`}>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 text-[11px] text-fg-5 flex-wrap">
                      {n.is_pinned && <Pin size={10} className="text-amber-400 fill-amber-400" />}
                      <span className="font-medium text-fg-3">{n.author_name ?? "—"}</span>
                      <span>·</span>
                      <span>{relativeTime(n.created_at)}</span>
                    </div>
                    {isAuthor && !isEditing && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(n)}
                          title={n.is_pinned ? "Despinear" : "Pinear"}
                          className="text-fg-6 hover:text-amber-400 transition-colors p-1"
                        >
                          <Pin size={11} className={n.is_pinned ? "fill-amber-400 text-amber-400" : ""} />
                        </button>
                        <button
                          type="button"
                          onClick={() => { setEditingNoteId(n.id); setEditingBody(n.body); }}
                          className="text-fg-6 hover:text-accent transition-colors p-1"
                        >
                          <Pencil size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(n)}
                          className="text-fg-6 hover:text-red-400 transition-colors p-1"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    )}
                  </div>
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={editingBody}
                        onChange={(e) => setEditingBody(e.target.value)}
                        rows={3}
                        className="w-full bg-surface-2 border border-border text-fg-2 text-xs px-2.5 py-2 outline-none focus:border-accent resize-none"
                      />
                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => { setEditingNoteId(null); setEditingBody(""); }}
                          className="px-2.5 py-1 text-xs text-fg-4 border border-border hover:bg-surface-4 transition-colors"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditSave(n)}
                          className="px-2.5 py-1 text-xs font-semibold bg-accent hover:bg-accent-light text-zinc-900 transition-all"
                        >
                          Guardar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-fg-2 text-xs whitespace-pre-wrap leading-relaxed">{n.body}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Timeline ─────────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 text-fg-3 text-xs font-semibold mb-2">
          <Clock size={13} /> Timeline
        </div>
        {timeline.length === 0 ? (
          <div className="text-fg-6 text-xs py-2">Sin actividad</div>
        ) : (
          <div className="relative pl-5">
            <div className="absolute left-1.5 top-0 bottom-0 w-px bg-border" />
            <div className="space-y-4">
              {timeline.map((e, idx) => (
                <div key={idx} className="relative flex gap-3">
                  <div className={`absolute -left-[15px] w-2.5 h-2.5 rounded-full border-2 border-surface-2 shrink-0 mt-0.5 ${eventDotClass(e)}`} />
                  <div className="flex-1 min-w-0">
                    <TimelineRow event={e} />
                    <div className="text-fg-6 text-[10px] mt-0.5">
                      {relativeTime(e.created_at)}
                      {e.author_name && <> · {e.author_name}</>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const STAGE_PILL: Record<PipelineStage, string> = {
  interesado:           "bg-slate-500/15 text-slate-300 border-slate-500/30",
  contactado:           "bg-blue-500/15 text-blue-300 border-blue-500/30",
  calificado:           "bg-violet-500/15 text-violet-300 border-violet-500/30",
  cotizacion_propuesta: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  cerrado:              "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  perdido:              "bg-red-500/15 text-red-300 border-red-500/30",
  referido:             "bg-pink-500/15 text-pink-300 border-pink-500/30",
};

function StagePill({ stage }: { stage: string }) {
  const cls = STAGE_PILL[stage as PipelineStage] ?? "bg-surface-4 text-fg-5 border-border";
  const label = PIPELINE_STAGE_LABELS[stage as PipelineStage] ?? stage;
  return (
    <span className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-sm ${cls}`}>
      {label}
    </span>
  );
}

function eventDotClass(e: TimelineEvent): string {
  switch (e.kind) {
    case "lead_created":    return "bg-slate-400";
    case "note":            return e.is_pinned ? "bg-amber-400" : "bg-blue-400";
    case "stage_change":    return "bg-violet-400";
    case "quotation_sent":  return "bg-accent";
    case "service_order_status": return "bg-purple-400";
    case "rental_assignment":    return "bg-emerald-400";
    case "rental_maintenance":   return "bg-cyan-400";
    default: return "bg-fg-6";
  }
}

function TimelineRow({ event }: { event: TimelineEvent }) {
  switch (event.kind) {
    case "lead_created":
      return <div className="text-fg-3 text-xs">Lead creado</div>;
    case "note":
      return (
        <div>
          <div className="text-fg-5 text-[11px] flex items-center gap-1">
            <MessageSquare size={10} />
            {event.is_pinned && <Pin size={9} className="fill-amber-400 text-amber-400" />}
            Nota
          </div>
          <div className="text-fg-2 text-xs mt-0.5 line-clamp-3 whitespace-pre-wrap">{event.body}</div>
        </div>
      );
    case "stage_change":
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            {event.from_stage ? (
              <>
                <StagePill stage={event.from_stage} />
                <ArrowRight size={11} className="text-fg-6 shrink-0" />
              </>
            ) : (
              <span className="text-fg-5 text-[11px]">Etapa inicial</span>
            )}
            <StagePill stage={event.to_stage!} />
          </div>
          {event.stage_note && (
            <div className="text-fg-4 text-[11px] italic">"{event.stage_note}"</div>
          )}
        </div>
      );
    case "quotation_sent":
      return (
        <div className="text-fg-3 text-xs flex items-center gap-1.5 flex-wrap">
          <FileText size={11} className="text-accent" />
          <span>Cotización <span className="font-mono text-accent">{event.quotation_number}</span></span>
          {event.quotation_total != null && (
            <span className="text-fg-5">· {event.quotation_currency === "USD" ? "US$" : "$"}
              {event.quotation_total.toLocaleString("es-CO")}
            </span>
          )}
        </div>
      );
    default:
      return <div className="text-fg-5 text-xs">{event.kind}</div>;
  }
}
