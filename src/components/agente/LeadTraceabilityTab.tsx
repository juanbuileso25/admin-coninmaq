import { useEffect, useState } from "react";
import {
  Pin, Pencil, Trash2, Loader2, MessageSquare, Target, Calendar,
  FileText, ArrowRight, Clock,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  type LeadNoteResponse,
  type LeadTrackingResponse,
  type TimelineEvent,
  type PipelineStage,
  PIPELINE_STAGE_LABELS,
} from "../../services/api";

interface Props {
  leadId: number;
  currentUserId: string | null;
  onChanged?: () => void;
}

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

export default function LeadTraceabilityTab({ leadId, currentUserId, onChanged }: Props) {
  const [notes, setNotes] = useState<LeadNoteResponse[]>([]);
  const [tracking, setTracking] = useState<LeadTrackingResponse | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const [newNoteBody, setNewNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");

  const [actionText, setActionText] = useState("");
  // Formato local datetime-local (ej: '2026-12-02T15:30'), sin zona. Al enviar
  // lo convertimos a ISO UTC para que el backend lo guarde consistente.
  const [actionAt, setActionAt] = useState("");
  const [savingAction, setSavingAction] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [n, t, tl] = await Promise.all([
        api.bot.leadNotes(leadId),
        api.bot.leadTracking(leadId),
        api.bot.leadTimeline(leadId),
      ]);
      setNotes(n);
      setTracking(t);
      setTimeline(tl);
      setActionText(t.next_action_text ?? "");
      // ISO UTC → formato datetime-local (YYYY-MM-DDTHH:mm en hora local)
      if (t.next_action_at) {
        const d = new Date(t.next_action_at);
        const pad = (n: number) => String(n).padStart(2, "0");
        setActionAt(
          `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
        );
      } else {
        setActionAt("");
      }
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "Error al cargar historial");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); /* eslint-disable-next-line */ }, [leadId]);

  async function handleAddNote() {
    if (!newNoteBody.trim()) return;
    setSavingNote(true);
    try {
      await api.bot.createLeadNote(leadId, { body: newNoteBody.trim() });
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

  async function handleTogglePin(note: LeadNoteResponse) {
    try {
      await api.bot.updateLeadNote(leadId, note.id, { is_pinned: !note.is_pinned });
      await loadAll();
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo actualizar la nota");
    }
  }

  async function handleEditSave(note: LeadNoteResponse) {
    if (!editingBody.trim()) return;
    try {
      await api.bot.updateLeadNote(leadId, note.id, { body: editingBody.trim() });
      setEditingNoteId(null);
      setEditingBody("");
      await loadAll();
      toast.success("Nota actualizada");
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo actualizar la nota");
    }
  }

  async function handleDelete(note: LeadNoteResponse) {
    if (!confirm("¿Eliminar esta nota?")) return;
    try {
      await api.bot.deleteLeadNote(leadId, note.id);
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
      // datetime-local (YYYY-MM-DDTHH:mm) → ISO UTC. new Date() ya interpreta
      // el string en hora local del navegador, luego toISOString() lo pasa a UTC.
      const isoUtc = actionAt ? new Date(actionAt).toISOString() : null;
      await api.bot.updateLeadTracking(leadId, {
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
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex-1 min-w-[200px] relative">
            <Calendar size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-5 pointer-events-none" />
            <input
              type="datetime-local"
              value={actionAt}
              onChange={(e) => setActionAt(e.target.value)}
              className="w-full bg-surface-2 border border-border text-fg-2 text-xs pl-7 pr-2 py-2 outline-none focus:border-accent"
              title="Fecha y hora. Si solo te interesa el día, deja 00:00."
            />
          </div>
          {actionAt && (
            <button
              type="button"
              onClick={() => setActionAt("")}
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
            className="px-3 py-2 text-xs font-semibold bg-accent hover:bg-accent-light text-zinc-900 transition-all disabled:opacity-50"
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
    case "advisor_assigned": return "bg-pink-400";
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
