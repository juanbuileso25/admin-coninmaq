import { useEffect, useState } from "react";
import {
  X, Phone, Mail, Building2, Briefcase, FileText,
  Download, ExternalLink, Plus, Loader2, CheckCircle2,
  Globe, Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  type BotLeadResponse,
  type LeadChannelResponse,
  type LeadTypeHistoryResponse,
  type PipelineStage,
  PIPELINE_STAGES,
  PIPELINE_STAGE_LABELS,
  LEAD_TYPE_LABELS,
} from "../../services/api";
import NuevaCotizacionDrawer from "./NuevaCotizacionDrawer";
import Select from "../ui/Select";
import TraceabilityTab from "../traceability/TraceabilityTab";
import { useAuth } from "../../hooks/useAuth";

const CLIENT_ROLE_OPTIONS = [
  { value: "dueño",   label: "Dueño" },
  { value: "gerente", label: "Gerente" },
  { value: "otro",    label: "Otro" },
];

const COP = (n: number) => `$${n.toLocaleString("es-CO")}`;

const STAGE_COLORS: Record<PipelineStage, string> = {
  interesado:           "bg-slate-500/15 text-slate-300 border-slate-500/30",
  contactado:           "bg-blue-500/15 text-blue-300 border-blue-500/30",
  calificado:           "bg-violet-500/15 text-violet-300 border-violet-500/30",
  cotizacion_propuesta: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  cerrado:              "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  perdido:              "bg-red-500/15 text-red-300 border-red-500/30",
  referido:             "bg-pink-500/15 text-pink-300 border-pink-500/30",
};

const TIER_COLORS: Record<string, string> = {
  a:      "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  b:      "bg-blue-500/15 text-blue-400 border-blue-500/30",
  no_fit: "bg-surface-4 text-fg-6 border-border",
};

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3">
      <span className="text-fg-5 text-xs w-28 shrink-0 mt-0.5">{label}</span>
      <span className="text-fg text-xs flex-1">{value}</span>
    </div>
  );
}

function EditRow({ label, value, onChange, placeholder, type = "text" }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-fg-5 text-xs w-28 shrink-0">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="flex-1 bg-surface-3 border border-border text-fg-2 text-xs px-2.5 py-1.5 outline-none focus:border-accent placeholder:text-fg-6"
      />
    </div>
  );
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-fg-4 text-[10px] font-semibold uppercase tracking-wider">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

interface Props {
  lead: BotLeadResponse | null;
  onClose: () => void;
  onStageChanged: () => void;
}

