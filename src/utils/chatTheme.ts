// Paleta del visor de conversaciones — siempre oscura estilo WhatsApp, sin
// importar el tema claro/oscuro del resto del admin. Compartida entre
// ChatViewer (burbujas) y SesionDetailPage (header + panel de info) para
// que toda la vista de una conversación se lea como una sola superficie,
// no una ventana oscura pegada a tarjetas claras de un dashboard genérico.
export const CHAT_COLORS = {
  // superficies
  bg:            "#0b1014", // lienzo de mensajes
  panel:         "#111b21", // header, barra de envío, panel de info
  composerInput: "#2a3942",
  datePill:      "#182229",
  divider:       "rgba(255,255,255,0.06)",
  hover:         "#182229",
  // texto
  textPrimary:   "#e9edef",
  textSecondary: "#8696a0",
  dateTxt:       "#8696a0",
  accent:        "#25d366",
  // burbujas
  userBg:        "#182229",
  botBg:         "#054640",
  advisorBg:     "#3d2600",
  userTxt:       "#e9edef",
  botTxt:        "#d1f4cc",
  advisorTxt:    "#ffd580",
  userLabel:     "#53bdeb",
  botLabel:      "#25d366",
  advisorLabel:  "#ffc837",
  userTs:        "#8696a0",
  outTs:         "rgba(255,255,255,0.4)",
  userAvatar:    "#1c3142",
  botAvatar:     "#054640",
  advisorAvatar: "#3d2600",
} as const;
