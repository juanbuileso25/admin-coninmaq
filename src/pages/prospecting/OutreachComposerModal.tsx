import { useEffect, useState } from "react";
import { X, Loader2, Send, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api, type OutreachDraftItem, type OutreachSendResultItem } from "../../services/api";

interface Props {
  prospectIds: string[];
  onClose: () => void;
  onSent: () => void;
}

type Edited = { subject: string; body: string };
type Phase = "loading" | "review" | "sending" | "done";

export default function OutreachComposerModal({ prospectIds, onClose, onSent }: Props) {
  const [phase, setPhase]       = useState<Phase>("loading");
  const [drafts, setDrafts]     = useState<OutreachDraftItem[]>([]);
  const [edited, setEdited]     = useState<Record<string, Edited>>({});
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const [results, setResults]   = useState<OutreachSendResultItem[]>([]);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api.prospecting.draftOutreach(prospectIds)
      .then(res => {
        if (cancelled) return;
        setDrafts(res);
        const ed: Record<string, Edited> = {};
        const inc = new Set<string>();
        for (const d of res) {
          if (!d.error) {
            ed[d.prospect_id] = { subject: d.subject ?? "", body: d.body ?? "" };
            inc.add(d.prospect_id);
          }
        }
        setEdited(ed);
        setIncluded(inc);
        setPhase("review");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setLoadError((e as { detail?: string }).detail ?? "Error al redactar los correos");
        setPhase("review");
      });
    return () => { cancelled = true; };
  }, [prospectIds]);

  const toggleIncluded = (id: string) => {
    setIncluded(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const updateField = (id: string, field: keyof Edited, value: string) => {
    setEdited(prev => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  };

  const validDrafts = drafts.filter(d => !d.error);
  const errorDrafts = drafts.filter(d => d.error);
  const selectedCount = validDrafts.filter(d => included.has(d.prospect_id)).length;

  const handleSend = async () => {
    const toSend = validDrafts.filter(d => included.has(d.prospect_id));
    if (toSend.length === 0) return;
    setPhase("sending");
    try {
      const res = await api.prospecting.sendOutreach(
        toSend.map(d => ({
          prospect_id:  d.prospect_id,
          sequence_day: d.sequence_day,
          subject:      edited[d.prospect_id].subject,
          body:         edited[d.prospect_id].body,
        }))
      );
      setResults(res);
      setPhase("done");
      const okCount = res.filter(r => r.ok).length;
      if (okCount > 0) toast.success(`${okCount} correo(s) enviado(s)`);
      if (okCount < res.length) toast.error(`${res.length - okCount} con error`);
    } catch {
      toast.error("Error al enviar — intenta de nuevo");
      setPhase("review");
    }
  };

  const handleCloseAfterDone = () => {
    onSent();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={phase === "sending" ? undefined : onClose} />

      <div className="relative w-full max-w-2xl bg-surface border-l border-border flex flex-col h-full overflow-hidden animate-fade-in">
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-border shrink-0">
          <div>
            <h2 className="text-fg font-bold text-base">Enviar correo manual</h2>
            <p className="text-fg-5 text-xs mt-0.5">
              {phase === "loading" && "Redactando con IA..."}
              {phase === "review" && `${validDrafts.length} listo(s) para revisar${errorDrafts.length ? ` · ${errorDrafts.length} sin correo` : ""}`}
              {phase === "sending" && "Enviando..."}
              {phase === "done" && `${results.filter(r => r.ok).length} de ${results.length} enviados`}
            </p>
          </div>
          {phase !== "sending" && (
            <button onClick={phase === "done" ? handleCloseAfterDone : onClose} className="text-fg-5 hover:text-fg transition-colors mt-0.5">
              <X size={18} />
            </button>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {phase === "loading" && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-fg-5">
              <Loader2 size={24} className="animate-spin" />
              <p className="text-sm">Redactando {prospectIds.length} correo(s)...</p>
            </div>
          )}

          {loadError && (
            <div className="flex items-start gap-2.5 bg-red-950/40 border border-red-800/40 px-3 py-2.5">
              <AlertTriangle size={13} className="text-red-400 mt-0.5 flex-shrink-0" />
              <p className="text-red-400 text-xs">{loadError}</p>
            </div>
          )}

          {(phase === "review" || phase === "sending") && drafts.map(d => {
            if (d.error) {
              return (
                <div key={d.prospect_id} className="bg-surface-2 border border-border p-4 opacity-60">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-fg font-medium text-sm">{d.company_name}</p>
                    <span className="flex items-center gap-1 text-[11px] text-red-400 flex-shrink-0">
                      <AlertTriangle size={11} /> {d.error}
                    </span>
                  </div>
                </div>
              );
            }
            const isIncluded = included.has(d.prospect_id);
            const vals = edited[d.prospect_id] ?? { subject: "", body: "" };
            return (
              <div key={d.prospect_id} className={`bg-surface-2 border border-border p-4 space-y-2.5 transition-opacity ${isIncluded ? "" : "opacity-50"}`}>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={isIncluded}
                      onChange={() => toggleIncluded(d.prospect_id)}
                      disabled={phase === "sending"}
                      className="flex-shrink-0"
                    />
                    <span className="text-fg font-medium text-sm truncate">{d.company_name}</span>
                  </label>
                  <span className="text-fg-6 text-[11px] flex-shrink-0">{d.email}</span>
                </div>
                <input
                  className="input-dark text-sm"
                  value={vals.subject}
                  onChange={e => updateField(d.prospect_id, "subject", e.target.value)}
                  disabled={!isIncluded || phase === "sending"}
                  placeholder="Asunto"
                />
                <textarea
                  className="input-dark text-sm resize-none"
                  rows={6}
                  value={vals.body}
                  onChange={e => updateField(d.prospect_id, "body", e.target.value)}
                  disabled={!isIncluded || phase === "sending"}
                  placeholder="Cuerpo del correo"
                />
              </div>
            );
          })}

          {phase === "done" && (
            <div className="space-y-2">
              {results.map(r => (
                <div key={r.prospect_id} className="flex items-center justify-between gap-2 bg-surface-2 border border-border px-4 py-3">
                  <span className="text-fg text-sm">{r.company_name}</span>
                  {r.ok ? (
                    <span className="flex items-center gap-1 text-emerald-400 text-xs flex-shrink-0"><CheckCircle2 size={13} /> Enviado</span>
                  ) : (
                    <span className="flex items-center gap-1 text-red-400 text-xs flex-shrink-0" title={r.error ?? undefined}><XCircle size={13} /> {r.error ?? "Error"}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {phase === "review" && validDrafts.length > 0 && (
          <div className="px-5 py-4 border-t border-border shrink-0">
            <button
              onClick={handleSend}
              disabled={selectedCount === 0}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-accent-muted border border-accent/30 text-accent text-sm font-semibold hover:bg-accent/20 disabled:opacity-50 transition-colors"
            >
              <Send size={14} /> Enviar {selectedCount} correo{selectedCount === 1 ? "" : "s"}
            </button>
          </div>
        )}
        {phase === "sending" && (
          <div className="px-5 py-4 border-t border-border shrink-0">
            <div className="w-full flex items-center justify-center gap-2 py-2.5 text-fg-5 text-sm">
              <Loader2 size={14} className="animate-spin" /> Enviando...
            </div>
          </div>
        )}
        {phase === "done" && (
          <div className="px-5 py-4 border-t border-border shrink-0">
            <button
              onClick={handleCloseAfterDone}
              className="w-full py-2.5 bg-surface-3 border border-border text-fg-3 text-sm font-semibold hover:bg-surface-4 transition-colors"
            >
              Cerrar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
