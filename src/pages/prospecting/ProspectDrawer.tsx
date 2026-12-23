import { useEffect, useState } from "react";
import { X, Mail, Phone, Globe, MapPin, Calendar, MessageSquare, ChevronDown, Pencil, Send } from "lucide-react";
import { toast } from "sonner";
import { useAbility } from "../../context/AbilityContext";
import { api, type ProspectResponse, type ProspectMessageResponse, type ProspectStatus, type ProspectUpdateRequest } from "../../services/api";
import OutreachComposerModal from "./OutreachComposerModal";

type EditableFields = {
  company_name: string; contact_name: string; position: string;
  email: string; phone: string; website: string; address: string;
  city: string; category: string; deal_type: string; equipment: string;
};

function toForm(p: ProspectResponse): EditableFields {
  return {
    company_name: p.company_name ?? "", contact_name: p.contact_name ?? "", position: p.position ?? "",
    email: p.email ?? "", phone: p.phone ?? "", website: p.website ?? "", address: p.address ?? "",
    city: p.city ?? "", category: p.category ?? "", deal_type: p.deal_type ?? "", equipment: p.equipment ?? "",
  };
}

const STATUS_OPTIONS: { value: ProspectStatus; label: string }[] = [
  { value: "nuevo",          label: "Nuevo" },
  { value: "contactado",     label: "Contactado" },
  { value: "interesado",     label: "Interesado" },
  { value: "negociacion",    label: "Negociación" },
  { value: "cerrado_ganado", label: "Cerrado — Ganado" },
  { value: "cerrado_perdido",label: "Cerrado — Perdido" },
  { value: "descartado",     label: "Descartado" },
];

const SEQ_LABELS: Record<number, string> = { 1: "Primer contacto", 15: "Seguimiento" };

function MessageCard({ msg }: { msg: import("../../services/api").ProspectMessageResponse }) {
  return (
    <div className="bg-surface-2 border border-border space-y-2">
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <span className="text-xs font-semibold text-fg-4">
          {SEQ_LABELS[msg.sequence_day] ?? `Día ${msg.sequence_day}`}
        </span>
        <div className="flex items-center gap-2">
          {msg.is_test && (
            <span className="px-1.5 py-0.5 text-[10px] bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 rounded-sm">TEST</span>
          )}
          <span className="text-fg-6 text-[11px]">
            {new Date(msg.sent_at).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}
          </span>
        </div>
      </div>

      {msg.subject && (
        <p className="px-4 text-fg text-sm font-medium">{msg.subject}</p>
      )}

      {msg.html_body ? (
        <iframe
          srcDoc={msg.html_body}
          sandbox="allow-same-origin"
          className="w-full border-t border-border"
          style={{ height: 520 }}
          title={`Email ${msg.id}`}
        />
      ) : (
        <p className="px-4 pb-4 text-fg-4 text-xs whitespace-pre-wrap leading-relaxed">{msg.body}</p>
      )}
    </div>
  );
}

interface Props {
  prospect: ProspectResponse;
  onClose: () => void;
  onUpdated: (p: ProspectResponse) => void;
}