export default function LeadDetailDrawer({ lead, onClose, onStageChanged }: Props) {
  const { user } = useAuth();
  const currentUserId = user?.id ?? null;
  const [stageChanging, setSC]        = useState(false);
  const [selectedStage, setSelStage]  = useState<PipelineStage | "">("");
  const [note, setNote]               = useState("");
  const [quotationDrawer, setQD]      = useState(false);

  // Calificación manual
  const [qualifying, setQualifying]       = useState(false);
  const [qNumMachines, setQNumMachines]   = useState("");
  const [qRole, setQRole]                 = useState("");
  const [editingScore, setEditingScore]   = useState(false);

  // Canales
  const [channels, setChannels]           = useState<LeadChannelResponse[]>([]);
  const [savingChannel, setSavingChannel] = useState(false);

  useEffect(() => {
    api.leadChannels.list(true).then(setChannels).catch(() => {});
  }, []);

  // Historial de vertical (lead_type)
  const [typeHistory, setTypeHistory]         = useState<LeadTypeHistoryResponse[]>([]);
  const [loadingTypeHistory, setLoadingTypeH] = useState(false);

  useEffect(() => {
    if (!lead) { setTypeHistory([]); return; }
    setLoadingTypeH(true);
    api.bot.leadTypeHistory(lead.id)
      .then(setTypeHistory)
      .catch(() => setTypeHistory([]))
      .finally(() => setLoadingTypeH(false));
  }, [lead?.id]);

  // Edición de valor de cierre
  const [closeValueInput, setCloseValueInput] = useState("");
  const [closeIsUsed, setCloseIsUsed]         = useState(false);
  const [savingClose, setSavingClose]         = useState(false);

  // Edición de información de contacto
  const [editingInfo, setEditingInfo]   = useState(false);
  const [savingInfo, setSavingInfo]     = useState(false);
  const [infoName, setInfoName]         = useState("");
  const [infoEmail, setInfoEmail]       = useState("");
  const [infoPhone, setInfoPhone]       = useState("");
  const [infoCompany, setInfoCompany]   = useState("");
  const [infoIndustry, setInfoIndustry] = useState("");

  const open = !!lead;

  useEffect(() => {
    if (!lead) {
      setSelStage(""); setNote("");
      setQNumMachines(""); setQRole(""); setEditingScore(false);
      setCloseValueInput(""); setCloseIsUsed(false);
      setEditingInfo(false);
      return;
    }
    setSelStage(lead.pipeline_stage);
    setQNumMachines(lead.num_machines != null ? String(lead.num_machines) : "");
    setQRole(lead.role ?? "");
    setEditingScore(false);
    setCloseValueInput(lead.close_value != null ? Number(lead.close_value).toLocaleString("es-CO") : "");
    setCloseIsUsed(!!lead.close_is_used);
    // No resetear editingInfo al refrescar (si estaba editando y guardo, se cierra solo
    // por handleSaveInfo). Si cambia el lead_id reseteamos.
    setInfoName(lead.name ?? "");
    setInfoEmail(lead.email ?? "");
    setInfoPhone(lead.phone_number ?? "");
    setInfoCompany(lead.company ?? "");
    setInfoIndustry(lead.industry ?? "");
  }, [lead?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSaveInfo = async () => {
    if (!lead) return;
    setSavingInfo(true);
    try {
      await api.bot.patchLeadInfo(lead.id, {
        name:          infoName.trim() || null,
        email:         infoEmail.trim() || null,
        phone_number:  infoPhone.trim() || null,
        company:       infoCompany.trim() || null,
        industry:      infoIndustry.trim() || null,
      });
      toast.success("Información actualizada");
      setEditingInfo(false);
      onStageChanged();
    } catch (e: unknown) {
      const err = e as { detail?: string };
      toast.error(err.detail ?? "No se pudo guardar la información");
    } finally {
      setSavingInfo(false);
    }
  };

  const handleCancelInfo = () => {
    if (!lead) return;
    setInfoName(lead.name ?? "");
    setInfoEmail(lead.email ?? "");
    setInfoPhone(lead.phone_number ?? "");
    setInfoCompany(lead.company ?? "");
    setInfoIndustry(lead.industry ?? "");
    setEditingInfo(false);
  };

  if (!open) return null;

  const handleStageChange = async () => {
    if (!selectedStage || selectedStage === lead.pipeline_stage) return;
    setSC(true);
    try {
      await api.bot.patchLeadStage(lead.id, {
        stage: selectedStage,
        note: note.trim() || undefined,
      });
      toast.success(`Etapa actualizada a "${PIPELINE_STAGE_LABELS[selectedStage]}"`);
      setNote("");
      onStageChanged();
    } catch {
      toast.error("No se pudo actualizar la etapa");
    } finally {
      setSC(false);
    }
  };

  const tier = lead.score?.tier_final;
  const quotations = lead.latest_quotation ? [lead.latest_quotation] : [];
  const stageChanged = selectedStage !== lead.pipeline_stage;
  const qualifyReady = qNumMachines !== "" && qRole.trim() !== "";

  const handleCloseValueChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, "");
    setCloseValueInput(digits ? Number(digits).toLocaleString("es-CO") : "");
  };

  const handleSaveCloseValue = async () => {
    if (!lead) return;
    const value = parseFloat(closeValueInput.replace(/\./g, "").replace(",", "."));
    if (!value || value <= 0) return;
    setSavingClose(true);
    try {
      await api.bot.patchLeadStage(lead.id, {
        stage: "cerrado",
        close_result: lead.close_result ?? "ganado",
        close_value: value,
        close_is_used: closeIsUsed,
      });
      toast.success("Valor de cierre actualizado");
      onStageChanged();
    } catch {
      toast.error("No se pudo guardar el valor");
    } finally {
      setSavingClose(false);
    }
  };

  const handleChangeChannel = async (channelIdStr: string) => {
    if (!lead) return;
    const channel_id = channelIdStr === "" ? null : parseInt(channelIdStr, 10);
    setSavingChannel(true);
    try {
      await api.bot.updateLeadChannel(lead.id, channel_id);
      toast.success("Canal actualizado");
      onStageChanged();
    } catch (e: any) {
      toast.error(e?.detail ?? "No se pudo actualizar el canal");
    } finally {
      setSavingChannel(false);
    }
  };

  const handleQualify = async () => {
    if (!qualifyReady || !lead) return;
    setQualifying(true);
    try {
      await api.bot.qualifyLead(lead.id, {
        num_machines: parseInt(qNumMachines, 10),
        role:         qRole.trim(),
      });
      toast.success(lead.score ? "Lead recalificado" : "Lead calificado");
      setEditingScore(false);
      onStageChanged();
    } catch {
      toast.error("No se pudo calificar el lead");
    } finally {
      setQualifying(false);
    }
  };

  return (
    <>
      <NuevaCotizacionDrawer
        open={quotationDrawer}
        onClose={() => setQD(false)}
        onCreated={() => { setQD(false); onStageChanged(); }}
        prefill={{
          lead_id:   lead.id,
          session_id: lead.session_id,
          name:      lead.name ?? undefined,
          email:     lead.email ?? undefined,
          company:   lead.company ?? undefined,
          tax_id:    lead.rut_nit ?? undefined,
          address:   lead.rut_direccion ?? undefined,
          num_units: lead.num_units ?? undefined,
          num_machines: lead.num_machines,
          role:         lead.role,
          score:        lead.score,
        }}
      />

      <div className="fixed inset-0 z-50 flex justify-end">
        <div className="absolute inset-0 bg-black/50" onClick={onClose} />

        <div className="relative z-10 w-full max-w-lg bg-surface-2 border-l border-border flex flex-col h-full overflow-hidden shadow-2xl">

          {/* Header */}
          <div className="flex items-start justify-between px-6 py-4 border-b border-border shrink-0">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-fg font-semibold text-base">
                  {lead.name ?? <span className="text-fg-5 italic">Sin nombre</span>}
                </h2>
                {tier && (
                  <span className={`px-1.5 py-0.5 text-[10px] font-bold border rounded-sm ${TIER_COLORS[tier] ?? TIER_COLORS.no_fit}`}>
                    Tier {tier === "no_fit" ? "N/F" : tier.toUpperCase()}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                {lead.lead_source === "whatsapp_bot" ? (
                  <span title={`WhatsApp · ${lead.phone_number}`} className="text-green-400">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                      <path d="M12 0C5.373 0 0 5.373 0 12c0 2.126.556 4.111 1.513 5.835L.053 23.447a.75.75 0 0 0 .922.92l5.65-1.46A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.854 0-3.6-.5-5.1-1.37l-.364-.214-3.777.977.998-3.692-.235-.38A9.943 9.943 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
                    </svg>
                  </span>
                ) : (
                  <span title="Creado desde el admin" className="text-blue-400">
                    <Globe size={15} />
                  </span>
                )}
                <span className={`px-2 py-0.5 text-[11px] font-medium border rounded-sm ${STAGE_COLORS[lead.pipeline_stage]}`}>
                  {PIPELINE_STAGE_LABELS[lead.pipeline_stage]}
                </span>
              </div>
            </div>
            <button onClick={onClose} className="text-fg-5 hover:text-fg transition-colors p-1 ml-3 shrink-0">
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">

            {/* ── Canal de origen ─────────────────────────────────────────── */}
            <Section title="Canal de origen">
              <div className="flex items-center gap-2">
                {lead.channel_color && (
                  <span className="inline-block w-3 h-3 shrink-0" style={{ background: lead.channel_color }} />
                )}
                <div className="flex-1">
                  <Select
                    value={lead.channel_id != null ? String(lead.channel_id) : ""}
                    onChange={handleChangeChannel}
                    options={channels.map(c => ({ value: String(c.id), label: c.label }))}
                    placeholder="— Sin canal —"
                    disabled={savingChannel}
                    clearable
                    compact
                  />
                </div>
                {savingChannel && <Loader2 size={14} className="animate-spin text-accent" />}
              </div>
              {!lead.channel_id && (
                <p className="text-amber-300/80 text-[11px] mt-2">
                  Este lead no tiene canal asignado. Elegí uno para que aparezca en las métricas.
                </p>
              )}
              {lead.assigned_advisor_name && (
                <div className="mt-2">
                  <InfoRow label="Asesor asignado" value={lead.assigned_advisor_name} />
                </div>
              )}
            </Section>

            {/* ── Vertical ─────────────────────────────────────────────────── */}
            <Section title="Vertical">
              <div className="flex items-center gap-2">
                <span className="px-2 py-1 text-xs font-medium bg-accent/15 text-accent border border-accent/30 rounded-sm">
                  {LEAD_TYPE_LABELS[lead.lead_type] ?? lead.lead_type}
                </span>
                {loadingTypeHistory && <Loader2 size={12} className="animate-spin text-accent" />}
              </div>
              {typeHistory.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <p className="text-fg-5 text-[10px] uppercase tracking-wider mb-1">Historial</p>
                  {typeHistory.map(h => (
                    <div key={h.id} className="flex items-center gap-2 text-[11px] text-fg-4">
                      <span className="text-fg-6 shrink-0">
                        {new Date(h.created_at).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" })}
                      </span>
                      <span>
                        {h.from_type ? `${LEAD_TYPE_LABELS[h.from_type] ?? h.from_type} → ` : ""}
                        {LEAD_TYPE_LABELS[h.to_type] ?? h.to_type}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            {/* ── Gestión de etapa ────────────────────────────────────────── */}
            <Section title="Mover a otra etapa">
              <div className="space-y-3">
                <div>
                  <label className="text-fg-5 text-xs mb-1.5 block">Nueva etapa</label>
                  <Select
                    value={selectedStage || ""}
                    onChange={v => setSelStage(v as PipelineStage)}
                    options={PIPELINE_STAGES.map(s => ({ value: s, label: PIPELINE_STAGE_LABELS[s] }))}
                    placeholder="— Elegí una etapa —"
                  />
                  <p className="text-fg-6 text-[10px] mt-1">
                    Etapa actual: <span className="text-fg-4">{PIPELINE_STAGE_LABELS[lead.pipeline_stage]}</span>
                  </p>
                </div>

                {stageChanged && (
                  <>
                    <div>
                      <label className="text-fg-5 text-xs mb-1.5 block">Nota del cambio (opcional)</label>
                      <textarea
                        rows={2}
                        className="w-full bg-surface-3 border border-border text-fg text-sm px-3 py-2.5 placeholder:text-fg-6 outline-none focus:border-accent resize-none"
                        placeholder="Ej: Cliente solicitó revisión de precio..."
                        value={note}
                        onChange={e => setNote(e.target.value)}
                      />
                      <p className="text-fg-6 text-[10px] mt-1">
                        Se guarda en el historial del lead junto con el cambio de etapa.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={stageChanging}
                      onClick={handleStageChange}
                      className="w-full py-2.5 bg-accent text-black text-sm font-semibold hover:bg-accent/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                    >
                      {stageChanging ? <><Loader2 size={14} className="animate-spin" /> Guardando...</> : <>Guardar cambio de etapa</>}
                    </button>
                  </>
                )}
              </div>
            </Section>

            {/* ── Valor de cierre (solo cuando está cerrado) ───────────────── */}
            {lead.pipeline_stage === "cerrado" && (
              <Section title="Valor de cierre">
                <div className="space-y-3">
                  {lead.close_value == null && (
                    <div className="text-amber-300 text-xs bg-amber-950/30 border border-amber-900/40 px-3 py-2">
                      ⚠ Este lead fue cerrado sin registrar el valor de venta. La métrica está usando el valor de la cotización como fallback. Actualízalo aquí para reflejar el precio real.
                    </div>
                  )}
                  <div>
                    <label className="text-fg-5 text-xs mb-1.5 block">Valor de venta (COP)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={closeValueInput}
                      onChange={e => handleCloseValueChange(e.target.value)}
                      placeholder="0"
                      className="w-full bg-surface-3 border border-border text-fg text-sm px-3 py-2.5 outline-none focus:border-accent placeholder:text-fg-6"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-fg-3 cursor-pointer select-none bg-surface-3 border border-border px-3 py-2 hover:border-border-light transition-colors">
                    <input
                      type="checkbox"
                      checked={closeIsUsed}
                      onChange={e => setCloseIsUsed(e.target.checked)}
                      className="accent-accent"
                    />
                    <span>Máquina <strong>usada</strong> (no nueva)</span>
                  </label>
                  <button
                    type="button"
                    disabled={savingClose || !closeValueInput}
                    onClick={handleSaveCloseValue}
                    className="w-full py-2.5 bg-emerald-500 text-black text-sm font-semibold hover:bg-emerald-600 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {savingClose ? <><Loader2 size={14} className="animate-spin" /> Guardando...</> : <>Guardar valor de cierre</>}
                  </button>
                </div>
              </Section>
            )}

            {/* ── Información de contacto ──────────────────────────────────── */}
            <Section
              title="Información de contacto"
              action={!editingInfo ? (
                <button
                  type="button"
                  onClick={() => setEditingInfo(true)}
                  className="text-accent hover:text-accent-light text-[11px] font-medium"
                >
                  Editar
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancelInfo}
                    disabled={savingInfo}
                    className="text-fg-5 hover:text-fg-2 text-[11px] font-medium disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveInfo}
                    disabled={savingInfo}
                    className="bg-accent hover:bg-accent-light text-zinc-900 text-[11px] font-semibold px-2 py-1 transition-colors disabled:opacity-50"
                  >
                    {savingInfo ? "Guardando..." : "Guardar"}
                  </button>
                </div>
              )}
            >
              {editingInfo ? (
                <div className="space-y-2">
                  <EditRow label="Nombre" value={infoName} onChange={setInfoName} placeholder="Nombre completo" />
                  <EditRow label="Email" value={infoEmail} onChange={setInfoEmail} placeholder="correo@dominio.com" type="email" />
                  <EditRow label="Teléfono" value={infoPhone} onChange={setInfoPhone} placeholder="+57 300 000 0000" />
                  <EditRow label="Empresa" value={infoCompany} onChange={setInfoCompany} placeholder="Nombre de la empresa" />
                  <EditRow label="Industria" value={infoIndustry} onChange={setInfoIndustry} placeholder="Construcción, Minería..." />
                </div>
              ) : (
                <div className="space-y-2">
                  <InfoRow label="Nombre" value={lead.name} />
                  <InfoRow label="Email" value={
                    lead.email ? (
                      <a href={`mailto:${lead.email}`} className="text-accent hover:underline flex items-center gap-1">
                        <Mail size={11} />{lead.email}
                      </a>
                    ) : null
                  } />
                  <InfoRow label="Teléfono" value={
                    lead.phone_number ? (
                      <span className="flex items-center gap-1"><Phone size={11} />{lead.phone_number}</span>
                    ) : null
                  } />
                  <InfoRow label="Empresa" value={
                    lead.company ? (
                      <span className="flex items-center gap-1"><Building2 size={11} />{lead.company}</span>
                    ) : null
                  } />
                  <InfoRow label="Industria" value={lead.industry} />
                </div>
              )}
            </Section>

            {/* ── Interés comercial ────────────────────────────────────────── */}
            {(lead.equipment_interest || lead.budget_text || lead.timeline || lead.num_units
              || lead.city || lead.client_type || lead.num_machines != null || lead.role || lead.payment_method) && (
              <Section title="Interés comercial">
                <div className="space-y-2">
                  <InfoRow label="Ciudad" value={lead.city} />
                  <InfoRow label="Tipo de cliente" value={lead.client_type} />
                  <InfoRow label="Equipo de interés" value={
                    lead.equipment_interest ? (
                      <span className="flex items-center gap-1"><Briefcase size={11} />{lead.equipment_interest}</span>
                    ) : null
                  } />
                  <InfoRow label="Unidades solicitadas" value={
                    lead.num_units != null ? (
                      <span className="font-semibold text-accent">{lead.num_units} {lead.num_units === 1 ? "unidad" : "unidades"}</span>
                    ) : null
                  } />
                  <InfoRow label="Presupuesto" value={
                    lead.budget_value > 0
                      ? COP(lead.budget_value)
                      : lead.budget_text ?? null
                  } />
                  <InfoRow label="Timeline" value={lead.timeline} />
                  <InfoRow label="Máquinas en su flota" value={lead.num_machines != null ? String(lead.num_machines) : null} />
                  <InfoRow label="Rol del contacto" value={lead.role} />
                  <InfoRow label="Medio de pago" value={lead.payment_method} />
                </div>
              </Section>
            )}

            {/* ── Datos RUT ────────────────────────────────────────────────── */}
            {lead.rut_received && (
              <Section title="Datos RUT / NIT">
                <div className="space-y-2">
                  <InfoRow label="NIT" value={lead.rut_nit} />
                  <InfoRow label="Razón social" value={lead.rut_razon_social} />
                  <InfoRow label="Dirección" value={lead.rut_direccion} />
                  <InfoRow label="Representante" value={lead.rut_representante} />
                  {lead.rut_file_url && (
                    <div className="flex items-center justify-between py-1">
                      <span className="text-fg-4 text-xs">Documento RUT</span>
                      <a
                        href={lead.rut_file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-500 hover:text-blue-400 underline"
                      >
                        Ver documento
                      </a>
                    </div>
                  )}
                </div>
              </Section>
            )}

            {/* ── Scoring ICP ──────────────────────────────────────────────── */}
            {lead.score ? (
              <Section
                title="Calificación ICP"
                action={
                  <button
                    type="button"
                    onClick={() => setEditingScore(v => !v)}
                    className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-accent border border-accent hover:bg-accent hover:text-black px-2.5 py-1 transition-colors"
                  >
                    <Sparkles size={11} /> {editingScore ? "Cancelar" : "Recalificar"}
                  </button>
                }
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between bg-surface-3 border border-border px-3 py-2">
                    <span className="text-fg-4 text-xs">Puntuación</span>
                    <div className="flex items-center gap-2">
                      <span className="text-fg text-sm font-semibold">{lead.score.final_score.toFixed(1)} pts</span>
                      <span className={`px-2 py-0.5 text-[11px] font-bold border rounded-sm ${TIER_COLORS[lead.score.tier_final] ?? TIER_COLORS.no_fit}`}>
                        {lead.score.tier_final === "no_fit" ? "No fit" : `Tier ${lead.score.tier_final.toUpperCase()}`}
                      </span>
                    </div>
                  </div>
                  {Object.entries(lead.score.detail).slice(0, 5).map(([key, det]) => (
                    <div key={key} className="flex items-center justify-between text-xs text-fg-5">
                      <span>{det.display_name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-fg-6 text-[11px]">{det.captured_value ?? "—"}</span>
                        <span className={`font-medium ${det.points > 0 ? "text-emerald-400" : det.points < 0 ? "text-red-400" : "text-fg-6"}`}>
                          {det.points > 0 ? `+${det.points}` : det.points}
                        </span>
                      </div>
                    </div>
                  ))}

                  {editingScore && (
                    <div className="mt-3 pt-3 border-t border-border space-y-3">
                      <p className="text-fg-5 text-[11px]">Ajusta los datos y vuelve a calcular el score.</p>
                      <div>
                        <label className="block text-[11px] font-medium text-fg-4 mb-1">Máquinas en su flota</label>
                        <input
                          type="number" min="0"
                          value={qNumMachines}
                          onChange={e => setQNumMachines(e.target.value)}
                          placeholder="Ej: 3"
                          className="w-full bg-surface-3 border border-border text-fg px-3 py-2 text-xs placeholder:text-fg-6 outline-none focus:border-accent"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-fg-4 mb-1">Rol del contacto</label>
                        <Select
                          value={qRole}
                          onChange={setQRole}
                          placeholder="Seleccionar..."
                          options={CLIENT_ROLE_OPTIONS}
                          clearable
                          compact
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleQualify}
                        disabled={!qualifyReady || qualifying}
                        className="w-full px-3 py-2 bg-accent text-black text-xs font-semibold hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                      >
                        {qualifying && <Loader2 size={12} className="animate-spin" />}
                        {qualifying ? "Calculando..." : "Recalcular score"}
                      </button>
                    </div>
                  )}
                </div>
              </Section>
            ) : (
              <Section title="Calificación ICP">
                <div className="border border-amber-500/30 bg-amber-500/5 px-3 py-3">
                  <p className="text-amber-300 text-xs font-medium mb-0.5">Lead sin calificar</p>
                  <p className="text-fg-5 text-[11px] leading-relaxed">
                    Completa los datos para calcular el tier automáticamente.
                  </p>
                </div>
                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-fg-4 mb-1">Máquinas en su flota</label>
                    <input
                      type="number"
                      min="0"
                      value={qNumMachines}
                      onChange={e => setQNumMachines(e.target.value)}
                      placeholder="Ej: 3"
                      className="w-full bg-surface-3 border border-border text-fg px-3 py-2 text-xs placeholder:text-fg-6 outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-4 mb-1">Rol del contacto</label>
                    <Select
                      value={qRole}
                      onChange={setQRole}
                      placeholder="Seleccionar..."
                      options={CLIENT_ROLE_OPTIONS}
                      clearable
                      compact
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleQualify}
                    disabled={!qualifyReady || qualifying}
                    className="w-full px-3 py-2 bg-accent text-black text-xs font-semibold hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                  >
                    {qualifying && <Loader2 size={12} className="animate-spin" />}
                    {qualifying ? "Calificando..." : "Calificar lead"}
                  </button>
                </div>
              </Section>
            )}

            {/* ── Cotizaciones ─────────────────────────────────────────────── */}
            <Section title="Cotizaciones">
              {quotations.length === 0 ? (
                <div className="border border-dashed border-border px-4 py-5 text-center text-fg-5 text-xs">
                  Sin cotizaciones aún
                </div>
              ) : (
                <div className="space-y-2">
                  {quotations.map(q => {
                    const isUsd = q.currency === "USD" && !!q.exchange_rate_applied && q.exchange_rate_applied > 0;
                    const trm = q.exchange_rate_applied || 1;
                    return (
                    <div key={q.quotation_number} className="bg-surface-3 border border-border px-3 py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs text-accent">{q.quotation_number}</p>
                        {isUsd ? (
                          <>
                            <p className="text-fg text-sm font-semibold mt-0.5">
                              ${(q.total / trm).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              <span className="ml-1 text-[10px] text-fg-6 font-normal">USD</span>
                            </p>
                            <p className="text-fg-3 text-xs font-semibold mt-1 inline-flex items-center gap-1 bg-accent/10 border border-accent/30 px-2 py-0.5">
                              <span className="text-fg-6 text-[10px] font-normal uppercase tracking-wider">Equivalente</span>
                              <span>{COP(q.total)}</span>
                            </p>
                          </>
                        ) : (
                          <p className="text-fg text-sm font-semibold mt-0.5">{COP(q.total)}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {q.email_sent && (
                          <span className="text-emerald-400 flex items-center gap-1 text-xs">
                            <CheckCircle2 size={11} /> Email
                          </span>
                        )}
                        {q.pdf_url && (
                          <a href={q.pdf_url} target="_blank" rel="noopener noreferrer"
                            className="text-fg-5 hover:text-fg transition-colors" title="Descargar PDF">
                            <Download size={14} />
                          </a>
                        )}
                        {q.page_url && (
                          <a href={q.page_url} target="_blank" rel="noopener noreferrer"
                            className="text-fg-5 hover:text-accent transition-colors" title="Ver cotización">
                            <ExternalLink size={14} />
                          </a>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setQD(true)}
                className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2.5 border border-dashed border-accent/40 text-accent text-sm hover:bg-accent/5 transition-colors"
              >
                <Plus size={14} /> Nueva cotización para este lead
              </button>
            </Section>

            {/* ── Historial + Notas + Próxima acción ────────────────────────── */}
            <Section title="Trazabilidad">
              <TraceabilityTab
                entityType="bot_lead"
                entityId={lead.id}
                currentUserId={currentUserId}
                onChanged={onStageChanged}
              />
            </Section>

            {/* ── Sesión del bot ───────────────────────────────────────────── */}
            {lead.lead_source === "whatsapp_bot" && (
              <Section title="Sesión bot">
                <div className="space-y-2">
                  <InfoRow label="ID sesión" value={
                    <span className="font-mono text-[11px] text-fg-5 break-all">{lead.session_id}</span>
                  } />
                  <InfoRow label="Creado" value={
                    new Date(lead.created_at).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })
                  } />
                </div>
                <a
                  href={`/agente/sesiones/${lead.session_id}`}
                  className="mt-3 flex items-center gap-1.5 text-xs text-accent hover:text-accent/80 transition-colors"
                >
                  <ExternalLink size={12} /> Ver conversación completa
                </a>
              </Section>
            )}

          </div>

          {/* Footer */}
          <div className="shrink-0 px-6 py-4 border-t border-border flex gap-3">
            <button
              type="button"
              onClick={() => setQD(true)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-accent text-black text-sm font-semibold hover:bg-accent/90 transition-colors"
            >
              <FileText size={14} /> Cotizar
            </button>
            <button onClick={onClose}
              className="px-4 py-2.5 border border-border text-fg-4 text-sm hover:bg-surface-3 transition-colors">
              Cerrar
            </button>
          </div>

        </div>
      </div>
    </>
  );
}
