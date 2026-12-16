import { useState } from "react";
import { X, Send, Loader2 } from "lucide-react";
import { api } from "../../services/api";
import { toast } from "sonner";

function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-[10px] uppercase tracking-wider text-fg-5 font-medium mb-1">{children}</label>;
}

interface Props {
  machineId: string;
  machineTitle: string;
  onClose: () => void;
  onSent: () => void;
}

export default function LifeSheetSendModal({ machineId, machineTitle, onClose, onSent }: Props) {
  const defaultSubject = `Hoja de vida · ${machineTitle} — CONINMAQ`;
  const defaultNote = `Estimados,\n\nAdjunto encontrarán la hoja de vida (historial de mantenimientos) de ${machineTitle}.\n\nCordialmente,\nCONINMAQ S.A.S.`;

  const [emails, setEmails] = useState("");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(defaultSubject);
  const [note, setNote] = useState(defaultNote);
  const [sending, setSending] = useState(false);

  async function handleSend() {
    const list = emails.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
    if (list.length === 0) { toast.error("Ingresa al menos un destinatario"); return; }
    const ccList = cc.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
    setSending(true);
    try {
      await api.rental.sendLifeSheet(machineId, {
        recipient_emails: list,
        cc_emails: ccList,
        subject: subject.trim() || null,
        note: note.trim() || null,
      });
      toast.success("Hoja de vida enviada");
      onSent();
    } catch (e: any) {
      toast.error(e?.detail ?? "Error al enviar");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-surface-2 border border-border w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="text-fg font-semibold text-sm">Enviar hoja de vida</h3>
          <button onClick={onClose} className="text-fg-5 hover:text-fg">
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <div>
            <Label>Para * (coma separada)</Label>
            <input value={emails} onChange={e => setEmails(e.target.value)} placeholder="contacto@cliente.com"
              className="w-full bg-surface-3 border border-border px-2 py-2 text-xs text-fg-2 outline-none focus:border-accent" />
          </div>
          <div>
            <Label>CC</Label>
            <input value={cc} onChange={e => setCc(e.target.value)}
              className="w-full bg-surface-3 border border-border px-2 py-2 text-xs text-fg-2 outline-none focus:border-accent" />
          </div>
          <div>
            <Label>Asunto <span className="text-fg-6 normal-case">(editable)</span></Label>
            <input value={subject} onChange={e => setSubject(e.target.value)}
              className="w-full bg-surface-3 border border-border px-2 py-2 text-xs text-fg-2 outline-none focus:border-accent" />
          </div>
          <div>
            <Label>Mensaje <span className="text-fg-6 normal-case">(editable)</span></Label>
            <textarea value={note} onChange={e => setNote(e.target.value)} rows={6}
              className="w-full bg-surface-3 border border-border px-2 py-2 text-xs text-fg-2 outline-none focus:border-accent resize-none" />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-border">
          <button onClick={onClose} className="px-4 py-2 text-xs text-fg-4 border border-border">Cancelar</button>
          <button onClick={handleSend} disabled={sending}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-accent hover:bg-accent-light text-zinc-900 disabled:opacity-40">
            {sending ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
            Enviar ahora
          </button>
        </div>
      </div>
    </div>
  );
}
