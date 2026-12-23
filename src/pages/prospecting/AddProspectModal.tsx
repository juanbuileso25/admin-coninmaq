import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { api, type ProspectCreateRequest, type ProspectResponse } from "../../services/api";
import Select from "../../components/ui/Select";

const DEAL_TYPE_OPTIONS = [
  { value: "", label: "Sin definir" },
  { value: "venta", label: "Venta" },
  { value: "alquiler", label: "Alquiler" },
  { value: "ambos", label: "Ambos" },
];

interface Props {
  onClose: () => void;
  onCreated: (p: ProspectResponse) => void;
}

const initial: ProspectCreateRequest = {
  company_name: "", contact_name: "", position: "", email: "", phone: "",
  city: "", category: "", deal_type: "", equipment: "", website: "",
};

export default function AddProspectModal({ onClose, onCreated }: Props) {
  const [form, setForm]       = useState<ProspectCreateRequest>(initial);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState("");

  const set = (field: keyof ProspectCreateRequest) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.company_name.trim()) {
      setError("El nombre de la empresa es obligatorio");
      return;
    }
    setSaving(true);
    try {
      const payload: ProspectCreateRequest = { company_name: form.company_name.trim() };
      for (const [k, v] of Object.entries(form)) {
        if (k === "company_name") continue;
        if (typeof v === "string" && v.trim()) (payload as Record<string, string>)[k] = v.trim();
      }
      const created = await api.prospecting.createProspect(payload);
      onCreated(created);
    } catch (err: unknown) {
      setError((err as { detail?: string }).detail ?? "Ocurrió un error. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-surface-2 border border-border w-full max-w-lg shadow-card animate-fade-up">
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-accent to-transparent" />
        <div className="p-6">
          <h2 className="text-fg text-base font-semibold mb-1">Agregar empresa</h2>
          <p className="text-fg-5 text-xs mb-5">
            Para una empresa que tú ya identificaste, sin esperar al scraping automático.
          </p>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">
                Empresa <span className="text-red-400">*</span>
              </label>
              <input className="input-dark" value={form.company_name} onChange={set("company_name")} placeholder="Nombre de la empresa" autoFocus />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Correo</label>
                <input className="input-dark" type="email" value={form.email} onChange={set("email")} placeholder="correo@empresa.com" />
              </div>
              <div className="space-y-1.5">
                <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Teléfono</label>
                <input className="input-dark" value={form.phone} onChange={set("phone")} placeholder="300 123 4567" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Persona de contacto</label>
                <input className="input-dark" value={form.contact_name} onChange={set("contact_name")} placeholder="Opcional" />
              </div>
              <div className="space-y-1.5">
                <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Cargo</label>
                <input className="input-dark" value={form.position} onChange={set("position")} placeholder="Opcional" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Ciudad</label>
                <input className="input-dark" value={form.city} onChange={set("city")} placeholder="Medellín" />
              </div>
              <div className="space-y-1.5">
                <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Categoría</label>
                <input className="input-dark" value={form.category} onChange={set("category")} placeholder="Empresa constructora" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Tipo de negocio</label>
                <Select
                  value={form.deal_type ?? ""}
                  onChange={v => setForm(f => ({ ...f, deal_type: v }))}
                  options={DEAL_TYPE_OPTIONS}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Equipo probable</label>
                <input className="input-dark" value={form.equipment} onChange={set("equipment")} placeholder="Excavadoras" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-fg-4 text-xs font-medium uppercase tracking-wider">Sitio web</label>
              <input className="input-dark" value={form.website} onChange={set("website")} placeholder="https://..." />
            </div>

            <p className="text-fg-6 text-[11px]">
              Mientras más completos los datos (ciudad, categoría, tipo de negocio, equipo), mejor el correo que redacta la IA.
            </p>

            {error && (
              <div className="flex items-start gap-2.5 bg-red-950/40 border border-red-800/40 px-3 py-2.5">
                <AlertCircle size={13} className="text-red-400 mt-0.5 flex-shrink-0" />
                <p className="text-red-400 text-xs">{error}</p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={onClose}
                className="px-4 py-2 text-xs text-fg-4 border border-border hover:border-border-light transition-all">
                Cancelar
              </button>
              <button type="submit" disabled={saving}
                className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent-light text-zinc-900
                           font-semibold text-xs uppercase tracking-wider transition-all hover:shadow-glow disabled:opacity-60">
                {saving && <Loader2 size={13} className="animate-spin" />}
                Agregar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
