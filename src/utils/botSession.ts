// Vocabulario compartido entre /agente/sesiones (lista + detalle) para
// traducir los datos técnicos de las sesiones del bot a español legible.
//
// Hay DOS bots con esquemas de fase y de client_data_cache distintos:
//   - Coni (legacy): fases en español sin prefijo ("calificar", "confirmar"...).
//   - Ivonne (actual): fases con prefijo "cli_" (ver ClientPhase en cotizador).
// detectBotName() es la única señal disponible hoy para distinguirlos.

export function detectBotName(phase?: string | null): "Ivonne" | "Coni" {
  return phase?.startsWith("cli_") ? "Ivonne" : "Coni";
}

export const PHASE_LABELS: Record<string, string> = {
  // Coni (legacy)
  calificar:             "Calificando",
  buscar_producto:       "Buscando equipo",
  acumulando_productos:  "Acumulando equipos",
  pedir_datos:           "Pidiendo datos",
  confirmar:             "Confirmando",
  elegir_entrega:        "Eligiendo entrega",
  pedir_correo:          "Pidiendo correo",
  despedida:             "Despedida",
  // Ivonne
  cli_start:             "Iniciando conversación",
  cli_awaiting_consent:  "Esperando autorización",
  cli_awaiting_data:     "Pidiendo datos",
  cli_confirming_data:   "Confirmando datos",
  cli_choosing_service:  "Eligiendo servicio",
  cli_choosing_activity: "Actividad económica",
  cli_choosing_origin:   "Canal de origen",
  cli_in_vertical:       "En atención",
  cli_nps:               "Calificando atención",
  cli_handed_off:        "Con asesor",
};

export const PHASE_COLORS: Record<string, string> = {
  // Coni (legacy)
  calificar:            "bg-sky-500/15 text-sky-400 border-sky-500/30",
  buscar_producto:      "bg-blue-500/15 text-blue-400 border-blue-500/30",
  acumulando_productos: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  pedir_datos:          "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  confirmar:            "bg-orange-500/15 text-orange-400 border-orange-500/30",
  elegir_entrega:       "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  pedir_correo:         "bg-teal-500/15 text-teal-400 border-teal-500/30",
  despedida:            "bg-surface-4 text-fg-5 border-border",
  // Ivonne
  cli_start:             "bg-sky-500/15 text-sky-400 border-sky-500/30",
  cli_awaiting_consent:  "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  cli_awaiting_data:     "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  cli_confirming_data:   "bg-orange-500/15 text-orange-400 border-orange-500/30",
  cli_choosing_service:  "bg-blue-500/15 text-blue-400 border-blue-500/30",
  cli_choosing_activity: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  cli_choosing_origin:   "bg-blue-500/15 text-blue-400 border-blue-500/30",
  cli_in_vertical:       "bg-purple-500/15 text-purple-400 border-purple-500/30",
  cli_nps:               "bg-teal-500/15 text-teal-400 border-teal-500/30",
  cli_handed_off:        "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

// Slugs tal cual los define cotizador/client/components/service_menu.py —
// deben coincidir exactamente para traducir el cache de Ivonne.
export const VERTICAL_LABELS: Record<string, string> = {
  maquinaria:       "Maquinaria nueva",
  maquinaria_usada: "Maquinaria usada",
  alquiler:         "Alquiler de maquinaria",
  repuestos:        "Repuestos",
  servicio:         "Servicio técnico",
  garantia:         "Garantías",
  pqrs:             "Sugerencia / PQRS",
};

export const ACTIVITY_LABELS: Record<string, string> = {
  construccion:    "Construcción",
  mineria:         "Minería",
  agricultura:     "Agricultura",
  infraestructura: "Infraestructura",
  uso_personal:    "Uso personal",
  otro_sector:     "Otro sector",
};

export const CHANNEL_LABELS: Record<string, string> = {
  instagram:           "📱 Instagram",
  facebook:            "📘 Facebook",
  google_ads:          "🔍 Google / búsqueda",
  referido:            "👥 Un referido",
  feria:               "🎪 Una feria o evento",
  oficina_presencial:  "🏢 Visitó la oficina",
  licitacion:          "📃 Licitación",
  whatsapp:            "💬 WhatsApp directo",
};

/** Texto corto para la vista previa del último mensaje en la lista (estilo WhatsApp). */
export function previewLastMessage(content: string | null | undefined, role: string | null | undefined): string {
  if (!content) return "";
  // Mismo patrón que ChatViewer.parseMedia — evita mostrar URLs crudas en la vista previa.
  const media = /^\[(Audio|Foto|PDF|Video|Contacto|Documento|Adjunto)\]/.exec(content.trim());
  const base = media ? `${mediaIcon(media[1])} ${media[1]}` : content.replace(/\s+/g, " ").trim();
  const prefix = role === "advisor" ? "Tú: " : role === "agente" ? "" : "";
  const text = `${prefix}${base}`;
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

function mediaIcon(label: string): string {
  switch (label) {
    case "Audio":     return "🎵";
    case "Foto":      return "📷";
    case "Video":     return "🎬";
    case "PDF":       return "📄";
    case "Documento": return "📎";
    case "Contacto":  return "👤";
    default:          return "📎";
  }
}