export default function ProspectDrawer({ prospect, onClose, onUpdated }: Props) {
  const ability  = useAbility();
  const canEdit  = ability.can("update", "Prospecting");
  const canSend  = ability.can("create", "Prospecting");

  const [messages, setMessages] = useState<ProspectMessageResponse[]>([]);
  const [status, setStatus]     = useState<ProspectStatus>(prospect.status);
  const [saving, setSaving]     = useState(false);
  const [tab, setTab]           = useState<"info" | "mensajes">("info");
  const [editingInfo, setEditingInfo] = useState(false);
  const [form, setForm]         = useState<EditableFields>(() => toForm(prospect));
  const [savingInfo, setSavingInfo] = useState(false);
  const [showOutreach, setShowOutreach] = useState(false);

  useEffect(() => {
    api.prospecting.messages(prospect.id).then(setMessages).catch(() => null);
  }, [prospect.id]);

  const save = async () => {
    if (status === prospect.status) return;
    setSaving(true);
    try {
      const updated = await api.prospecting.updateProspect(prospect.id, { status });
      onUpdated(updated);
      toast.success("Estado actualizado");
    } catch {
      toast.error("Error al actualizar");
    } finally {
      setSaving(false);
    }
  };

  const startEditingInfo = () => {
    setForm(toForm(prospect));
    setEditingInfo(true);
  };

  const setField = (field: keyof EditableFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [field]: e.target.value }));

  const saveInfo = async () => {
    if (!form.company_name.trim()) {
      toast.error("El nombre de la empresa es obligatorio");
      return;
    }
    setSavingInfo(true);
    try {
      const payload: ProspectUpdateRequest = {};
      (Object.keys(form) as (keyof EditableFields)[]).forEach(k => {
        const v = form[k].trim();
        if (v) payload[k] = v;
      });
      const updated = await api.prospecting.updateProspect(prospect.id, payload);
      onUpdated(updated);
      setEditingInfo(false);
      toast.success("Información actualizada");
    } catch {
      toast.error("Error al actualizar");
    } finally {
      setSavingInfo(false);
    }
  };

  const handleOutreachSent = async () => {
    try {
      const fresh = await api.prospecting.getProspect(prospect.id);
      onUpdated(fresh);
    } catch { /* no bloquea el cierre del modal si falla el refresh */ }
    setShowOutreach(false);
  };

  return (
    <>
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="relative w-full max-w-lg bg-surface border-l border-border flex flex-col h-full overflow-hidden animate-fade-in">

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border shrink-0">
          <div className="min-w-0">
            <h2 className="text-fg font-bold text-base truncate">{prospect.company_name}</h2>
            <p className="text-fg-5 text-xs mt-0.5">{prospect.source} · {prospect.category ?? "sin categoría"}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {canSend && prospect.email && (
              <button
                onClick={() => setShowOutreach(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-accent-muted border border-accent/30 text-accent text-xs font-semibold hover:bg-accent/20 transition-colors"
              >
                <Send size={12} /> Enviar correo
              </button>
            )}
            <button onClick={onClose} className="text-fg-5 hover:text-fg transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Score bar */}
        <div className="flex items-center gap-4 px-5 py-3 bg-surface-2 border-b border-border shrink-0">
          <div className="text-center">
            <div className={`text-2xl font-bold ${
              (prospect.fit_score ?? 0) >= 80 ? "text-green-400"
              : (prospect.fit_score ?? 0) >= 60 ? "text-yellow-400"
              : "text-red-400"
            }`}>
              {prospect.fit_score ?? "—"}
            </div>
            <div className="text-fg-6 text-[10px]">ICP Score</div>
          </div>
          <div className="h-8 w-px bg-border" />
          <div className="flex-1 text-xs text-fg-4 italic">"{prospect.score_reason ?? "Sin razón"}"</div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border shrink-0">
          {(["info", "mensajes"] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors ${
                tab === t ? "text-accent border-b-2 border-accent" : "text-fg-5 hover:text-fg-3"
              }`}
            >
              {t === "info" ? "Información" : `Mensajes (${messages.length})`}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">

          {tab === "info" && (
            <>
              {canEdit && !editingInfo && (
                <button
                  onClick={startEditingInfo}
                  className="flex items-center gap-1.5 text-xs text-fg-4 hover:text-accent transition-colors"
                >
                  <Pencil size={12} /> Editar información
                </button>
              )}

              {!editingInfo && (
                <>
                  {/* Datos de contacto */}
                  <div className="space-y-2">
                    {prospect.email ? (
                      <a href={`mailto:${prospect.email}`} className="flex items-center gap-2 text-sm text-fg-3 hover:text-accent transition-colors">
                        <Mail size={14} className="text-fg-6 shrink-0" /> {prospect.email}
                      </a>
                    ) : (
                      <div className="flex items-center gap-2 text-sm text-fg-6 italic">
                        <Mail size={14} className="text-fg-6 shrink-0" /> Sin correo — edita la información para agregarlo
                      </div>
                    )}
                    {prospect.phone && (
                      <a href={`tel:${prospect.phone}`} className="flex items-center gap-2 text-sm text-fg-3 hover:text-accent transition-colors">
                        <Phone size={14} className="text-fg-6 shrink-0" /> {prospect.phone}
                      </a>
                    )}
                    {prospect.website && (
                      <a href={prospect.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-fg-3 hover:text-accent transition-colors">
                        <Globe size={14} className="text-fg-6 shrink-0" /> {prospect.website}
                      </a>
                    )}
                    {prospect.address && (
                      <div className="flex items-center gap-2 text-sm text-fg-4">
                        <MapPin size={14} className="text-fg-6 shrink-0" /> {prospect.address}
                      </div>
                    )}
                  </div>

                  <div className="h-px bg-border" />

                  {/* Detalles */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-fg-6 text-xs mb-0.5">Ciudad</p>
                      <p className="text-fg-3">{prospect.city ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-fg-6 text-xs mb-0.5">Rating Google</p>
                      <p className="text-fg-3">{prospect.rating ? `⭐ ${prospect.rating}` : "—"}</p>
                    </div>
                    <div>
                      <p className="text-fg-6 text-xs mb-0.5">Tipo de negocio</p>
                      <p className="text-fg-3 capitalize">{prospect.deal_type ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-fg-6 text-xs mb-0.5">Equipo probable</p>
                      <p className="text-fg-3">{prospect.equipment ?? "—"}</p>
                    </div>
                    {prospect.next_followup && (
                      <div className="col-span-2">
                        <p className="text-fg-6 text-xs mb-0.5">Próximo seguimiento</p>
                        <div className="flex items-center gap-1.5 text-fg-3">
                          <Calendar size={13} className="text-fg-6" />
                          {new Date(prospect.next_followup).toLocaleDateString("es-CO", { dateStyle: "long" })}
                        </div>
                      </div>
                    )}
                    <div>
                      <p className="text-fg-6 text-xs mb-0.5">Captado</p>
                      <p className="text-fg-5 text-xs">{new Date(prospect.created_at).toLocaleDateString("es-CO")}</p>
                    </div>
                    {prospect.last_contact && (
                      <div>
                        <p className="text-fg-6 text-xs mb-0.5">Último contacto</p>
                        <p className="text-fg-5 text-xs">{new Date(prospect.last_contact).toLocaleDateString("es-CO")}</p>
                      </div>
                    )}
                  </div>
                </>
              )}

              {editingInfo && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-fg-6 text-xs">Empresa <span className="text-red-400">*</span></label>
                    <input className="input-dark" value={form.company_name} onChange={setField("company_name")} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-fg-6 text-xs">Correo</label>
                      <input className="input-dark" type="email" value={form.email} onChange={setField("email")} placeholder="correo@empresa.com" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-fg-6 text-xs">Teléfono</label>
                      <input className="input-dark" value={form.phone} onChange={setField("phone")} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-fg-6 text-xs">Persona de contacto</label>
                      <input className="input-dark" value={form.contact_name} onChange={setField("contact_name")} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-fg-6 text-xs">Cargo</label>
                      <input className="input-dark" value={form.position} onChange={setField("position")} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-fg-6 text-xs">Ciudad</label>
                      <input className="input-dark" value={form.city} onChange={setField("city")} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-fg-6 text-xs">Categoría</label>
                      <input className="input-dark" value={form.category} onChange={setField("category")} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-fg-6 text-xs">Tipo de negocio</label>
                      <select className="input-dark" value={form.deal_type} onChange={setField("deal_type")}>
                        <option value="">Sin definir</option>
                        <option value="venta">Venta</option>
                        <option value="alquiler">Alquiler</option>
                        <option value="ambos">Ambos</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-fg-6 text-xs">Equipo probable</label>
                      <input className="input-dark" value={form.equipment} onChange={setField("equipment")} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-fg-6 text-xs">Sitio web</label>
                    <input className="input-dark" value={form.website} onChange={setField("website")} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-fg-6 text-xs">Dirección</label>
                    <input className="input-dark" value={form.address} onChange={setField("address")} />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={saveInfo}
                      disabled={savingInfo}
                      className="flex-1 py-2 bg-accent-muted border border-accent/30 text-accent text-sm font-semibold hover:bg-accent/20 disabled:opacity-50 transition-colors"
                    >
                      {savingInfo ? "Guardando..." : "Guardar cambios"}
                    </button>
                    <button
                      onClick={() => setEditingInfo(false)}
                      disabled={savingInfo}
                      className="px-4 py-2 text-fg-4 text-sm border border-border hover:border-border-light transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              <div className="h-px bg-border" />

              {/* Cambiar estado */}
              {canEdit && (
                <div className="space-y-2">
                  <p className="text-fg-5 text-xs font-semibold uppercase tracking-wider">Estado del pipeline</p>
                  <div className="relative">
                    <select
                      value={status}
                      onChange={e => setStatus(e.target.value as ProspectStatus)}
                      className="w-full appearance-none bg-surface-3 border border-border text-fg text-sm px-3 py-2.5 pr-8 outline-none focus:border-accent"
                    >
                      {STATUS_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-5 pointer-events-none" />
                  </div>
                  {status !== prospect.status && (
                    <button
                      onClick={save}
                      disabled={saving}
                      className="w-full py-2 bg-accent-muted border border-accent/30 text-accent text-sm font-semibold hover:bg-accent/20 disabled:opacity-50 transition-colors"
                    >
                      {saving ? "Guardando..." : "Guardar cambio"}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {tab === "mensajes" && (
            <div className="space-y-3">
              {messages.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-10 text-fg-5">
                  <MessageSquare size={24} className="text-fg-6" />
                  <p className="text-sm">Sin mensajes enviados</p>
                </div>
              )}
              {messages.map(msg => (
                <MessageCard key={msg.id} msg={msg} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>

    {showOutreach && (
      <OutreachComposerModal
        prospectIds={[prospect.id]}
        onClose={() => setShowOutreach(false)}
        onSent={handleOutreachSent}
      />
    )}
    </>
  );
}
