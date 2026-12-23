const BASE_URL = import.meta.env.VITE_API_URL ?? "https://api.coninmaqsas.com";
export const API_BASE_URL = BASE_URL;

const TOKEN_KEY = "coninmaq_token";
const REFRESH_KEY = "coninmaq_refresh";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
}

export function setTokens(access: string, refresh: string, remember: boolean) {
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(TOKEN_KEY, access);
  storage.setItem(REFRESH_KEY, refresh);
}

function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY) ?? sessionStorage.getItem(REFRESH_KEY);
}

export function clearTokens() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_KEY);
}

async function tryRefresh(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    // Preserve storage type (localStorage vs sessionStorage)
    const inLocal = !!localStorage.getItem(REFRESH_KEY);
    const storage = inLocal ? localStorage : sessionStorage;
    storage.setItem(TOKEN_KEY, data.access_token);
    storage.setItem(REFRESH_KEY, data.refresh_token);
    return data.access_token;
  } catch {
    return null;
  }
}

async function doFetch(path: string, options: RequestInit, token: string | null): Promise<Response> {
  const isFormData = options.body instanceof FormData;
  return fetch(`${BASE_URL}${path}`, {
    cache: "no-store",
    ...options,
    headers: {
      // Omit Content-Type for FormData — browser sets it with boundary automatically
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let token = getToken();
  let res = await doFetch(path, options, token);

  // Token expirado — intentar refresh y reintentar una vez
  if (res.status === 401) {
    const newToken = await tryRefresh();
    if (newToken) {
      res = await doFetch(path, options, newToken);
    } else {
      // Refresh también falló — limpiar sesión
      clearTokens();
      window.location.href = "/";
      throw { status: 401, detail: "Sesión expirada" };
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw { status: res.status, detail: body.detail ?? "Error desconocido" };
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

async function requestBlob(path: string): Promise<Blob> {
  let token = getToken();
  let res = await doFetch(path, { method: "GET" }, token);

  if (res.status === 401) {
    const newToken = await tryRefresh();
    if (newToken) {
      res = await doFetch(path, { method: "GET" }, newToken);
    } else {
      clearTokens();
      window.location.href = "/";
      throw { status: 401, detail: "Sesión expirada" };
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw { status: res.status, detail: body.detail ?? "Error desconocido" };
  }

  return res.blob();
}

async function downloadBlobAs(path: string, filename: string): Promise<void> {
  const blob = await requestBlob(path);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ── Reviews types ─────────────────────────────────────────────────────────────

export type ReviewResponse = {
  id:                  number;
  q1_attention:        number;
  q2_information:      number;
  q3_response_time:    number;
  q5_understanding:    number;
  q6_value:            number;
  q8_nps:              number;
  comment:             string | null;
  reviewer_name:       string | null;
  reviewer_role:       string | null;
  average_score:       number;
  show_as_testimonial: boolean;
  created_at:          string;
};

// ── Prospecting types ─────────────────────────────────────────────────────────

export type ProspectStatus =
  | "nuevo" | "contactado" | "interesado"
  | "negociacion" | "cerrado_ganado" | "cerrado_perdido" | "descartado";

export type ProspectResponse = {
  id: string;
  source: string;
  company_name: string;
  contact_name: string | null;
  position: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  category: string | null;
  rating: number | null;
  fit_score: number | null;
  deal_type: string | null;
  equipment: string | null;
  score_reason: string | null;
  status: ProspectStatus;
  assigned_to: string | null;
  next_followup: string | null;
  last_contact: string | null;
  created_at: string;
  updated_at: string | null;
};

export type ProspectMessageResponse = {
  id: string;
  prospect_id: string;
  channel: string;
  subject: string | null;
  body: string;
  html_body: string | null;
  sequence_day: number;
  status: string;
  is_test: boolean;
  sent_at: string;
};

export type RunLogResponse = {
  id: string;
  run_type: string;
  source: string;
  prospects_found: number;
  prospects_scored: number;
  prospects_accepted: number;
  prospects_discarded: number;
  messages_sent: number;
  errors: string | null;
  started_at: string;
  finished_at: string | null;
};

export type ProspectUpdateRequest = {
  status?: ProspectStatus;
  assigned_to?: string;
  next_followup?: string;
  company_name?: string;
  contact_name?: string;
  position?: string;
  email?: string;
  phone?: string;
  website?: string;
  address?: string;
  city?: string;
  category?: string;
  deal_type?: string;
  equipment?: string;
};

export type ProspectCreateRequest = {
  company_name: string;
  contact_name?: string;
  position?: string;
  email?: string;
  phone?: string;
  website?: string;
  address?: string;
  city?: string;
  category?: string;
  deal_type?: string;
  equipment?: string;
};

export type OutreachDraftItem = {
  prospect_id: string;
  company_name: string;
  email: string | null;
  sequence_day: number;
  subject: string | null;
  body: string | null;
  error: string | null;
};

export type OutreachSendItem = {
  prospect_id: string;
  sequence_day: number;
  subject: string;
  body: string;
};

export type OutreachSendResultItem = {
  prospect_id: string;
  company_name: string;
  ok: boolean;
  error: string | null;
};

export type RunResult = {
  status: string;
  prospects_found: number;
  prospects_accepted: number;
  messages_sent: number;
  errors: string | null;
};

// ── Payments types ────────────────────────────────────────────────────────────

export type PaymentStatus = "pending" | "matched";

export type BankTransactionResponse = {
  id: string;
  account: string;
  transaction_date: string;
  amount: number;
  description: string;
  matched: boolean;
  source_file: string;
  uploaded_by: string;
  created_at: string;
};

export type PaymentResponse = {
  id: string;
  file_url: string;
  file_type: "image" | "pdf";
  extracted_date: string | null;
  extracted_amount: number | null;
  payer_name: string | null;
  whatsapp_sender: string;
  whatsapp_sender_name: string | null;
  status: PaymentStatus;
  created_at: string;
  matched_transaction: BankTransactionResponse | null;
};

export type ReconciliationItem = {
  payment: PaymentResponse;
  candidates: BankTransactionResponse[];
};

export type UploadSummary = {
  imported: number;
  skipped: number;
  auto_matched: number;
};

// ── Scoring types ─────────────────────────────────────────────────────────────

export interface LeadScoreDetail {
  display_name: string;
  captured_value: string | null;
  label: string;
  points: number;
  tier: "A" | "B" | "C";
}

export interface LeadScoreResponse {
  id: number;
  lead_id: number;
  product_code: string | null;
  detail: Record<string, LeadScoreDetail>;
  raw_score: number;
  final_score: number;
  tier_final: "A" | "B" | "no_fit";
  tier_a_threshold: number;
  tier_b_threshold: number;
  calculated_at: string;
}

export interface ScoringRule {
  id: number;
  tier: "A" | "B" | "C";
  condition_type: string;
  value_min: number | null;
  value_max: number | null;
  values_list: string[] | null;
  points: number;
  label: string;
}

export interface ScoringVariable {
  id: number;
  name: string;
  display_name: string;
  source: string;
  data_key: string;
  is_active: boolean;
  sort_order: number;
  rules: ScoringRule[];
}

// ── Spare Parts types ─────────────────────────────────────────────────────────

export type SparePart = {
  id: number;
  code: string;
  name: string;
  brand: string | null;
  model_compatibility: string[] | null;
  category: string | null;
  description: string | null;
  sale_price: number;
  tax_value: number;
  unit: string;
  stock_quantity: number;
  reorder_level: number;
  image_url: string | null;
  show_price: boolean;
  machine_id: string | null;
  machine_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type SparePartCreate = {
  code: string;
  name: string;
  brand?: string | null;
  model_compatibility?: string[] | null;
  category?: string | null;
  description?: string | null;
  sale_price: number;
  tax_value: number;
  unit?: string;
  stock_quantity?: number;
  reorder_level?: number;
  image_url?: string | null;
  show_price?: boolean;
  machine_id?: string | null;
};

export type SparePartUpdate = Partial<SparePartCreate> & { is_active?: boolean };

export type SparePartRequestItem = {
  id: number;
  description: string;
  quantity: number;
  photo_url: string | null;
  photo_r2_key: string | null;
  sale_price: number | null;
  tax_value: number | null;
  spare_part_id: number | null;
  spare_part_code: string | null;
  spare_part_name: string | null;
  notes: string | null;
  order_index: number;
  created_at: string;
  updated_at: string;
};

export type SparePartRequestItemCreate = {
  description: string;
  quantity?: number;
  photo_url?: string | null;
  photo_r2_key?: string | null;
  spare_part_id?: number | null;
  notes?: string | null;
};

export type SparePartRequestItemUpdate = Partial<SparePartRequestItemCreate> & {
  order_index?: number;
};

export type SparePartRequest = {
  id: number;
  request_number: string;
  session_id: string;
  lead_id: number | null;
  lead_name: string | null;
  lead_email: string | null;
  lead_phone: string | null;
  lead_company: string | null;
  lead_rut_nit: string | null;
  lead_address: string | null;
  machine_brand: string | null;
  machine_model: string | null;
  machine_serial: string | null;
  part_description: string | null;
  quantity: number | null;
  photo_url: string | null;
  status: string;
  notes: string | null;
  items?: SparePartRequestItem[];     // viene en el detalle
  created_at: string;
  updated_at: string;
  // Última cotización vinculada
  latest_quotation_number: string | null;
  latest_quotation_total: number | null;
  latest_quotation_pdf_url: string | null;
};

export type SparePartRequestPatch = {
  status?: string;
  notes?: string;
};

export const SPARE_PART_STAGES = [
  "solicitudes_recibidas",
  "cotizado",
  "venta_ganada",
  "venta_perdida",
] as const;

export type SparePartStage = typeof SPARE_PART_STAGES[number];

export const SPARE_PART_STAGE_LABELS: Record<SparePartStage, string> = {
  solicitudes_recibidas: "Solicitudes recibidas",
  cotizado:              "Cotizado",
  venta_ganada:          "Venta ganada",
  venta_perdida:         "Venta perdida",
};

export type EmailClickEvent = {
  quotation_number: string;
  click_count: number;
  first_clicked_at: string;
  last_clicked_at: string;
  ip_address: string | null;
};


// ─── Service orders (postventa) ─────────────────────────────────────────────

export const SERVICE_TYPES = [
  "coninmaq_care",
  "preventivo",
  "garantia",
  "correctivo",
  "renta",
] as const;
export type ServiceType = typeof SERVICE_TYPES[number];
export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  coninmaq_care: "Coninmaq Care",
  preventivo:    "Preventivo",
  garantia:      "Garantía",
  correctivo:    "Correctivo",
  renta:         "Alquiler / Renta",
};

export const SERVICE_STATUSES = [
  "solicitado",
  "programado",
  "en_camino",
  "en_ejecucion",
  "esperando_repuesto",
  "finalizado",
  "cerrado",
] as const;
export type ServiceStatus = typeof SERVICE_STATUSES[number];
export const SERVICE_STATUS_LABELS: Record<ServiceStatus, string> = {
  solicitado:         "Solicitado",
  programado:         "Programado",
  en_camino:          "En camino",
  en_ejecucion:       "En ejecución",
  esperando_repuesto: "Esperando repuesto",
  finalizado:         "Finalizado",
  cerrado:            "Cerrado",
};

export type ServiceMachineInfo = {
  brand?: string | null;
  model?: string | null;
  serial?: string | null;
  horometer?: number | null;
  owned_or_rental?: "owned" | "rental";
  rental_machine_id?: string | null;
  description?: string | null;
};

export type ServiceOrderPart = {
  id: number;
  spare_part_id: number | null;
  spare_part_code: string | null;
  description: string;
  quantity: number;
  unit_cost: number;
  created_at: string;
};

export type ServiceOrderAttachment = {
  id: number;
  file_url: string;
  file_name: string;
  file_size: number | null;
  content_type: string | null;
  category: string;
  uploaded_by: string | null;
  created_at: string;
};

export type ServiceOrderStatusHistoryItem = {
  id: number;
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  changed_by_name: string | null;
  note: string | null;
  created_at: string;
};

export type ServiceOrderChecklistItem = {
  id: number;
  template_key: string | null;
  label: string;
  order_index: number;
  is_done: boolean;
  done_by_id: string | null;
  done_at: string | null;
  note: string | null;
  created_at: string;
};

export type ChecklistTemplateInfo = {
  key: string;
  label: string;
  item_count: number;
};

export type ServiceOrderListItem = {
  id: number;
  order_number: string;
  client_id: string | null;
  client_name: string | null;
  machine_info: ServiceMachineInfo;
  rental_machine_id: string | null;
  service_type: ServiceType;
  status: ServiceStatus;
  technician_id: string | null;
  technician_name: string | null;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  location: string | null;
  created_at: string;
  updated_at: string;
  progress_pct: number;
  is_overdue: boolean;
};

export type ServiceOrderDetail = ServiceOrderListItem & {
  fault_reported: string | null;
  diagnosis: string | null;
  work_done: string | null;
  labor_hours: number | null;
  labor_cost: number | null;
  notes: string | null;
  created_by_id: string | null;
  created_by_name: string | null;
  parts: ServiceOrderPart[];
  attachments: ServiceOrderAttachment[];
  status_history: ServiceOrderStatusHistoryItem[];
  checklist: ServiceOrderChecklistItem[];
  parts_total: number;
  grand_total: number;
  checklist_done: number;
  checklist_total: number;
  is_active: boolean;
  source_lead_id: number | null;
  source_session_id: string | null;
};

export type ServiceOrderCreate = {
  client_id?: string | null;
  client_name?: string | null;
  machine_info?: ServiceMachineInfo;
  rental_machine_id?: string | null;
  service_type?: ServiceType;
  technician_id?: string | null;
  scheduled_at?: string | null;
  fault_reported?: string | null;
  location?: string | null;
  notes?: string | null;
};

export type ServiceOrderUpdate = Partial<ServiceOrderCreate> & {
  started_at?: string | null;
  completed_at?: string | null;
  diagnosis?: string | null;
  work_done?: string | null;
  labor_hours?: number | null;
  labor_cost?: number | null;
};

export type ServiceOrderMetrics = {
  active_count: number;
  scheduled_this_week: number;
  waiting_part_count: number;
  overdue_count: number;
};

export type SparePartSuggestion = {
  id: number;
  code: string;
  name: string;
  brand: string | null;
  category: string | null;
  sale_price: number;
  tax_value: number;
  unit: string;
  image_url: string | null;
  match_score: number;
  match_reason: string;
};

export type SparePartRequestsMetrics = {
  total_all: number;
  period_total: number;
  by_status: Record<string, number>;
  ganadas: number;
  perdidas: number;
  en_proceso: number;
  conversion_pct: number;
};

// ── Bot types ──────────────────────────────────────────────────────────────────

export type BotMessageResponse = {
  id: number;
  role: string;
  content: string;
  created_at: string;
};

export type BotSessionListItem = {
  id: number;
  session_id: string;
  phone_number: string | null;
  phase: string;
  bot_active: boolean;
  assigned_advisor_id: string | null;
  products_count: number;
  client_name: string | null;
  client_company: string | null;
  created_at: string;
  updated_at: string;
  is_active: boolean;
  last_message?: string | null;
  last_message_role?: string | null;
};

export type BotSessionDetail = BotSessionListItem & {
  accumulated_products: object[];
  client_data_cache: Record<string, unknown> | null;
  qualification_cache: Record<string, unknown> | null;
  messages: BotMessageResponse[];
  lead_name: string | null;
  lead_company: string | null;
  lead_email: string | null;
  lead_phone: string | null;
};

export interface BotQuotationMachinePreview {
  code: string;
  name: string;
  image_url: string | null;
  quantity: number;
  total: number;
}

export interface BotQuotationSummary {
  id: number;
  quotation_number: string;
  total: number;
  pdf_url: string | null;
  page_url: string | null;
  email_sent: boolean;
  created_at: string;
  machines_preview: BotQuotationMachinePreview[];
  items_count: number;
  currency?: string;
  exchange_rate_applied?: number | null;
}

export type PipelineStage =
  | "interesado"
  | "contactado"
  | "calificado"
  | "cotizacion_propuesta"
  | "cerrado"
  | "perdido"
  | "referido";

export const PIPELINE_STAGES: PipelineStage[] = [
  "interesado",
  "contactado",
  "calificado",
  "cotizacion_propuesta",
  "cerrado",
  "perdido",
  "referido",
];

export const PIPELINE_STAGE_LABELS: Record<PipelineStage, string> = {
  interesado:           "Interesado",
  contactado:           "Contactado",
  calificado:           "Calificado",
  cotizacion_propuesta: "Cotización / Seguimiento",
  cerrado:              "Cerrado ✓",
  perdido:              "Perdido",
  referido:             "Referido",
};

export type LeadStageHistoryResponse = {
  id: number;
  lead_id: number;
  from_stage: string | null;
  to_stage: string;
  changed_by: string;
  note: string | null;
  created_at: string;
};

export type LeadTypeHistoryResponse = {
  id: number;
  lead_id: number;
  from_type: string | null;
  to_type: string;
  changed_by: string;
  note: string | null;
  created_at: string;
};

export const LEAD_TYPE_LABELS: Record<string, string> = {
  maquinaria:        "Maquinaria nueva",
  maquinaria_usada:  "Maquinaria usada",
  alquiler:          "Alquiler",
  repuestos:         "Repuestos",
  servicio:          "Servicio",
  garantia:          "Garantía",
  pqrs:              "PQRS",
};

export type PipelineColumnResponse = {
  stage: PipelineStage;
  leads: BotLeadResponse[];
  count: number;
};

export type LeadChannelResponse = {
  id: number;
  code: string;
  label: string;
  color: string | null;
  sort_order: number;
  fingerprints: string[];
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type LeadChannelCreate = {
  code: string;
  label: string;
  color?: string | null;
  sort_order?: number;
  fingerprints?: string[];
  is_active?: boolean;
};

export type LeadChannelUpdate = Partial<Omit<LeadChannelCreate, "code">>;

// ─── Advisor profiles (Ivonne handoff routing) ────────────────────────────

export const ADVISOR_TEAMS = ["comercial", "repuestos", "tecnico", "garantias", "pqrs"] as const;
export type AdvisorTeam = (typeof ADVISOR_TEAMS)[number];

export const ADVISOR_TEAM_LABELS: Record<AdvisorTeam, string> = {
  comercial: "Comercial",
  repuestos: "Repuestos",
  tecnico:   "Servicio técnico",
  garantias: "Garantías",
  pqrs:      "PQRS",
};

export type AdvisorProfileResponse = {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  user_id: string | null;
  teams: AdvisorTeam[];
  is_active: boolean;
  current_load: number;
  max_capacity: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type AdvisorProfileCreate = {
  name: string;
  phone: string;
  email?: string | null;
  user_id?: string | null;
  teams: AdvisorTeam[];
  is_active?: boolean;
  max_capacity?: number;
  notes?: string | null;
};

export type AdvisorProfileUpdate = Partial<AdvisorProfileCreate>;

export type ReleaseAdvisorResponse = {
  advisor_id: number;
  current_load: number;
};

export type AdvisorMetrics = {
  advisor_id: number | null;
  user_id: string | null;
  name: string;
  current_load: number | null;
  max_capacity: number | null;
  total_leads: number;
  leads_won: number;
  leads_lost: number;
  win_rate_pct: number;
  value_won: number;
  quotations_created: number;
  quotations_value: number;
};

// ─── PQRS (queja / reclamo / sugerencia) ──────────────────────────────────

export const PQRS_TYPES = ["queja", "reclamo", "sugerencia"] as const;
export type PqrsType = (typeof PQRS_TYPES)[number];

export const PQRS_TYPE_LABELS: Record<PqrsType, string> = {
  queja:      "Queja",
  reclamo:    "Reclamo",
  sugerencia: "Sugerencia",
};

export const PQRS_STATUSES = ["recibida", "en_revision", "respondida", "cerrada"] as const;
export type PqrsStatus = (typeof PQRS_STATUSES)[number];

export const PQRS_STATUS_LABELS: Record<PqrsStatus, string> = {
  recibida:    "Recibida",
  en_revision: "En revisión",
  respondida:  "Respondida",
  cerrada:     "Cerrada",
};

// Los motivos los puede ampliar el admin al editar la PQRS. Son los que
// Ivonne envía como preset — no están hardcoded en el backend.
export const PQRS_MOTIVOS = [
  "maquinaria",
  "repuestos",
  "servicio técnico",
  "garantías",
  "pagos y facturación",
  "atención al cliente",
  "entregas y despachos",
  "otro motivo",
] as const;

export type PqrsAttachmentResponse = {
  id: number;
  url: string;
  mime_type: string | null;
  created_at: string;
};

export type PqrsListItem = {
  id: number;
  pqrs_number: string;
  type: PqrsType;
  motivo: string;
  status: PqrsStatus;
  description_preview: string;
  occurred_at: string | null;
  channel: string;
  attachments_count: number;
  created_at: string;
};

export type PqrsDetail = {
  id: number;
  pqrs_number: string;
  type: PqrsType;
  motivo: string;
  description: string;
  occurred_at: string | null;
  status: PqrsStatus;
  source_session_id: string | null;
  source_lead_id: number | null;
  channel: string;
  response: string | null;
  internal_notes: string | null;
  responded_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  attachments: PqrsAttachmentResponse[];
};

export type PqrsUpdate = {
  status?: PqrsStatus;
  response?: string | null;
  internal_notes?: string | null;
};

export type PqrsMetrics = {
  total: number;
  by_status: Record<string, number>;
  by_type: Record<string, number>;
  by_motivo: Record<string, number>;
};

export type BotLeadResponse = {
  id: number;
  session_id: string | null;
  lead_source: string;
  channel_id: number | null;
  channel_label: string | null;
  channel_color: string | null;
  phone_number: string | null;
  name: string | null;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  email: string | null;
  company: string | null;
  city?: string | null;
  client_type: string;
  lead_type: string;
  equipment_interest: string | null;
  timeline: string | null;
  industry: string | null;
  budget_text: string | null;
  budget_value: number;
  notes?: string | null;
  last_interaction_at?: string | null;
  rut_nit: string | null;
  rut_razon_social: string | null;
  rut_direccion: string | null;
  rut_representante: string | null;
  rut_received: boolean;
  rut_file_url: string | null;
  pipeline_stage: PipelineStage;
  close_result: "ganado" | "perdido" | null;
  close_value: number | null;
  close_is_used: boolean | null;
  num_units: number | null;
  num_machines: number | null;
  role: string | null;
  payment_method: string | null;
  created_at: string;
  score?: LeadScoreResponse | null;
  latest_quotation?: BotQuotationSummary | null;
  // Trazabilidad
  days_in_stage?: number | null;
  sla_status?: "ok" | "warning" | "overdue" | null;
  sla_threshold_days?: number | null;
  next_action_text?: string | null;
  next_action_at?: string | null;  // ISO datetime (UTC)
  notes_count?: number | null;
  // Asesor asignado (resuelto desde la sesión del bot)
  assigned_advisor_id?: string | null;
  assigned_advisor_name?: string | null;
};

// ── Traceability (notas, tracking, timeline) — genérico para todas las entidades ──

export type TraceabilityEntityType =
  | "bot_lead" | "rental_machine" | "service_order" | "spare_part_request";

export type NoteResponse = {
  id: string;
  entity_type: string;
  entity_id: string;
  author_id: string | null;
  author_name: string | null;
  body: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
};

export type TrackingResponse = {
  entity_type: string;
  entity_id: string;
  next_action_text: string | null;
  next_action_at: string | null;
  updated_by_id: string | null;
  updated_by_name: string | null;
  updated_at: string | null;
  hours_until_action: number | null;
};

export type MyNextActionItem = {
  entity_type: string;
  entity_id: string;
  title: string;
  subtitle: string | null;
  stage: string | null;
  phone_number: string | null;
  next_action_text: string | null;
  next_action_at: string;
  hours_until: number;
  link: string;
};

export type TimelineEvent = {
  kind: "note" | "stage_change" | "quotation_sent" | "lead_created" |
        "service_order_status" | "rental_assignment" | "rental_maintenance" | "generic";
  created_at: string;
  author_id?: string | null;
  author_name?: string | null;
  note_id?: string | null;
  body?: string | null;
  is_pinned?: boolean | null;
  from_stage?: string | null;
  to_stage?: string | null;
  stage_note?: string | null;
  quotation_id?: number | null;
  quotation_number?: string | null;
  quotation_total?: number | null;
  quotation_currency?: string | null;
  title?: string | null;
};

// Aliases legacy (para que archivos antiguos sigan compilando sin edit masivo)
export type LeadNoteResponse = NoteResponse;
export type LeadTrackingResponse = TrackingResponse;

export type BotQuotationResponse = {
  id: number;
  session_id: string;
  lead_id: number | null;
  lead_email: string | null;
  lead_name: string | null;
  lead_pipeline_stage: PipelineStage | null;
  quotation_number: string;
  items: object[] | null;
  subtotal: number;
  iva_total: number;
  discount_total: number;
  total: number;
  pdf_url: string | null;
  page_url: string | null;
  delivery_mode: string;
  email_sent: boolean;
  status: string;
  expires_at: string | null;
  created_at: string;
  currency?: string;                      // "COP" o "USD"
  exchange_rate_applied?: number | null;  // TRM aplicada cuando currency = USD
  email_attachments?: Array<{
    url: string;
    filename: string;
    content_type?: string | null;
    size?: number | null;
    attached_at?: string;
  }> | null;
  payment_terms?: string | null;
  spare_part_request_id?: number | null;
  spare_part_request_status?: string | null;
  created_by_id?: string | null;
  created_by_name?: string | null;
  advisor_id?: number | null;
  advisor_name?: string | null;
};

export type ManualQuotationItem = {
  machine_code?: string;   // opcional: en repuestos puede faltar si es ítem manual
  quantity: number;
  sale_price?: number;
  tax_value?: number;
  part_name?: string;      // requerido si falta machine_code (ítem manual)
};

// ── Quotation page (public) ───────────────────────────────────────────────────
export type QuotationMachineSpec      = { label: string; value: string; icon: string; order: number };
export type QuotationMachineHighlight = { text: string; icon: string; order: number };
export type QuotationMachineImage     = { url: string; is_primary: boolean; order: number };
export type QuotationMachineMedia     = { url: string; media_type: string; title: string | null; order: number };
export type QuotationMachine = {
  code: string; model: string; brand: string; category: string;
  description: string; pdf_url: string; image_url: string; warranty: string;
  specs: QuotationMachineSpec[]; highlights: QuotationMachineHighlight[];
  images: QuotationMachineImage[]; videos: QuotationMachineMedia[];
};
export type QuotationItem = {
  producto: string; cantidad: number; precio_base: number;
  codigo: string; sale_price: number; tax_value: number; tax_rate: number;
  machine: QuotationMachine | null;
};
export type QuotationClient  = { name: string | null; email: string | null; company: string | null; phone_number: string | null; tax_id: string | null; address: string | null; representative: string | null };
export type QuotationAdvisor = { name: string; email: string; phone: string; cargo: string };
export type QuotationPageData = {
  quotation_number: string; quotation_date: string | null; expires_at: string | null;
  subtotal: number; iva_total: number; total: number; discount_total: number;
  delivery_mode: string; status: string; pdf_url: string | null; page_url: string | null;
  items: QuotationItem[]; client: QuotationClient | null; advisor: QuotationAdvisor | null;
  observations: string | null;
  currency?: string;                      // "COP" o "USD"
  exchange_rate_applied?: number | null;  // TRM aplicada cuando currency = USD
};
export type QuotationEmailAttachment = {
  url: string;
  filename: string;
  content_type?: string;
};
export type QuotationUploadAttachmentResponse = {
  url: string;
  filename: string;
  content_type: string;
  size: number;
};
export type ManualQuotationRequest = {
  client_name: string;
  client_email: string;
  client_phone?: string;
  client_company?: string;
  client_tax_id?: string;
  client_address?: string;
  client_type?: string;
  lead_id?: number;
  items: ManualQuotationItem[];
  delivery_mode: string;
  send_email: boolean;
  send_whatsapp?: boolean;
  observations?: string;
  extra_emails?: string[];
  attachments?: QuotationEmailAttachment[];
  // Calificación del lead (opcional — dispara scoring si vienen los 3)
  num_machines_fleet?: number;
  payment_method?: string;
  client_role?: string;
  // Canal de origen (solo si se crea un lead implícito, no para leads existentes)
  channel_id?: number;
  // Moneda de presentación. Default COP. Si "USD", backend congela TRM del año.
  currency?: "COP" | "USD";
  // Forma de pago mostrada al cliente en el PDF (solo repuestos).
  payment_terms?: "contado" | "credito";
};
export type ManualQuotationResponse = {
  quotation_number: string;
  subtotal: number;
  iva_total: number;
  discount_total: number;
  total: number;
  page_url: string;
  pdf_url: string | null;
  email_sent: boolean;
  not_found: string[];
};

export type PhaseCount = { phase: string; count: number };
export type BotMetrics = {
  date_from: string;
  date_to: string;
  // Estado actual
  total_machines: number;
  machines_visible_web: number;
  total_clients: number;
  active_sessions: number;
  payments_pending: number;
  total_leads: number;
  total_quotations: number;
  total_revenue: number;
  // Período
  quotations_period: number;
  revenue_period: number;
  leads_period: number;
  leads_tier_a_period: number;
  email_sent_period: number;
  // Distribuciones período
  top_equipment_interest: { equipment: string; count: number }[];
  top_industries: { industry: string; count: number }[];
  quotations_by_delivery: { mode: string; count: number }[];
  // Bot
  total_sessions: number;
  bot_paused_sessions: number;
  sessions_by_phase: PhaseCount[];
};

export type PaginatedResponse<T> = {
  data: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
};

// ── Dashboard de métricas comerciales ────────────────────────────────────────

export type FunnelSummary = {
  total_leads: number;
  total_quotations: number;
  total_closed: number;
  total_lost: number;
  quotation_value_total: number;
  closed_value_total: number;
  pending_value: number;
  leads_to_quotations_rate: number;
  quotations_to_closed_rate: number;
  pipeline_value_active: number;
  pipeline_count_active: number;
};

export type TierFunnelRow = {
  tier: string;
  total_leads: number;
  total_quotations: number;
  total_closed: number;
  conv_rate: number;
};

export type DistributionRow = {
  label: string;
  count: number;
  pct: number;
};

export type MonthlyRevenueRow = {
  month: string;
  label: string;
  quoted_value: number;
  closed_value: number;
  quoted_count: number;
  closed_count: number;
};

export type NpsSummary = {
  nps_relational: number | null;
  nps: number | null;
  responses_count: number;
};

export type DashboardMetrics = {
  date_from: string;
  date_to: string;
  funnel: FunnelSummary;
  tier_funnel: TierFunnelRow[];
  sources_distribution: DistributionRow[];
  cities_distribution: DistributionRow[];
  industries_distribution: DistributionRow[];
  equipment_distribution: DistributionRow[];
  monthly_revenue: MonthlyRevenueRow[];
  nps_summary: NpsSummary;
};

// ── Channel metrics (Fase C) ────────────────────────────────────────────────

export type ChannelMonthlyRow = {
  month: string;         // "May 2026"
  leads: number;
  quoted: number;
  won: number;
  value_quoted: number;
  value_won: number;
};

export type ChannelTotals = {
  leads: number;
  quoted: number;
  won: number;
  quote_rate: number;
  close_rate: number;
  conv_rate: number;
  value_quoted: number;
  value_won: number;
};

export type ChannelMetricsRow = {
  channel_id: number | null;
  label: string;
  color: string | null;
  totals: ChannelTotals;
  monthly: ChannelMonthlyRow[];
};

export type ChannelHighlight = {
  channel_id: number | null;
  label: string | null;
  value: number;
};

export type ChannelHighlights = {
  best_quote_rate: ChannelHighlight | null;
  best_close_rate: ChannelHighlight | null;
  biggest_value_won: ChannelHighlight | null;
  worst_quote_rate: ChannelHighlight | null;
};

export type ChannelMetricsResponse = {
  date_from: string;
  date_to: string;
  months_in_series: number;
  channels: ChannelMetricsRow[];
  highlights: ChannelHighlights;
};

// ── Machine types ──────────────────────────────────────────────────────────────

export type MachineTypeResponse      = { id: number; name: string; slug: string; is_active: boolean };
export type MachineSpecResponse      = { id: string; label: string; value: string; icon: string; order: number };
export type MachineHighlightResponse = { id: string; text: string; order: number };
export type MachineImageResponse     = { id: string; url: string; is_primary: boolean; order: number };
export type MachineMediaResponse     = { id: string; url: string; file_name: string; media_type: "image" | "video"; title: string | null; file_size: number | null; order: number; uploaded_at: string };
export type MachineResponse = {
  id: string; code: string; brand: string; category: string; model: string; slug: string;
  description: string; price: number; sale_price: number; tax_value: number; show_price: boolean;
  warranty: string; delivery_time: string; image_url: string; pdf_url: string;
  visible_web: boolean; featured: boolean; machine_type_id: number; machine_type: MachineTypeResponse;
  specs: MachineSpecResponse[]; highlights: MachineHighlightResponse[]; images: MachineImageResponse[];
  year: number | null; hours_used: string | null; condition: string | null; inspection: string | null;
  created_at: string; updated_at: string;
};
export type MachineFilters = { machine_type?: string; category?: string; featured?: boolean; visible_web?: boolean };

// ── Locations & Economic Activities ──────────────────────────────────────────
export type CityResponse             = { id: number; state_id: number; name: string; is_capital: boolean };
export type StateResponse            = { id: number; country_id: number; code: string; name: string };
export type CountryResponse          = { id: number; iso2: string; name: string; indicative: string };
export type EconomicActivityResponse = { id: number; code: string; description: string };
export type DocumentTypeResponse     = { id: number; code: string; description: string; is_active: boolean };

// ── Clients ───────────────────────────────────────────────────────────────────
export type CommercialReferenceResponse    = { id: string; name: string; address: string | null; phone: string | null; email: string | null; is_active: boolean };
export type LegalRepresentativeResponse   = { id: string; first_name: string; last_name: string; document_type: string | null; document_number: string; phone: string | null; email: string | null; is_active: boolean };
export type ClientPartnerResponse         = { id: string; first_name: string; last_name: string; document_type: string | null; document_number: string; phone: string | null; participation_percentage: number | null; is_active: boolean };
export type ClientPepResponse             = { id: string; first_name: string; last_name: string; document_type: string | null; document_number: string; phone: string | null; position: string | null; email: string | null; is_active: boolean };
export type ClientDocumentResponse = { id: string; label: string; file_url: string; file_name: string; is_active: boolean; uploaded_at: string };

export type ClientResponse = {
  id: string; name: string; document: string; document_type: string | null;
  economic_activity_id: number | null;
  economic_activity: { id: number; code: string; description: string } | null;
  address: string | null;
  phone: string | null; mobile: string | null; billing_email: string | null; info_email: string | null;
  treasury_contact: string | null; treasury_mobile: string | null; treasury_email: string | null;
  purchasing_contact: string | null; purchasing_mobile: string | null; purchasing_email: string | null;
  obra_contact: string | null; obra_mobile: string | null; obra_email: string | null;
  onboarding_completed_at: string | null;
  city_id: number | null;
  city: { id: number; name: string } | null;
  is_active: boolean; created_at: string; updated_at: string;
  commercial_references: CommercialReferenceResponse[];
  legal_representatives: LegalRepresentativeResponse[];
  partners: ClientPartnerResponse[];
  pep: ClientPepResponse[];
  documents: ClientDocumentResponse[];
};

// ── Foreign Trade ─────────────────────────────────────────────────────────────
export type MachineInfoDocumentResponse = {
  id: string;
  document_key: string;
  label: string;
  file_url: string;
  file_name: string;
  is_active: boolean;
  uploaded_at: string;
};

export type MachineInfoResponse = {
  id: string;
  plate: string | null;
  brand: string;
  model: string;
  machine_serial: string;
  engine_serial: string | null;
  model_year: number | null;
  category: string | null;
  import_declaration: string | null;
  clearance_date: string | null;
  purchase_order: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  documents: MachineInfoDocumentResponse[];
};

// ── Onboarding ────────────────────────────────────────────────────────────────
export type RequiredDocStatus = {
  key: string;
  label: string;
  uploaded: boolean;
  file_url: string | null;
};

export type OnboardingPublicResponse = {
  client: ClientResponse;
  expires_at: string;
  already_completed: boolean;
  required_docs: RequiredDocStatus[];
  draft_filler_name:      string | null;
  draft_filler_document:  string | null;
  draft_filler_signature: string | null;
  draft_origen_fondos:    string | null;
};

type OnboardingFormData = {
  name: string; document: string; document_type: string | null;
  economic_activity_id: number | null;
  address: string | null; phone: string | null; mobile: string | null;
  billing_email: string | null; info_email: string | null;
  city_id: number | null;
  treasury_contact: string | null; treasury_mobile: string | null; treasury_email: string | null;
  purchasing_contact: string | null; purchasing_mobile: string | null; purchasing_email: string | null;
  obra_contact: string | null; obra_mobile: string | null; obra_email: string | null;
  commercial_references: { name: string; address: string | null; phone: string | null; email: string | null }[];
  legal_representatives: { first_name: string; last_name: string; document_type: string | null; document_number: string; phone: string | null; email: string | null }[];
  partners: { first_name: string; last_name: string; document_type: string | null; document_number: string; phone: string | null; participation_percentage: number | null }[];
  pep: { first_name: string; last_name: string; document_type: string | null; document_number: string; phone: string | null; position: string | null; email: string | null }[];
  origen_fondos: string;
  filler_name: string | null; filler_document: string | null; filler_signature: string | null;
};

export type OnboardingSaveProgress = OnboardingFormData;

export type OnboardingSubmit = OnboardingFormData & {
  signature: string; signer_name: string; signer_document: string;
};

export type SendOnboardingResponse = { message: string; expires_at: string };

export type UserRoleResponse = { role: { id: string; name: string }; area_id: string | null; area_name: string | null };
export type UserActionDetail = { action_id: string; action_code: string; module_code: string };
export type UserResponse = { id: string; first_name: string; last_name: string; email: string; is_active: boolean; license_category: string | null; license_number: string | null; created_at: string; role_assignments: UserRoleResponse[]; user_action_ids: string[]; user_actions_detail: UserActionDetail[]; user_menu_item_ids: string[] };
export type RoleResponse = { id: string; name: string; description: string | null };
export type AreaResponse = { id: string; name: string; description: string | null };
export type PermissionResponse = { id: string; action: string; subject: string; description: string | null };

// ── App Modules ───────────────────────────────────────────────────────────────
export type ActionResponse = {
  id: string; module_id: string; code: string; name: string;
  description: string | null; is_active: boolean; created_at: string; updated_at: string;
};
export type AppModuleResponse = {
  id: string; code: string; name: string; description: string | null;
  is_active: boolean; actions: ActionResponse[]; created_at: string; updated_at: string;
};

// ── Menu Items ────────────────────────────────────────────────────────────────
export type MenuItemResponse = {
  id: string; label: string; icon: string | null; path: string | null;
  parent_id: string | null; order_index: number; group: string | null; is_active: boolean;
  children: MenuItemResponse[]; created_at: string; updated_at: string;
};

// ── Suppliers ─────────────────────────────────────────────────────────────────
export type SupplierResponse = {
  id: string;
  name: string;
  country: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

// ── Machine Orders ────────────────────────────────────────────────────────────
export type MachineOrderItemResponse = {
  id: string;
  order_id: string;
  model: string;
  description: string | null;
  machine_serial: string | null;
  engine_serial: string | null;
  client_name: string | null;
  invoice_number: string | null;
  has_matricula: boolean | null;
  matricula_url: string | null;
  fob_value_usd: number | null;
  arrival_date_col: string | null;
  cif_cost: number | null;
  ddp_cost: number | null;
  import_factor: number | null;
  nationalization_trm: number | null;
  sale_value_before_tax: number | null;
  sale_iva: number | null;
  total_sale: number | null;
  profit_cop: number | null;
  profit_pct: number | null;
  machine_info_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type MachineOrderPaymentResponse = {
  id: string;
  order_id: string;
  payment_type: "anticipo_30pct" | "saldo";
  installment_number: number | null;
  amount_usd: number | null;
  payment_date: string | null;
  trm: number | null;
  amount_cop: number | null;
  notes: string | null;
  is_active: boolean;
  machine_item_ids: string[];
  created_at: string;
  updated_at: string;
};

export type MachineOrderListResponse = {
  id: string;
  supplier_id: string;
  supplier: { id: string; name: string };
  factory_order_number: string;
  order_date: string | null;
  bl_number: string | null;
  bl_date: string | null;
  due_date: string | null;
  lonking_invoice: string | null;
  year: number | null;
  status: string;
  freight_agent: string | null;
  customs_broker: string | null;
  notes: string | null;
  is_active: boolean;
  items_count: number;
  total_fob_usd: number | null;
  total_paid_usd: number | null;
  remaining_debt_usd: number | null;
  payment_status: string;
  created_at: string;
  updated_at: string;
};

export type MachineOrderDetailResponse = MachineOrderListResponse & {
  items: MachineOrderItemResponse[];
  payments: MachineOrderPaymentResponse[];
};

// ── Company Docs types ────────────────────────────────────────────────────────

export type VehicleDocumentOut = {
  id: number; doc_type: string; file_url: string; file_name: string; updated_at: string;
};
export type VehicleOut = {
  id: number; plate: string; tipo: string;
  modelo: string | null; marca: string | null; cilindraje: string | null; color: string | null;
  created_at: string; updated_at: string;
  documents: VehicleDocumentOut[];
};

export type VehicleWritableFields = {
  plate?: string;
  tipo?: string;
  modelo?: string | null;
  marca?: string | null;
  cilindraje?: string | null;
  color?: string | null;
};
export type EmployeeDocumentOut = {
  id: number; doc_type: string; file_url: string; file_name: string; updated_at: string;
};
export type EmployeeOut = {
  id: number; full_name: string; cc: string | null; phone: string | null;
  email: string | null; address: string | null; emergency_contact: string | null;
  emergency_phone: string | null; created_at: string; updated_at: string;
  documents: EmployeeDocumentOut[];
};

// ── Inspecciones ──────────────────────────────────────────────────────────────

export type InspectionItemsCatalog = Record<string, Record<string, string>>;

export type InspectionPhotoOut = {
  id: number; photo_url: string; description: string | null; created_at: string;
};

export type VehicleInspectionItemIn = {
  category: string; item_key: string; is_ok: boolean; notes?: string | null;
};
export type VehicleInspectionItemOut = VehicleInspectionItemIn & { id: number };

export type VehicleInspectionCreate = {
  vehicle_id: number;
  inspection_date: string; // YYYY-MM-DD
  month?: string | null;
  week_number?: number | null;
  mileage?: string | null;
  driver_name?: string | null;
  license_number?: string | null;
  license_category?: string | null;
  damage_description?: string | null;
  observations?: string | null;
  signature_url?: string | null;
  items: VehicleInspectionItemIn[];
};

export type VehicleInspectionOut = {
  id: number;
  vehicle_id: number;
  inspector_id: string | null;
  inspection_date: string;
  month: string | null;
  week_number: number | null;
  mileage: string | null;
  driver_name: string | null;
  license_number: string | null;
  license_category: string | null;
  damage_description: string | null;
  observations: string | null;
  signature_url: string | null;
  created_at: string;
  updated_at: string;
  items: VehicleInspectionItemOut[];
  photos: InspectionPhotoOut[];
};

export type MotoInspectionItemIn = {
  section: "mecanica" | "proteccion";
  item_key: string;
  status?: "bueno" | "malo" | null;
  accion_correctiva?: string | null;
  observaciones?: string | null;
};
export type MotoInspectionItemOut = MotoInspectionItemIn & { id: number };

export type MotoInspectionCreate = {
  vehicle_id: number;
  inspection_date: string;
  driver_name?: string | null;
  cedula?: string | null;
  cilindraje?: string | null;
  modelo?: string | null;
  color?: string | null;
  marca?: string | null;
  seguro_obligatorio_has?: boolean | null;
  seguro_obligatorio_vencimiento?: string | null;
  licencia_transito_has?: boolean | null;
  licencia_transito_original?: boolean | null;
  licencia_conduccion_has?: boolean | null;
  licencia_conduccion_expedicion?: string | null;
  papeles_a_nombre_candidato?: boolean | null;
  papeles_a_nombre_de?: string | null;
  signature_url?: string | null;
  commitment_accepted: boolean;
  observations?: string | null;
  items: MotoInspectionItemIn[];
};

export type MotoInspectionOut = {
  id: number;
  vehicle_id: number;
  inspector_id: string | null;
  inspection_date: string;
  driver_name: string | null;
  cedula: string | null;
  cilindraje: string | null;
  modelo: string | null;
  color: string | null;
  marca: string | null;
  seguro_obligatorio_has: boolean | null;
  seguro_obligatorio_vencimiento: string | null;
  licencia_transito_has: boolean | null;
  licencia_transito_original: boolean | null;
  licencia_conduccion_has: boolean | null;
  licencia_conduccion_expedicion: string | null;
  papeles_a_nombre_candidato: boolean | null;
  papeles_a_nombre_de: string | null;
  signature_url: string | null;
  commitment_accepted: boolean;
  observations: string | null;
  created_at: string;
  updated_at: string;
  items: MotoInspectionItemOut[];
  photos: InspectionPhotoOut[];
};

// ── Rental ────────────────────────────────────────────────────────────────────

export type RentalMachineCatalogRef = {
  id: string;
  code: string;
  model: string;
  brand: string;
  category: string;
  image_url: string | null;
  slug: string | null;
};

export type RentalMachineResponse = {
  id: string;
  catalog_machine_id: string | null;
  catalog: RentalMachineCatalogRef | null;
  plate: string;
  nickname: string | null;
  code: string;
  model: string;
  brand: string | null;
  machine_type: string | null;
  engine_serial: string | null;
  year: number | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type RentalAssignmentResponse = {
  id: string;
  machine_id: string;
  client_id: string | null;
  client_name: string | null;
  obra: string;
  operator: string | null;
  rate: number | null;
  standby_hours: number;
  cutoff_day: number;
  conditions: string | null;
  report_emails: string[];
  monthly_projection: number | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type RentalReadingAttachmentResponse = {
  id: string;
  kind: string;
  file_url: string;
  file_name: string;
  content_type: string | null;
  created_at: string;
};

export type RentalReadingResponse = {
  id: number;
  assignment_id: string;
  machine_id: string;
  date_from: string;
  date_to: string;
  horometer_start: number | null;
  horometer_end: number | null;
  hours: number | null;
  unit_value: number | null;
  total_value: number | null;
  receipt_number: string | null;
  observations: string | null;
  is_standby: boolean;
  is_holiday: boolean;
  has_invoice: boolean;
  invoice_number: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  attachments: RentalReadingAttachmentResponse[];
};

export type RentalReadingPrefill = {
  suggested_date_from: string;
  suggested_date_to: string;
  suggested_horometer_start: number | null;
  suggested_unit_value: number | null;
  last_receipt_number: string | null;
};

export type RentalMaintenanceAttachmentResponse = {
  id: string;
  file_url: string;
  file_name: string;
  content_type: string | null;
  created_at: string;
};

export type RentalMaintenanceResponse = {
  id: string;
  machine_id: string;
  date: string;
  horometer: number | null;
  location: string | null;
  fault: string | null;
  service: string | null;
  workshop: string | null;
  kind: string; // 'preventive' | 'corrective'
  cost: number | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  attachments: RentalMaintenanceAttachmentResponse[];
};

export type RentalMonthlyBucket = {
  year: number;
  month: number;
  total: number;
  hours: number;
  standby_hours: number;
};

export type RentalMachineOverview = {
  machine: RentalMachineResponse;
  current_assignment: RentalAssignmentResponse | null;
  months: RentalMonthlyBucket[];
  projection_current_month: number | null;
  billed_current_month: number;
  compliance_pct: number | null;
  next_maintenance_hours_remaining: number | null;
  last_horometer: number | null;
};

export type RentalMachineDetail = {
  machine: RentalMachineResponse;
  assignments: RentalAssignmentResponse[];
  current_assignment: RentalAssignmentResponse | null;
};

export type RentalMachineCreate = {
  plate: string;
  catalog_machine_id?: string | null;
  nickname?: string | null;
  engine_serial?: string | null;
  year?: number | null;
  code?: string | null;
  model?: string | null;
  brand?: string | null;
  machine_type?: string | null;
  notes?: string | null;
};

export type RentalMachineUpdate = Partial<RentalMachineCreate> & { is_active?: boolean };

export type RentalAssignmentCreate = {
  client_id?: string | null;
  client_name_snapshot?: string | null;
  obra?: string;
  operator?: string | null;
  rate?: number | null;
  standby_hours?: number;
  cutoff_day?: number;
  conditions?: string | null;
  report_emails?: string[];
  monthly_projection?: number | null;
  start_date: string;
  end_date?: string | null;
};

export type RentalAssignmentUpdate = Partial<RentalAssignmentCreate> & { is_active?: boolean };

export type RentalReadingCreate = {
  assignment_id: string;
  date_from: string;
  date_to: string;
  horometer_start?: number | null;
  horometer_end?: number | null;
  hours?: number | null;
  unit_value?: number | null;
  receipt_number?: string | null;
  observations?: string | null;
  is_standby?: boolean;
  is_holiday?: boolean;
  has_invoice?: boolean;
  invoice_number?: string | null;
};

export type RentalReadingUpdate = Partial<Omit<RentalReadingCreate, "assignment_id">>;

export type RentalMaintenanceCreate = {
  date: string;
  horometer?: number | null;
  location?: string | null;
  fault?: string | null;
  service?: string | null;
  workshop?: string | null;
  kind?: "preventive" | "corrective";
  cost?: number | null;
  notes?: string | null;
};

export type RentalMaintenanceUpdate = Partial<RentalMaintenanceCreate>;

// ── Rental reports ────────────────────────────────────────────────────────────

export type RentalReportMachineItem = {
  machine_id: string;
  machine_code: string;
  machine_plate: string;
  machine_nickname: string | null;
  obra: string;
  assignment_id: string;
  total_hours: number;
  total_value: number;
  readings_count: number;
};

export type RentalReportClientBucket = {
  client_id: string | null;
  client_name: string;
  suggested_recipients: string[];
  suggested_cc: string[];
  machines: RentalReportMachineItem[];
  total_value: number;
  total_hours: number;
  last_sent_at: string | null;
  max_cutoff_day: number | null;
  cutoff_overdue: boolean;
};

export type RentalReportOverviewResponse = {
  date_from: string;
  date_to: string;
  clients: RentalReportClientBucket[];
};

export type RentalReportPreviewResponse = {
  subject: string;
  html: string;
};

export type RentalReportSendResponse = {
  id: string;
  status: string;
  subject: string;
  recipient_emails: string[];
  cc_emails: string[];
  sent_at: string;
};

export type RentalBillingConcept = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  default_qty: number;
  default_unit_value: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type RentalBillingConceptCreate = {
  name: string;
  description?: string | null;
  category?: string | null;
  default_qty?: number;
  default_unit_value?: number | null;
};

export type RentalBillingConceptUpdate = Partial<RentalBillingConceptCreate> & { is_active?: boolean };

export type RentalReportExtraItem = {
  concept_id?: string | null;
  name: string;
  description?: string | null;
  qty: number;
  unit_value: number;
  machine_id?: string | null;
};

// ── Rental Quotations ─────────────────────────────────────────────────────────

export type RentalQuotationItemSnapshot = {
  code?: string | null;
  model?: string | null;
  brand?: string | null;
  category?: string | null;
  plate?: string | null;
  image_url?: string | null;
  pdf_url?: string | null;
  description?: string | null;
  specs?: Array<{ label: string; value: string; icon?: string; order?: number }>;
  highlights?: Array<{ text: string; icon?: string; order?: number }>;
};

export type RentalQuotationItem = {
  catalog_machine_id?: string | null;
  rental_machine_id?: string | null;
  snapshot: RentalQuotationItemSnapshot;
  rate_hour: number;
  standby_hours?: number;
  standby_amount?: number | null;
  notes?: string | null;
};

export type RentalCatalogModel = {
  id: string;
  code: string;
  model: string;
  brand: string | null;
  category: string | null;
  image_url: string | null;
  slug: string | null;
  description: string | null;
  units_count: number;
  available_units_count: number;
};

export type RentalMachineAvailability = {
  machine: RentalMachineResponse;
  current_assignment_obra: string | null;
  current_assignment_client: string | null;
  is_available: boolean;
};

export type RentalQuotationConvertNewUnit = {
  plate: string;
  nickname?: string | null;
  engine_serial?: string | null;
  year?: number | null;
  notes?: string | null;
};

export type RentalQuotationConvertItemAssignment = {
  item_index: number;
  rental_machine_id?: string | null;
  new_unit?: RentalQuotationConvertNewUnit | null;
};

export type RentalQuotationExtraItem = {
  concept_id?: string | null;
  name: string;
  description?: string | null;
  qty: number;
  unit_value: number;
  machine_id?: string | null;
  is_optional?: boolean;
};

export type RentalQuotationConditions = {
  alquiler: string[];
  entrega: string[];
  credito: string[];
};

export type RentalQuotationStatus = "draft" | "sent" | "approved" | "rejected" | "lost" | "expired" | "converted";

export type RentalQuotationResponse = {
  id: string;
  number: string;
  client_id: string | null;
  client_name: string | null;
  client_document: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  project_name: string | null;
  items: RentalQuotationItem[];
  extra_items: RentalQuotationExtraItem[];
  conditions: RentalQuotationConditions;
  notes: string | null;
  includes_operator?: boolean;
  status: RentalQuotationStatus;
  valid_days: number;
  valid_until: string | null;
  issued_date: string;
  subtotal_hour: number | null;
  subtotal_standby: number | null;
  extras_total: number | null;
  total_estimated: number | null;
  page_url: string | null;
  pdf_url: string | null;
  email_sent: boolean;
  sent_at: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  lost_at: string | null;
  lost_reason: string | null;
  converted_assignment_id: string | null;
  converted_at: string | null;
  created_by_id: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  is_expired: boolean;
};

export type RentalQuotationMachinePreview = {
  code: string;
  model: string;
  brand: string;
  image_url: string | null;
  plate: string | null;
  rate_hour: number;
  standby_hours: number;
  standby_amount: number;
};

export type RentalQuotationListItem = {
  id: string;
  number: string;
  client_id: string | null;
  client_name: string | null;
  project_name: string | null;
  items_count: number;
  machines_summary: string;
  machines_preview: RentalQuotationMachinePreview[];
  status: RentalQuotationStatus;
  valid_until: string | null;
  sent_at: string | null;
  issued_date: string;
  subtotal_standby: number | null;
  extras_total: number | null;
  total_estimated: number | null;
  created_at: string;
  is_expired: boolean;
  created_by_id?: string | null;
  created_by_name?: string | null;
};

export type RentalQuotationCreate = {
  client_id?: string | null;
  client_name?: string | null;
  client_document?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  project_name?: string | null;
  items: RentalQuotationItem[];
  extra_items?: RentalQuotationExtraItem[];
  conditions?: RentalQuotationConditions | null;
  notes?: string | null;
  valid_days?: number;
  issued_date?: string | null;
  includes_operator?: boolean;
};

export type RentalQuotationUpdate = Partial<RentalQuotationCreate>;

export type RentalQuotationSendRequest = {
  recipient_emails: string[];
  cc_emails?: string[];
  subject?: string | null;
  note?: string | null;
  send_whatsapp?: boolean;
};

export type RentalQuotationSendHistoryItem = {
  id: string;
  quotation_id: string;
  sent_at: string;
  sent_by_id: string | null;
  sent_by_name: string | null;
  recipient_emails: string[];
  cc_emails: string[];
  subject: string;
  note: string | null;
  status: string;
  error: string | null;
};

export type LifeSheetSendRequest = {
  recipient_emails: string[];
  cc_emails?: string[];
  subject?: string | null;
  note?: string | null;
};

export type LifeSheetSendResponse = {
  id: string;
  machine_id: string;
  sent_at: string;
  recipient_emails: string[];
  cc_emails: string[];
  subject: string;
  status: string;
};

export type RentalConditionsTemplate = {
  alquiler: string[];
  entrega: string[];
  credito: string[];
  updated_at: string;
};

export type RentalMachineLastRate = {
  rate_hour: number | null;
  standby_hours: number | null;
  source: "quotation" | "reading" | null;
};

export type RentalReportLastSend = {
  id: string;
  client_id: string | null;
  date_from: string;
  date_to: string;
  recipient_emails: string[];
  cc_emails: string[];
  extra_items: Array<{
    concept_id?: string | null;
    name: string;
    description?: string | null;
    qty: number;
    unit_value: number;
    machine_id?: string | null;
  }>;
  note: string | null;
  sent_at: string;
};

export type RentalReportHistoryItem = {
  id: string;
  client_id: string | null;
  client_name: string | null;
  date_from: string;
  date_to: string;
  machine_ids: string[];
  recipient_emails: string[];
  cc_emails: string[];
  subject: string;
  note: string | null;
  status: string;
  error: string | null;
  sent_at: string;
  sent_by_id: string | null;
  sent_by_name: string | null;
  extra_items: Array<{
    concept_id?: string | null;
    name: string;
    description?: string | null;
    qty: number;
    unit_value: number;
    machine_id?: string | null;
  }>;
};

export const api = {
  auth: {
    login: (email: string, password: string, remember_me = false) =>
      request<{ access_token: string; refresh_token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, remember_me }),
      }),
  },
  users: {
    me: () => request<UserResponse>("/users/me"),
    list: () => request<UserResponse[]>("/users/"),
    create: (data: { first_name: string; last_name: string; email: string; role_id?: string; area_id?: string }) =>
      request<UserResponse>("/users/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: { first_name?: string; last_name?: string; is_active?: boolean; license_category?: string | null; license_number?: string | null }) =>
      request<UserResponse>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    remove: (id: string) => request<void>(`/users/${id}`, { method: "DELETE" }),
    assignRole: (id: string, role_id: string, area_id?: string) =>
      request<void>(`/users/${id}/roles`, { method: "POST", body: JSON.stringify({ role_id, area_id }) }),
    removeRole: (id: string, role_id: string, area_id?: string | null) => {
      const params = area_id ? `?area_id=${area_id}` : "";
      return request<void>(`/users/${id}/roles/${role_id}${params}`, { method: "DELETE" });
    },
    changePassword: (current_password: string, new_password: string) =>
      request<void>("/users/me/change-password", {
        method: "PATCH",
        body: JSON.stringify({ current_password, new_password }),
      }),
    setActions: (id: string, action_ids: string[]) =>
      request<UserResponse>(`/users/${id}/actions`, { method: "PUT", body: JSON.stringify({ action_ids }) }),
    setMenuItems: (id: string, menu_item_ids: string[]) =>
      request<UserResponse>(`/users/${id}/menu-items`, { method: "PUT", body: JSON.stringify({ menu_item_ids }) }),
  },
  roles: {
    list: () => request<RoleResponse[]>("/roles/"),
    create: (data: { name: string; description?: string }) =>
      request<RoleResponse>("/roles/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: { name?: string; description?: string }) =>
      request<RoleResponse>(`/roles/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    remove: (id: string) => request<void>(`/roles/${id}`, { method: "DELETE" }),
  },
  areas: {
    list: () => request<AreaResponse[]>("/areas/"),
    create: (data: { name: string; description?: string }) =>
      request<AreaResponse>("/areas/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: { name?: string; description?: string }) =>
      request<AreaResponse>(`/areas/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    remove: (id: string) => request<void>(`/areas/${id}`, { method: "DELETE" }),
  },
  permissions: {
    list: () => request<PermissionResponse[]>("/permissions/"),
    setUserPermissions: (userId: string, permissionIds: string[]) =>
      request<void>(`/permissions/users/${userId}/permissions`, {
        method: "PUT",
        body: JSON.stringify(permissionIds),
      }),
  },
  machineTypes: {
    list: () => request<MachineTypeResponse[]>("/machine-types/"),
    create: (data: { name: string; slug: string }) =>
      request<MachineTypeResponse>("/machine-types/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: { name?: string; is_active?: boolean }) =>
      request<MachineTypeResponse>(`/machine-types/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  },
  machines: {
    list: (filters?: MachineFilters) => {
      const params = new URLSearchParams();
      if (filters?.machine_type !== undefined) params.set("machine_type", filters.machine_type);
      if (filters?.category   !== undefined) params.set("category",    filters.category);
      if (filters?.featured   !== undefined) params.set("featured",    String(filters.featured));
      if (filters?.visible_web !== undefined) params.set("visible_web", String(filters.visible_web));
      const qs = params.toString();
      return request<MachineResponse[]>(`/machines/${qs ? `?${qs}` : ""}`);
    },
    get: (id: string) => request<MachineResponse>(`/machines/${id}`),
    create: (data: object) => request<MachineResponse>("/machines/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: object) => request<MachineResponse>(`/machines/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    refreshCosts: () => request<{
      checked: number; updated: number; skipped: number;
      trm_used: number; trm_policy: string;
      details: Array<{ machine_id: string; code: string; status: string; previous_cop?: number; new_cop?: number; delta?: number; reason?: string }>;
    }>("/machines/refresh-costs", { method: "POST" }),
    remove: (id: string) => request<void>(`/machines/${id}`, { method: "DELETE" }),
    toggleVisibility: (id: string) => request<MachineResponse>(`/machines/${id}/toggle-visibility`, { method: "PATCH" }),
    toggleFeatured:   (id: string) => request<MachineResponse>(`/machines/${id}/toggle-featured`,   { method: "PATCH" }),
    cloneTo:          (id: string, targetType: string) =>
      request<MachineResponse>(`/machines/${id}/clone-to?target_type=${encodeURIComponent(targetType)}`, { method: "POST" }),
    uploadImage: (id: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<MachineResponse>(`/machines/${id}/upload-image`, {
        method: "POST",
        body: form,
        headers: {},  // let browser set Content-Type with boundary
      });
    },
    uploadDocument: (id: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<MachineResponse>(`/machines/${id}/upload-document`, {
        method: "POST",
        body: form,
        headers: {},
      });
    },
    addImage: (id: string, file: File, setPrimary = false) => {
      const form = new FormData();
      form.append("file", file);
      const qs = setPrimary ? "?set_primary=true" : "";
      return request<MachineResponse>(`/machines/${id}/images${qs}`, {
        method: "POST",
        body: form,
        headers: {},
      });
    },
    setPrimaryImage: (machineId: string, imageId: string) =>
      request<MachineResponse>(`/machines/${machineId}/images/${imageId}/set-primary`, { method: "PATCH" }),
    deleteImage: (machineId: string, imageId: string) =>
      request<MachineResponse>(`/machines/${machineId}/images/${imageId}`, { method: "DELETE" }),
    listMedia: (machineId: string) =>
      request<MachineMediaResponse[]>(`/machines/${machineId}/media`),
    uploadMedia: (machineId: string, file: File, title?: string) => {
      const form = new FormData();
      form.append("file", file);
      const qs = title ? `?title=${encodeURIComponent(title)}` : "";
      return request<MachineMediaResponse>(`/machines/${machineId}/media${qs}`, {
        method: "POST",
        body: form,
        headers: {},
      });
    },
    deleteMedia: (machineId: string, mediaId: string) =>
      request<void>(`/machines/${machineId}/media/${mediaId}`, { method: "DELETE" }),
  },
  locations: {
    countries: () => request<CountryResponse[]>("/locations/countries"),
    states: (country_id?: number) => {
      const qs = country_id ? `?country_id=${country_id}` : "";
      return request<StateResponse[]>(`/locations/states${qs}`);
    },
    cities: (search?: string, state_id?: number, limit = 20) => {
      const params = new URLSearchParams();
      if (search)   params.set("search",   search);
      if (state_id) params.set("state_id", String(state_id));
      params.set("limit", String(limit));
      return request<CityResponse[]>(`/locations/cities?${params}`);
    },
  },
  economicActivities: {
    search: (search?: string, limit = 20) => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      params.set("limit", String(limit));
      return request<EconomicActivityResponse[]>(`/economic-activities/?${params}`);
    },
  },
  documentTypes: {
    list: () => request<DocumentTypeResponse[]>("/document-types/"),
  },
  clients: {
    list: (params?: { is_active?: boolean; search?: string }) => {
      const qs = new URLSearchParams();
      if (params?.is_active !== undefined) qs.set("is_active", String(params.is_active));
      if (params?.search)                  qs.set("search",    params.search);
      return request<ClientResponse[]>(`/clients/?${qs}`);
    },
    get:    (id: string) => request<ClientResponse>(`/clients/${id}`),
    create: (data: object) => request<ClientResponse>("/clients/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: object) => request<ClientResponse>(`/clients/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deactivate: (id: string) => request<void>(`/clients/${id}`, { method: "DELETE" }),
    addReference:          (id: string, data: object) => request<ClientResponse>(`/clients/${id}/commercial-references`, { method: "POST", body: JSON.stringify(data) }),
    removeReference:       (id: string, refId: string) => request<ClientResponse>(`/clients/${id}/commercial-references/${refId}`, { method: "DELETE" }),
    addLegalRep:           (id: string, data: object) => request<ClientResponse>(`/clients/${id}/legal-representatives`, { method: "POST", body: JSON.stringify(data) }),
    removeLegalRep:        (id: string, repId: string) => request<ClientResponse>(`/clients/${id}/legal-representatives/${repId}`, { method: "DELETE" }),
    addPartner:            (id: string, data: object) => request<ClientResponse>(`/clients/${id}/partners`, { method: "POST", body: JSON.stringify(data) }),
    removePartner:         (id: string, partnerId: string) => request<ClientResponse>(`/clients/${id}/partners/${partnerId}`, { method: "DELETE" }),
    addPep:                (id: string, data: object) => request<ClientResponse>(`/clients/${id}/pep`, { method: "POST", body: JSON.stringify(data) }),
    removePep:             (id: string, pepId: string) => request<ClientResponse>(`/clients/${id}/pep/${pepId}`, { method: "DELETE" }),
    uploadDocument: (id: string, file: File, label: string) => {
      const form = new FormData();
      form.append("file", file);
      form.append("label", label);
      return request<ClientResponse>(`/clients/${id}/documents`, { method: "POST", body: form, headers: {} });
    },
    removeDocument: (id: string, docId: string) => request<ClientResponse>(`/clients/${id}/documents/${docId}`, { method: "DELETE" }),
  },
  foreignTrade: {
    list: (params?: { is_active?: boolean; search?: string }) => {
      const qs = new URLSearchParams();
      if (params?.is_active !== undefined) qs.set("is_active", String(params.is_active));
      if (params?.search) qs.set("search", params.search);
      return request<MachineInfoResponse[]>(`/foreign-trade/?${qs}`);
    },
    get: (id: string) => request<MachineInfoResponse>(`/foreign-trade/${id}`),
    create: (data: object) =>
      request<MachineInfoResponse>("/foreign-trade/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: object) =>
      request<MachineInfoResponse>(`/foreign-trade/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deactivate: (id: string) => request<void>(`/foreign-trade/${id}`, { method: "DELETE" }),
    uploadDocument: (id: string, file: File, documentKey: string) => {
      const form = new FormData();
      form.append("file", file);
      form.append("document_key", documentKey);
      return request<MachineInfoResponse>(`/foreign-trade/${id}/documents`, {
        method: "POST",
        body: form,
        headers: {},
      });
    },
    removeDocument: (id: string, docId: string) =>
      request<MachineInfoResponse>(`/foreign-trade/${id}/documents/${docId}`, { method: "DELETE" }),
  },
  onboarding: {
    get:          (token: string) => request<OnboardingPublicResponse>(`/onboarding/${token}`),
    saveProgress: (token: string, data: OnboardingSaveProgress) => request<{ message: string }>(`/onboarding/${token}/save-progress`, { method: "POST", body: JSON.stringify(data) }),
    submit:       (token: string, data: OnboardingSubmit) => request<ClientResponse>(`/onboarding/${token}/submit`, { method: "POST", body: JSON.stringify(data) }),
    send:         (clientId: string) => request<SendOnboardingResponse>(`/clients/${clientId}/send-onboarding`, { method: "POST" }),
    uploadDocument: (token: string, documentKey: string, file: File) => {
      const form = new FormData();
      form.append("document_key", documentKey);
      form.append("file", file);
      return request<{ document_key: string; file_url: string; file_name: string }>(`/onboarding/${token}/upload-document`, { method: "POST", body: form });
    },
  },
  passwordReset: {
    forgot: (email: string) =>
      request<void>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
    reset: (token: string, new_password: string) =>
      request<void>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, new_password }),
      }),
  },
  payments: {
    list: (status?: string) => {
      const qs = status ? `?status=${status}` : "";
      return request<PaymentResponse[]>(`/payments/${qs}`);
    },
    get: (id: string) => request<PaymentResponse>(`/payments/${id}`),
    update: (id: string, data: object) =>
      request<PaymentResponse>(`/payments/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    match: (paymentId: string, txId: string) =>
      request<PaymentResponse>(`/payments/${paymentId}/match/${txId}`, { method: "POST" }),
    unmatch: (paymentId: string) =>
      request<PaymentResponse>(`/payments/${paymentId}/match`, { method: "DELETE" }),
    upload: (files: File[], payerName?: string, caption?: string) => {
      const form = new FormData();
      files.forEach((f) => form.append("files", f));
      if (payerName) form.append("payer_name", payerName);
      if (caption)   form.append("caption", caption);
      return request<PaymentResponse[]>("/payments/upload", { method: "POST", body: form });
    },
    reconciliation: () => request<ReconciliationItem[]>("/payments/reconciliation"),
    reconciliationExport: async (fromDate: string, toDate: string): Promise<Blob> => {
      const token = getToken();
      const res = await fetch(
        `${BASE_URL}/payments/reconciliation/export?from_date=${fromDate}&to_date=${toDate}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!res.ok) throw { status: res.status, detail: "Error generando reporte" };
      return res.blob();
    },
    bankTransactions: {
      list: (matched?: boolean) => {
        const qs = matched !== undefined ? `?matched=${matched}` : "";
        return request<BankTransactionResponse[]>(`/payments/bank-transactions/${qs}`);
      },
      upload: (file: File, filterDate?: string) => {
        const form = new FormData();
        form.append("file", file);
        const qs = filterDate ? `?filter_date=${filterDate}` : "";
        return request<UploadSummary>(`/payments/bank-transactions/upload${qs}`, { method: "POST", body: form });
      },
    },
  },
  traceability: {
    notes: (entityType: TraceabilityEntityType, entityId: string | number) =>
      request<NoteResponse[]>(`/traceability/${entityType}/${entityId}/notes`),
    createNote: (entityType: TraceabilityEntityType, entityId: string | number, data: { body: string; is_pinned?: boolean }) =>
      request<NoteResponse>(`/traceability/${entityType}/${entityId}/notes`, { method: "POST", body: JSON.stringify(data) }),
    updateNote: (entityType: TraceabilityEntityType, entityId: string | number, noteId: string, data: { body?: string; is_pinned?: boolean }) =>
      request<NoteResponse>(`/traceability/${entityType}/${entityId}/notes/${noteId}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteNote: (entityType: TraceabilityEntityType, entityId: string | number, noteId: string) =>
      request<void>(`/traceability/${entityType}/${entityId}/notes/${noteId}`, { method: "DELETE" }),
    tracking: (entityType: TraceabilityEntityType, entityId: string | number) =>
      request<TrackingResponse>(`/traceability/${entityType}/${entityId}/tracking`),
    updateTracking: (entityType: TraceabilityEntityType, entityId: string | number, data: { next_action_text?: string | null; next_action_at?: string | null }) =>
      request<TrackingResponse>(`/traceability/${entityType}/${entityId}/tracking`, { method: "PUT", body: JSON.stringify(data) }),
    timeline: (entityType: TraceabilityEntityType, entityId: string | number) =>
      request<TimelineEvent[]>(`/traceability/${entityType}/${entityId}/timeline`),
    myNextActions: (entityType?: TraceabilityEntityType) =>
      request<MyNextActionItem[]>(
        `/traceability/my-next-actions${entityType ? `?entity_type=${entityType}` : ""}`,
      ),
  },

  bot: {
    metrics: (params?: { date_from?: string; date_to?: string; quotation_type?: string; lead_type?: string }) => {
      const qs = new URLSearchParams();
      if (params?.date_from)      qs.set("date_from", params.date_from);
      if (params?.date_to)        qs.set("date_to",   params.date_to);
      if (params?.quotation_type) qs.set("quotation_type", params.quotation_type);
      if (params?.lead_type)      qs.set("lead_type", params.lead_type);
      const q = qs.toString();
      return request<BotMetrics>(`/bot/metrics${q ? `?${q}` : ""}`);
    },
    channelMetrics: (params?: { date_from?: string; date_to?: string; months?: number }) => {
      const qs = new URLSearchParams();
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to)   qs.set("date_to",   params.date_to);
      if (params?.months)    qs.set("months",    String(params.months));
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<ChannelMetricsResponse>(`/bot/dashboard-metrics/channels${suffix}`);
    },
    dashboardMetrics: (params?: { date_from?: string; date_to?: string }) => {
      const qs = new URLSearchParams();
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to)   qs.set("date_to",   params.date_to);
      const q = qs.toString();
      return request<DashboardMetrics>(`/bot/dashboard-metrics${q ? `?${q}` : ""}`);
    },
    monthlyClosedDetail: (month: string) =>
      request<{
        month: string;
        count: number;
        leads: Array<{
          lead_id: number;
          name: string | null;
          email: string | null;
          company: string | null;
          phone: string | null;
          created_at: string;
          first_closed_at: string;
          close_value: number | null;
          latest_quotation_number: string | null;
          latest_quotation_total: number | null;
          value_used_in_chart: number | null;
          value_source: string | null;
        }>;
      }>(`/bot/dashboard-metrics/monthly-closed-detail?month=${encodeURIComponent(month)}`),
    sessions: (params?: { phase?: string; bot_active?: boolean; is_active?: boolean; page?: number; page_size?: number }) => {
      const qs = new URLSearchParams();
      if (params?.phase !== undefined)      qs.set("phase",      params.phase);
      if (params?.bot_active !== undefined)  qs.set("bot_active", String(params.bot_active));
      if (params?.is_active !== undefined)   qs.set("is_active",  String(params.is_active));
      if (params?.page !== undefined)        qs.set("page",       String(params.page));
      if (params?.page_size !== undefined)   qs.set("page_size",  String(params.page_size));
      return request<PaginatedResponse<BotSessionListItem>>(`/bot/sessions?${qs}`);
    },
    session: (sessionId: string) => request<BotSessionDetail>(`/bot/sessions/${sessionId}`),
    patchSession: (sessionId: string, data: { bot_active?: boolean; assigned_advisor_id?: string }) =>
      request<BotSessionDetail>(`/bot/sessions/${sessionId}`, { method: "PATCH", body: JSON.stringify(data) }),
    sendMessage: (sessionId: string, content: string) =>
      request<BotMessageResponse>(`/bot/sessions/${sessionId}/messages`, { method: "POST", body: JSON.stringify({ content }) }),
    sendDocumentToPhone: (data: { phone_number: string; pdf_url: string; filename: string; caption?: string }) =>
      request<{ sent: boolean; phone_number: string }>(`/bot/wa/send-document`, { method: "POST", body: JSON.stringify(data) }),
    sendDocument: (sessionId: string, data: { pdf_url: string; filename: string; caption?: string }) =>
      request<{ sent: boolean }>(`/bot/sessions/${sessionId}/send-document`, { method: "POST", body: JSON.stringify(data) }),
    leads: (params?: { industry?: string; city?: string; client_type?: string; tier?: string; lead_type?: string; search?: string; date_from?: string; date_to?: string; page?: number; page_size?: number }) => {
      const qs = new URLSearchParams();
      if (params?.industry)    qs.set("industry",    params.industry);
      if (params?.city)        qs.set("city",        params.city);
      if (params?.client_type) qs.set("client_type", params.client_type);
      if (params?.tier)        qs.set("tier",        params.tier);
      if (params?.lead_type)   qs.set("lead_type",   params.lead_type);
      if (params?.search)      qs.set("search",      params.search);
      if (params?.date_from)   qs.set("date_from",   params.date_from);
      if (params?.date_to)     qs.set("date_to",     params.date_to);
      if (params?.page)        qs.set("page",        String(params.page));
      if (params?.page_size)   qs.set("page_size",   String(params.page_size));
      return request<PaginatedResponse<BotLeadResponse>>(`/bot/leads?${qs}`);
    },
    leadScore: (leadId: number) =>
      request<BotLeadResponse>(`/bot/leads/${leadId}/score`),
    scoringVariables: () =>
      request<ScoringVariable[]>("/bot/scoring/variables"),
    patchScoringVariable: (id: number, data: Partial<Pick<ScoringVariable, "display_name" | "is_active" | "sort_order">>) =>
      request<ScoringVariable>(`/bot/scoring/variables/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    patchScoringRule: (id: number, data: Partial<Pick<ScoringRule, "points" | "label" | "value_min" | "value_max" | "values_list">>) =>
      request<ScoringRule>(`/bot/scoring/rules/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    quotations: (params?: { status?: string; delivery_mode?: string; quotation_type?: string; date_from?: string; date_to?: string; page?: number; page_size?: number }) => {
      const qs = new URLSearchParams();
      if (params?.status)          qs.set("status",          params.status);
      if (params?.delivery_mode)   qs.set("delivery_mode",   params.delivery_mode);
      if (params?.quotation_type)  qs.set("quotation_type",  params.quotation_type);
      if (params?.date_from)       qs.set("date_from",       params.date_from);
      if (params?.date_to)         qs.set("date_to",         params.date_to);
      if (params?.page)            qs.set("page",            String(params.page));
      if (params?.page_size)       qs.set("page_size",       String(params.page_size));
      return request<PaginatedResponse<BotQuotationResponse>>(`/bot/quotations?${qs}`);
    },
    createManualQuotation: (data: ManualQuotationRequest) =>
      request<ManualQuotationResponse>("/quotations/generate", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    getTrmAverage: () =>
      request<{ year: number; average: number; sample_size: number; computed_at: string; is_fallback: boolean }>(
        "/exchange-rates/trm",
      ),
    getTrmDetail: () =>
      request<{
        year: number;
        average: number;
        sample_size: number;
        computed_at: string;
        is_fallback: boolean;
        min_value: number | null;
        max_value: number | null;
        amplitude: number | null;
        first_date: string | null;
        last_date: string | null;
        quarters: Record<string, number> | null;
      }>("/exchange-rates/trm/detail"),
    sendQuotationEmail: (
      quotationNumber: string,
      emails: string[],
      attachments: QuotationEmailAttachment[] = [],
    ) =>
      request<{ sent: boolean; emails: string[] }>(`/quotations/${quotationNumber}/send-email`, {
        method: "POST",
        body: JSON.stringify({ emails, attachments }),
      }),
    uploadQuotationAttachment: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<QuotationUploadAttachmentResponse>("/quotations/upload-attachment", {
        method: "POST",
        body: form,
        headers: {},
      });
    },
    regenerateQuotation: (quotationNumber: string, extra_emails: string[] = []) =>
      request<ManualQuotationResponse>(`/quotations/${quotationNumber}/regenerate`, {
        method: "POST",
        body: JSON.stringify({ extra_emails }),
      }),
    pipeline: (params?: { lead_type?: string; search?: string; date_from?: string; date_to?: string }) => {
      const qs = new URLSearchParams();
      if (params?.lead_type)  qs.set("lead_type",  params.lead_type);
      if (params?.search)     qs.set("search",     params.search);
      if (params?.date_from)  qs.set("date_from",  params.date_from);
      if (params?.date_to)    qs.set("date_to",    params.date_to);
      return request<PipelineColumnResponse[]>(`/bot/leads/pipeline?${qs}`);
    },
    patchLeadStage: (leadId: number, data: { stage: string; close_result?: string | null; close_value?: number | null; close_is_used?: boolean | null; note?: string }) =>
      request<BotLeadResponse>(`/bot/leads/${leadId}/stage`, { method: "PATCH", body: JSON.stringify(data) }),
    patchLeadInfo: (leadId: number, data: {
      name?: string | null;
      email?: string | null;
      phone_number?: string | null;
      company?: string | null;
      industry?: string | null;
      city?: string | null;
      equipment_interest?: string | null;
      budget_text?: string | null;
      timeline?: string | null;
    }) =>
      request<BotLeadResponse>(`/bot/leads/${leadId}`, { method: "PATCH", body: JSON.stringify(data) }),
    deactivateLead: (leadId: number) =>
      request<void>(`/bot/leads/${leadId}`, { method: "DELETE" }),
    getLead: (leadId: number) =>
      request<BotLeadResponse>(`/bot/leads/${leadId}`),
    leadStageHistory: (leadId: number) =>
      request<LeadStageHistoryResponse[]>(`/bot/leads/${leadId}/stage-history`),
    leadTypeHistory: (leadId: number) =>
      request<LeadTypeHistoryResponse[]>(`/bot/leads/${leadId}/lead-type-history`),
    // Shims legacy — delegan al namespace traceability con entity_type='bot_lead'
    leadNotes: (leadId: number) =>
      request<NoteResponse[]>(`/traceability/bot_lead/${leadId}/notes`),
    createLeadNote: (leadId: number, data: { body: string; is_pinned?: boolean }) =>
      request<NoteResponse>(`/traceability/bot_lead/${leadId}/notes`, { method: "POST", body: JSON.stringify(data) }),
    updateLeadNote: (leadId: number, noteId: string, data: { body?: string; is_pinned?: boolean }) =>
      request<NoteResponse>(`/traceability/bot_lead/${leadId}/notes/${noteId}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteLeadNote: (leadId: number, noteId: string) =>
      request<void>(`/traceability/bot_lead/${leadId}/notes/${noteId}`, { method: "DELETE" }),
    leadTracking: (leadId: number) =>
      request<TrackingResponse>(`/traceability/bot_lead/${leadId}/tracking`),
    updateLeadTracking: (leadId: number, data: { next_action_text?: string | null; next_action_at?: string | null }) =>
      request<TrackingResponse>(`/traceability/bot_lead/${leadId}/tracking`, { method: "PUT", body: JSON.stringify(data) }),
    leadTimeline: (leadId: number) =>
      request<TimelineEvent[]>(`/traceability/bot_lead/${leadId}/timeline`),
    myNextActions: () =>
      request<MyNextActionItem[]>(`/traceability/my-next-actions`),
    qualifyLead: (leadId: number, data: { num_machines?: number; payment_method?: string; role?: string; product_code?: string }) =>
      request<BotLeadResponse>(`/bot/leads/${leadId}/qualify`, { method: "POST", body: JSON.stringify(data) }),
    updateLeadChannel: (leadId: number, channel_id: number | null) =>
      request<BotLeadResponse>(`/bot/leads/${leadId}/channel`, {
        method: "PATCH",
        body: JSON.stringify({ channel_id }),
      }),
    createManualLead: (data: {
      channel_id: number;
      name?: string;
      phone_number?: string;
      email?: string;
      company?: string;
      equipment_interest?: string;
      notes?: string;
    }) => request<BotLeadResponse>(`/bot/leads`, { method: "POST", body: JSON.stringify(data) }),
  },

  leadChannels: {
    list: (only_active = false) =>
      request<LeadChannelResponse[]>(`/lead-channels${only_active ? "?only_active=true" : ""}`),
    create: (data: LeadChannelCreate) =>
      request<LeadChannelResponse>(`/lead-channels`, { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: LeadChannelUpdate) =>
      request<LeadChannelResponse>(`/lead-channels/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    remove: (id: number) =>
      request<void>(`/lead-channels/${id}`, { method: "DELETE" }),
  },

  advisors: {
    list: (params?: { team?: string; is_active?: boolean }) => {
      const qs = new URLSearchParams();
      if (params?.team) qs.set("team", params.team);
      if (params?.is_active !== undefined) qs.set("is_active", String(params.is_active));
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<AdvisorProfileResponse[]>(`/advisors${suffix}`);
    },
    create: (data: AdvisorProfileCreate) =>
      request<AdvisorProfileResponse>(`/advisors`, { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: AdvisorProfileUpdate) =>
      request<AdvisorProfileResponse>(`/advisors/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    remove: (id: number) =>
      request<AdvisorProfileResponse>(`/advisors/${id}`, { method: "DELETE" }),
    release: (id: number) =>
      request<ReleaseAdvisorResponse>(`/advisors/${id}/release`, { method: "POST" }),
    metrics: () =>
      request<AdvisorMetrics[]>(`/advisors/metrics`),
  },

  pqrs: {
    list: (params?: {
      status?: PqrsStatus;
      type?: PqrsType;
      motivo?: string;
      search?: string;
      date_from?: string;
      date_to?: string;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params?.status)    qs.set("status",    params.status);
      if (params?.type)      qs.set("type",      params.type);
      if (params?.motivo)    qs.set("motivo",    params.motivo);
      if (params?.search)    qs.set("search",    params.search);
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to)   qs.set("date_to",   params.date_to);
      if (params?.limit)     qs.set("limit",     String(params.limit));
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<PqrsListItem[]>(`/pqrs${suffix}`);
    },
    metrics: (params?: { date_from?: string; date_to?: string }) => {
      const qs = new URLSearchParams();
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to)   qs.set("date_to",   params.date_to);
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<PqrsMetrics>(`/pqrs/metrics${suffix}`);
    },
    get: (id: number) => request<PqrsDetail>(`/pqrs/${id}`),
    update: (id: number, data: PqrsUpdate) =>
      request<PqrsDetail>(`/pqrs/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    remove: (id: number) =>
      request<void>(`/pqrs/${id}`, { method: "DELETE" }),
  },
  quotations: {
    getPage: (quotationNumber: string) =>
      request<QuotationPageData>(`/cotizacion/${quotationNumber}`),
  },
  track: {
    clicks: () => request<EmailClickEvent[]>("/track/clicks"),
  },
  reviews: {
    list: (params?: { page?: number; page_size?: number }) => {
      const qs = new URLSearchParams();
      if (params?.page)      qs.set("page",      String(params.page));
      if (params?.page_size) qs.set("page_size", String(params.page_size));
      return request<PaginatedResponse<ReviewResponse>>(`/reviews/?${qs}`);
    },
    patch: (id: number, data: { show_as_testimonial?: boolean; reviewer_name?: string; reviewer_role?: string }) =>
      request<ReviewResponse>(`/reviews/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  },
  suppliers: {
    list: (params?: { is_active?: boolean; search?: string }) => {
      const qs = new URLSearchParams();
      if (params?.is_active !== undefined) qs.set("is_active", String(params.is_active));
      if (params?.search) qs.set("search", params.search);
      return request<SupplierResponse[]>(`/suppliers/?${qs}`);
    },
    get:    (id: string) => request<SupplierResponse>(`/suppliers/${id}`),
    create: (data: object) => request<SupplierResponse>("/suppliers/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: object) => request<SupplierResponse>(`/suppliers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deactivate: (id: string) => request<void>(`/suppliers/${id}`, { method: "DELETE" }),
  },
  machineOrders: {
    list: (params?: { is_active?: boolean; search?: string; year?: number; status?: string; supplier_id?: string }) => {
      const qs = new URLSearchParams();
      if (params?.is_active !== undefined) qs.set("is_active", String(params.is_active));
      if (params?.search)      qs.set("search",      params.search);
      if (params?.year)        qs.set("year",        String(params.year));
      if (params?.status)      qs.set("status",      params.status);
      if (params?.supplier_id) qs.set("supplier_id", params.supplier_id);
      return request<MachineOrderListResponse[]>(`/machine-orders/?${qs}`);
    },
    get:    (id: string) => request<MachineOrderDetailResponse>(`/machine-orders/${id}`),
    create: (data: object) => request<MachineOrderDetailResponse>("/machine-orders/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: object) => request<MachineOrderDetailResponse>(`/machine-orders/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deactivate: (id: string) => request<void>(`/machine-orders/${id}`, { method: "DELETE" }),
    addItem:    (orderId: string, data: object) => request<MachineOrderDetailResponse>(`/machine-orders/${orderId}/items`, { method: "POST", body: JSON.stringify(data) }),
    updateItem: (orderId: string, itemId: string, data: object) => request<MachineOrderDetailResponse>(`/machine-orders/${orderId}/items/${itemId}`, { method: "PATCH", body: JSON.stringify(data) }),
    removeItem: (orderId: string, itemId: string) => request<MachineOrderDetailResponse>(`/machine-orders/${orderId}/items/${itemId}`, { method: "DELETE" }),
    uploadMatricula: (orderId: string, itemId: string, file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return request<MachineOrderDetailResponse>(`/machine-orders/${orderId}/items/${itemId}/matricula`, { method: "POST", body: fd });
    },
    addPayment:    (orderId: string, data: object) => request<MachineOrderDetailResponse>(`/machine-orders/${orderId}/payments`, { method: "POST", body: JSON.stringify(data) }),
    updatePayment: (orderId: string, paymentId: string, data: object) => request<MachineOrderDetailResponse>(`/machine-orders/${orderId}/payments/${paymentId}`, { method: "PATCH", body: JSON.stringify(data) }),
    removePayment: (orderId: string, paymentId: string) => request<MachineOrderDetailResponse>(`/machine-orders/${orderId}/payments/${paymentId}`, { method: "DELETE" }),
  },
  appModules: {
    list: (includeInactive = false) =>
      request<AppModuleResponse[]>(`/app-modules/?include_inactive=${includeInactive}`),
    get: (id: string) => request<AppModuleResponse>(`/app-modules/${id}`),
    create: (data: { code: string; name: string; description?: string }) =>
      request<AppModuleResponse>("/app-modules/", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: { code?: string; name?: string; description?: string; is_active?: boolean }) =>
      request<AppModuleResponse>(`/app-modules/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deactivate: (id: string) => request<void>(`/app-modules/${id}`, { method: "DELETE" }),
    addAction: (moduleId: string, data: { code: string; name: string; description?: string }) =>
      request<AppModuleResponse>(`/app-modules/${moduleId}/actions`, { method: "POST", body: JSON.stringify(data) }),
    updateAction: (moduleId: string, actionId: string, data: { code?: string; name?: string; description?: string; is_active?: boolean }) =>
      request<AppModuleResponse>(`/app-modules/${moduleId}/actions/${actionId}`, { method: "PATCH", body: JSON.stringify(data) }),
    deactivateAction: (moduleId: string, actionId: string) =>
      request<AppModuleResponse>(`/app-modules/${moduleId}/actions/${actionId}`, { method: "DELETE" }),
  },
  prospecting: {
    prospects: (params?: { status?: string; min_score?: number; limit?: number; offset?: number }) => {
      const qs = new URLSearchParams();
      if (params?.status)    qs.set("status",    params.status);
      if (params?.min_score) qs.set("min_score", String(params.min_score));
      if (params?.limit)     qs.set("limit",     String(params.limit));
      if (params?.offset)    qs.set("offset",    String(params.offset));
      return request<ProspectResponse[]>(`/prospecting/prospects?${qs}`);
    },
    getProspect: (id: string) => request<ProspectResponse>(`/prospecting/prospects/${id}`),
    updateProspect: (id: string, data: ProspectUpdateRequest) =>
      request<ProspectResponse>(`/prospecting/prospects/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    messages: (prospectId: string) => request<ProspectMessageResponse[]>(`/prospecting/prospects/${prospectId}/messages`),
    logs: (limit = 20) => request<RunLogResponse[]>(`/prospecting/logs?limit=${limit}`),
    runScrape: () => request<RunResult>("/prospecting/run/scrape", { method: "POST" }),
    runFollowups: () => request<RunResult>("/prospecting/run/followups", { method: "POST" }),
    runTest: (max_results = 5) => request<RunResult>("/prospecting/run/test", { method: "POST", body: JSON.stringify({ max_results }) }),
    createProspect: (data: ProspectCreateRequest) =>
      request<ProspectResponse>("/prospecting/prospects", { method: "POST", body: JSON.stringify(data) }),
    draftOutreach: (prospect_ids: string[]) =>
      request<OutreachDraftItem[]>("/prospecting/outreach/draft", { method: "POST", body: JSON.stringify({ prospect_ids }) }),
    sendOutreach: (items: OutreachSendItem[]) =>
      request<OutreachSendResultItem[]>("/prospecting/outreach/send", { method: "POST", body: JSON.stringify({ items }) }),
  },
  spareParts: {
    list: (params?: { search?: string; category?: string; brand?: string; machine_id?: string; is_active?: boolean; page?: number; page_size?: number }) => {
      const qs = new URLSearchParams();
      if (params?.search      !== undefined) qs.set("search",      params.search);
      if (params?.category    !== undefined) qs.set("category",    params.category);
      if (params?.brand       !== undefined) qs.set("brand",       params.brand);
      if (params?.machine_id  !== undefined) qs.set("machine_id",  params.machine_id);
      if (params?.is_active   !== undefined) qs.set("is_active",   String(params.is_active));
      if (params?.page        !== undefined) qs.set("page",        String(params.page));
      if (params?.page_size   !== undefined) qs.set("page_size",   String(params.page_size));
      return request<PaginatedResponse<SparePart>>(`/spare-parts/parts?${qs}`);
    },
    create: (data: SparePartCreate) =>
      request<SparePart>("/spare-parts/parts", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: SparePartUpdate) =>
      request<SparePart>(`/spare-parts/parts/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    remove: (id: number) =>
      request<SparePart>(`/spare-parts/parts/${id}`, { method: "DELETE" }),

    requests: (params?: { status?: string; search?: string; date_from?: string; date_to?: string; page?: number; page_size?: number }) => {
      const qs = new URLSearchParams();
      if (params?.status    !== undefined) qs.set("status",    params.status);
      if (params?.search    !== undefined) qs.set("search",    params.search);
      if (params?.date_from !== undefined) qs.set("date_from", params.date_from);
      if (params?.date_to   !== undefined) qs.set("date_to",   params.date_to);
      if (params?.page      !== undefined) qs.set("page",      String(params.page));
      if (params?.page_size !== undefined) qs.set("page_size", String(params.page_size));
      return request<PaginatedResponse<SparePartRequest>>(`/spare-parts/requests?${qs}`);
    },
    requestsMetrics: (params?: { date_from?: string; date_to?: string }) => {
      const qs = new URLSearchParams();
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to)   qs.set("date_to",   params.date_to);
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<SparePartRequestsMetrics>(`/spare-parts/requests/metrics${suffix}`);
    },
    request: (id: number) =>
      request<SparePartRequest>(`/spare-parts/requests/${id}`),
    addRequestItem: (requestId: number, data: SparePartRequestItemCreate) =>
      request<SparePartRequestItem>(`/spare-parts/requests/${requestId}/items`, { method: "POST", body: JSON.stringify(data) }),
    updateRequestItem: (requestId: number, itemId: number, data: SparePartRequestItemUpdate) =>
      request<SparePartRequestItem>(`/spare-parts/requests/${requestId}/items/${itemId}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteRequestItem: (requestId: number, itemId: number) =>
      request<void>(`/spare-parts/requests/${requestId}/items/${itemId}`, { method: "DELETE" }),
    patchRequest: (id: number, data: SparePartRequestPatch) =>
      request<SparePartRequest>(`/spare-parts/requests/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteRequest: (id: number) =>
      request<void>(`/spare-parts/requests/${id}`, { method: "DELETE" }),
    suggestions: (requestId: number, limit = 6) =>
      request<SparePartSuggestion[]>(`/spare-parts/requests/${requestId}/suggestions?limit=${limit}`),
    pipeline: async (params?: { search?: string; date_from?: string; date_to?: string }): Promise<Record<string, SparePartRequest[]>> => {
      const qs = new URLSearchParams({ page_size: "500" });
      if (params?.search)    qs.set("search",    params.search);
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to)   qs.set("date_to",   params.date_to);
      const res = await request<PaginatedResponse<SparePartRequest>>(`/spare-parts/requests?${qs}`);
      const grouped: Record<string, SparePartRequest[]> = {};
      SPARE_PART_STAGES.forEach(s => { grouped[s] = []; });
      res.data.forEach(r => {
        const stage = SPARE_PART_STAGES.includes(r.status as SparePartStage)
          ? r.status
          : "solicitudes_recibidas";
        if (!grouped[stage]) grouped[stage] = [];
        grouped[stage].push(r);
      });
      return grouped;
    },
  },
  companyDocs: {
    listVehicles: () => request<VehicleOut[]>("/company-docs/vehicles"),
    createVehicle: (data: VehicleWritableFields & { plate: string; tipo: string }) =>
      request<VehicleOut>("/company-docs/vehicles", { method: "POST", body: JSON.stringify(data) }),
    updateVehicle: (id: number, data: VehicleWritableFields) =>
      request<VehicleOut>(`/company-docs/vehicles/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    deleteVehicle: (id: number) =>
      request<void>(`/company-docs/vehicles/${id}`, { method: "DELETE" }),
    uploadVehicleDoc: (id: number, docType: string, file: File) => {
      const form = new FormData(); form.append("file", file);
      return request<VehicleOut>(`/company-docs/vehicles/${id}/documents/${docType}`, { method: "POST", body: form, headers: {} });
    },
    deleteVehicleDoc: (vehicleId: number, docId: number) =>
      request<void>(`/company-docs/vehicles/${vehicleId}/documents/${docId}`, { method: "DELETE" }),

    listEmployees: () => request<EmployeeOut[]>("/company-docs/employees"),
    createEmployee: (data: Partial<Omit<EmployeeOut, "id" | "created_at" | "updated_at" | "documents">>) =>
      request<EmployeeOut>("/company-docs/employees", { method: "POST", body: JSON.stringify(data) }),
    updateEmployee: (id: number, data: Partial<Omit<EmployeeOut, "id" | "created_at" | "updated_at" | "documents">>) =>
      request<EmployeeOut>(`/company-docs/employees/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    deleteEmployee: (id: number) =>
      request<void>(`/company-docs/employees/${id}`, { method: "DELETE" }),
    uploadEmployeeDoc: (id: number, docType: string, file: File) => {
      const form = new FormData(); form.append("file", file);
      return request<EmployeeOut>(`/company-docs/employees/${id}/documents/${docType}`, { method: "POST", body: form, headers: {} });
    },
    deleteEmployeeDoc: (id: number, docType: string) =>
      request<void>(`/company-docs/employees/${id}/documents/${docType}`, { method: "DELETE" }),
  },
  vehicleInspections: {
    itemsCatalog: () => request<InspectionItemsCatalog>("/vehicle-inspections/items-catalog"),
    list: (params: { vehicle_id?: number; date_from?: string; date_to?: string } = {}) => {
      const qs = new URLSearchParams();
      if (params.vehicle_id !== undefined) qs.set("vehicle_id", String(params.vehicle_id));
      if (params.date_from) qs.set("date_from", params.date_from);
      if (params.date_to) qs.set("date_to", params.date_to);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return request<VehicleInspectionOut[]>(`/vehicle-inspections${suffix}`);
    },
    get: (id: number) => request<VehicleInspectionOut>(`/vehicle-inspections/${id}`),
    create: (data: VehicleInspectionCreate) =>
      request<VehicleInspectionOut>("/vehicle-inspections", { method: "POST", body: JSON.stringify(data) }),
    delete: (id: number) => request<void>(`/vehicle-inspections/${id}`, { method: "DELETE" }),
    uploadSignature: (file: File | Blob, filename = "signature.png") => {
      const form = new FormData();
      form.append("file", file, filename);
      return request<{ url: string }>("/vehicle-inspections/upload-signature", { method: "POST", body: form, headers: {} });
    },
    uploadPhoto: (inspectionId: number, file: File, description?: string) => {
      const form = new FormData();
      form.append("file", file);
      if (description) form.append("description", description);
      return request<InspectionPhotoOut>(`/vehicle-inspections/${inspectionId}/photos`, { method: "POST", body: form, headers: {} });
    },
    downloadPdf: (id: number) => downloadBlobAs(`/vehicle-inspections/${id}/pdf`, `inspeccion-vehiculo-${id}.pdf`),
    notifyEmail: (id: number) =>
      request<{ queued: boolean }>(`/vehicle-inspections/${id}/notify-email`, { method: "POST" }),
  },
  motoInspections: {
    itemsCatalog: () => request<InspectionItemsCatalog>("/moto-inspections/items-catalog"),
    list: (params: { vehicle_id?: number; date_from?: string; date_to?: string } = {}) => {
      const qs = new URLSearchParams();
      if (params.vehicle_id !== undefined) qs.set("vehicle_id", String(params.vehicle_id));
      if (params.date_from) qs.set("date_from", params.date_from);
      if (params.date_to) qs.set("date_to", params.date_to);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return request<MotoInspectionOut[]>(`/moto-inspections${suffix}`);
    },
    get: (id: number) => request<MotoInspectionOut>(`/moto-inspections/${id}`),
    create: (data: MotoInspectionCreate) =>
      request<MotoInspectionOut>("/moto-inspections", { method: "POST", body: JSON.stringify(data) }),
    delete: (id: number) => request<void>(`/moto-inspections/${id}`, { method: "DELETE" }),
    uploadSignature: (file: File | Blob, filename = "signature.png") => {
      const form = new FormData();
      form.append("file", file, filename);
      return request<{ url: string }>("/moto-inspections/upload-signature", { method: "POST", body: form, headers: {} });
    },
    uploadPhoto: (inspectionId: number, file: File, description?: string) => {
      const form = new FormData();
      form.append("file", file);
      if (description) form.append("description", description);
      return request<InspectionPhotoOut>(`/moto-inspections/${inspectionId}/photos`, { method: "POST", body: form, headers: {} });
    },
    downloadPdf: (id: number) => downloadBlobAs(`/moto-inspections/${id}/pdf`, `inspeccion-moto-${id}.pdf`),
    notifyEmail: (id: number) =>
      request<{ queued: boolean }>(`/moto-inspections/${id}/notify-email`, { method: "POST" }),
  },
  menuItems: {
    list: () => request<MenuItemResponse[]>("/menu-items"),
    myMenu: () => request<MenuItemResponse[]>("/menu/me"),
    create: (data: { label: string; icon?: string; path?: string; parent_id?: string; order_index?: number; group?: string }) =>
      request<MenuItemResponse>("/menu-items", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: { label?: string; icon?: string; path?: string; parent_id?: string; order_index?: number; group?: string; is_active?: boolean }) =>
      request<MenuItemResponse>(`/menu-items/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/menu-items/${id}`, { method: "DELETE" }),
    reorder: (orders: { id: string; order_index: number }[]) =>
      request<void>("/menu-items/reorder", { method: "POST", body: JSON.stringify({ orders }) }),
  },
  rental: {
    overview: (params?: { months?: number; only_active?: boolean }) => {
      const qs = new URLSearchParams();
      if (params?.months) qs.set("months", String(params.months));
      if (params?.only_active !== undefined) qs.set("only_active", String(params.only_active));
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<RentalMachineOverview[]>(`/rental/overview${suffix}`);
    },
    // Catálogo (modelos) de renta
    listCatalog: () =>
      request<RentalCatalogModel[]>(`/rental/catalog`),
    listUnitsByCatalog: (catalogMachineId: string) =>
      request<RentalMachineAvailability[]>(`/rental/catalog/${catalogMachineId}/units`),
    listAllUnitsAvailability: () =>
      request<RentalMachineAvailability[]>(`/rental/machines/availability`),

    listMachines: (only_active = true) =>
      request<RentalMachineResponse[]>(`/rental/machines?only_active=${only_active}`),
    getMachine: (id: string) => request<RentalMachineDetail>(`/rental/machines/${id}`),
    createMachine: (data: RentalMachineCreate) =>
      request<RentalMachineResponse>("/rental/machines", { method: "POST", body: JSON.stringify(data) }),
    updateMachine: (id: string, data: RentalMachineUpdate) =>
      request<RentalMachineResponse>(`/rental/machines/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteMachine: (id: string) => request<void>(`/rental/machines/${id}`, { method: "DELETE" }),
    getMachineLastRate: (machineId: string) =>
      request<RentalMachineLastRate>(`/rental/machines/${machineId}/last-rate`),

    listAssignments: (machineId: string) =>
      request<RentalAssignmentResponse[]>(`/rental/machines/${machineId}/assignments`),
    createAssignment: (machineId: string, data: RentalAssignmentCreate) =>
      request<RentalAssignmentResponse>(`/rental/machines/${machineId}/assignments`, { method: "POST", body: JSON.stringify(data) }),
    updateAssignment: (id: string, data: RentalAssignmentUpdate) =>
      request<RentalAssignmentResponse>(`/rental/assignments/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteAssignment: (id: string) => request<void>(`/rental/assignments/${id}`, { method: "DELETE" }),

    listReadings: (machineId: string, params?: { date_from?: string; date_to?: string }) => {
      const qs = new URLSearchParams();
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to) qs.set("date_to", params.date_to);
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<RentalReadingResponse[]>(`/rental/machines/${machineId}/readings${suffix}`);
    },
    readingPrefill: (assignmentId: string) =>
      request<RentalReadingPrefill>(`/rental/assignments/${assignmentId}/reading-prefill`),
    createReading: (data: RentalReadingCreate) =>
      request<RentalReadingResponse>("/rental/readings", { method: "POST", body: JSON.stringify(data) }),
    updateReading: (id: number, data: RentalReadingUpdate) =>
      request<RentalReadingResponse>(`/rental/readings/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteReading: (id: number) => request<void>(`/rental/readings/${id}`, { method: "DELETE" }),

    uploadReadingAttachment: (readingId: number, file: File, kind: string = "other") => {
      const form = new FormData();
      form.append("kind", kind);
      form.append("file", file);
      return request<RentalReadingAttachmentResponse>(`/rental/readings/${readingId}/attachments`, { method: "POST", body: form, headers: {} });
    },
    deleteReadingAttachment: (id: string) => request<void>(`/rental/reading-attachments/${id}`, { method: "DELETE" }),

    listMaintenances: (machineId: string) =>
      request<RentalMaintenanceResponse[]>(`/rental/machines/${machineId}/maintenances`),
    createMaintenance: (machineId: string, data: RentalMaintenanceCreate) =>
      request<RentalMaintenanceResponse>(`/rental/machines/${machineId}/maintenances`, { method: "POST", body: JSON.stringify(data) }),
    updateMaintenance: (id: string, data: RentalMaintenanceUpdate) =>
      request<RentalMaintenanceResponse>(`/rental/maintenances/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteMaintenance: (id: string) => request<void>(`/rental/maintenances/${id}`, { method: "DELETE" }),

    uploadMaintenanceAttachment: (maintenanceId: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<RentalMaintenanceAttachmentResponse>(`/rental/maintenances/${maintenanceId}/attachments`, { method: "POST", body: form, headers: {} });
    },
    deleteMaintenanceAttachment: (id: string) => request<void>(`/rental/maintenance-attachments/${id}`, { method: "DELETE" }),

    getLifeSheetPdf: async (machineId: string): Promise<Blob> => {
      let token = getToken();
      const opts: RequestInit = { method: "GET" };
      let res = await doFetch(`/rental/machines/${machineId}/life-sheet-pdf`, opts, token);
      if (res.status === 401) {
        const newToken = await tryRefresh();
        if (newToken) res = await doFetch(`/rental/machines/${machineId}/life-sheet-pdf`, opts, newToken);
        else throw { status: 401, detail: "Sesión expirada" };
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw { status: res.status, detail: body.detail ?? "Error descargando el PDF" };
      }
      return res.blob();
    },
    sendLifeSheet: (machineId: string, data: LifeSheetSendRequest) =>
      request<LifeSheetSendResponse>(`/rental/machines/${machineId}/life-sheet-send`, { method: "POST", body: JSON.stringify(data) }),

    reportsOverview: (date_from: string, date_to: string) =>
      request<RentalReportOverviewResponse>("/rental/reports/overview", {
        method: "POST", body: JSON.stringify({ date_from, date_to }),
      }),
    reportPreview: (data: { client_id?: string | null; client_name?: string | null; machine_ids: string[]; date_from: string; date_to: string; note?: string | null; reading_ids?: number[] | null; extra_items?: RentalReportExtraItem[] }) =>
      request<RentalReportPreviewResponse>("/rental/reports/preview", {
        method: "POST", body: JSON.stringify(data),
      }),
    reportPreviewPdf: async (data: { client_id?: string | null; client_name?: string | null; machine_ids: string[]; date_from: string; date_to: string; note?: string | null; reading_ids?: number[] | null; extra_items?: RentalReportExtraItem[] }): Promise<Blob> => {
      let token = getToken();
      const opts: RequestInit = { method: "POST", body: JSON.stringify(data) };
      let res = await doFetch("/rental/reports/preview-pdf", opts, token);
      if (res.status === 401) {
        const newToken = await tryRefresh();
        if (newToken) {
          res = await doFetch("/rental/reports/preview-pdf", opts, newToken);
        } else {
          clearTokens();
          window.location.href = "/";
          throw { status: 401, detail: "Sesión expirada" };
        }
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw { status: res.status, detail: body.detail ?? "Error generando el PDF" };
      }
      return res.blob();
    },
    reportSend: (data: { client_id?: string | null; client_name?: string | null; machine_ids: string[]; date_from: string; date_to: string; recipient_emails: string[]; cc_emails?: string[]; note?: string | null; reading_ids?: number[] | null; extra_items?: RentalReportExtraItem[]; include_life_sheet_machine_ids?: string[] }) =>
      request<RentalReportSendResponse>("/rental/reports/send", {
        method: "POST", body: JSON.stringify(data),
      }),
    reportLastSend: (clientId: string) =>
      request<RentalReportLastSend | null>(`/rental/reports/last-send?client_id=${encodeURIComponent(clientId)}`),
    reportSuggestedExtras: (params: { client_id?: string | null; machine_ids: string[]; date_from: string; date_to: string }) => {
      const qs = new URLSearchParams();
      if (params.client_id) qs.set("client_id", params.client_id);
      params.machine_ids.forEach(m => qs.append("machine_id", m));
      qs.set("date_from", params.date_from);
      qs.set("date_to", params.date_to);
      return request<RentalReportExtraItem[]>(`/rental/reports/suggested-extras?${qs}`);
    },
    reportsHistory: (params?: { client_id?: string; date_from?: string; date_to?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.client_id) qs.set("client_id", params.client_id);
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to)   qs.set("date_to",   params.date_to);
      if (params?.limit)     qs.set("limit",     String(params.limit));
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<RentalReportHistoryItem[]>(`/rental/reports/history${suffix}`);
    },

    // Catálogo de conceptos de facturación
    listBillingConcepts: (only_active = true) =>
      request<RentalBillingConcept[]>(`/rental/billing-concepts?only_active=${only_active}`),
    createBillingConcept: (data: RentalBillingConceptCreate) =>
      request<RentalBillingConcept>("/rental/billing-concepts", { method: "POST", body: JSON.stringify(data) }),
    updateBillingConcept: (id: string, data: RentalBillingConceptUpdate) =>
      request<RentalBillingConcept>(`/rental/billing-concepts/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteBillingConcept: (id: string) =>
      request<void>(`/rental/billing-concepts/${id}`, { method: "DELETE" }),

    // Cotizaciones de renta
    listQuotations: (params?: { status?: string; client_id?: string; search?: string; date_from?: string; date_to?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.status)    qs.set("status",    params.status);
      if (params?.client_id) qs.set("client_id", params.client_id);
      if (params?.search)    qs.set("search",    params.search);
      if (params?.date_from) qs.set("date_from", params.date_from);
      if (params?.date_to)   qs.set("date_to",   params.date_to);
      if (params?.limit)     qs.set("limit",     String(params.limit));
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<RentalQuotationListItem[]>(`/rental/quotations${suffix}`);
    },
    getQuotation: (id: string) => request<RentalQuotationResponse>(`/rental/quotations/${id}`),
    createQuotation: (data: RentalQuotationCreate) =>
      request<RentalQuotationResponse>("/rental/quotations", { method: "POST", body: JSON.stringify(data) }),
    updateQuotation: (id: string, data: RentalQuotationUpdate) =>
      request<RentalQuotationResponse>(`/rental/quotations/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    deleteQuotation: (id: string) => request<void>(`/rental/quotations/${id}`, { method: "DELETE" }),

    previewQuotationPdf: async (data: RentalQuotationCreate): Promise<Blob> => {
      let token = getToken();
      const opts: RequestInit = { method: "POST", body: JSON.stringify(data) };
      let res = await doFetch("/rental/quotations/preview-pdf", opts, token);
      if (res.status === 401) {
        const newToken = await tryRefresh();
        if (newToken) res = await doFetch("/rental/quotations/preview-pdf", opts, newToken);
        else throw { status: 401, detail: "Sesión expirada" };
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw { status: res.status, detail: body.detail ?? "Error generando el PDF" };
      }
      return res.blob();
    },

    getQuotationPdf: async (id: string): Promise<Blob> => {
      let token = getToken();
      const opts: RequestInit = { method: "GET" };
      let res = await doFetch(`/rental/quotations/${id}/pdf`, opts, token);
      if (res.status === 401) {
        const newToken = await tryRefresh();
        if (newToken) res = await doFetch(`/rental/quotations/${id}/pdf`, opts, newToken);
        else throw { status: 401, detail: "Sesión expirada" };
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw { status: res.status, detail: body.detail ?? "Error descargando el PDF" };
      }
      return res.blob();
    },

    sendQuotation: (id: string, data: RentalQuotationSendRequest) =>
      request<RentalQuotationSendHistoryItem>(`/rental/quotations/${id}/send`, { method: "POST", body: JSON.stringify(data) }),
    listQuotationSends: (id: string) =>
      request<RentalQuotationSendHistoryItem[]>(`/rental/quotations/${id}/sends`),

    approveQuotation: (id: string) =>
      request<RentalQuotationResponse>(`/rental/quotations/${id}/approve`, { method: "POST", body: "{}" }),
    revertApproval: (id: string) =>
      request<RentalQuotationResponse>(`/rental/quotations/${id}/revert-approval`, { method: "POST", body: "{}" }),
    rejectQuotation: (id: string, reason?: string) =>
      request<RentalQuotationResponse>(`/rental/quotations/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
    loseQuotation: (id: string, reason?: string) =>
      request<RentalQuotationResponse>(`/rental/quotations/${id}/lost`, { method: "POST", body: JSON.stringify({ reason }) }),
    convertQuotation: (
      id: string,
      data: {
        start_date?: string;
        cutoff_day?: number;
        obra?: string;
        operator?: string;
        item_assignments?: RentalQuotationConvertItemAssignment[];
      } = {},
    ) =>
      request<RentalQuotationResponse>(`/rental/quotations/${id}/convert`, { method: "POST", body: JSON.stringify({ cutoff_day: 30, ...data }) }),
    duplicateQuotation: (id: string) =>
      request<RentalQuotationResponse>(`/rental/quotations/${id}/duplicate`, { method: "POST", body: "{}" }),

    getQuotationConditionsTemplate: () =>
      request<RentalConditionsTemplate>("/rental/quotations-conditions-template"),
    updateQuotationConditionsTemplate: (data: Partial<RentalConditionsTemplate>) =>
      request<RentalConditionsTemplate>("/rental/quotations-conditions-template", { method: "PATCH", body: JSON.stringify(data) }),
  },

  serviceOrders: {
    metrics: () => request<ServiceOrderMetrics>(`/service-orders/metrics`),
    list: (params?: {
      status?: string;
      service_type?: string;
      technician_id?: string;
      client_id?: string;
      search?: string;
      date_from?: string;
      date_to?: string;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params?.status)         qs.set("status", params.status);
      if (params?.service_type)   qs.set("service_type", params.service_type);
      if (params?.technician_id)  qs.set("technician_id", params.technician_id);
      if (params?.client_id)      qs.set("client_id", params.client_id);
      if (params?.search)         qs.set("search", params.search);
      if (params?.date_from)      qs.set("date_from", params.date_from);
      if (params?.date_to)        qs.set("date_to", params.date_to);
      if (params?.limit)          qs.set("limit", String(params.limit));
      const suffix = qs.toString() ? `?${qs}` : "";
      return request<ServiceOrderListItem[]>(`/service-orders${suffix}`);
    },
    get: (id: number) => request<ServiceOrderDetail>(`/service-orders/${id}`),
    create: (data: ServiceOrderCreate) =>
      request<ServiceOrderDetail>(`/service-orders`, { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: ServiceOrderUpdate) =>
      request<ServiceOrderDetail>(`/service-orders/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    changeStatus: (id: number, status: ServiceStatus, note?: string) =>
      request<ServiceOrderDetail>(`/service-orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, note: note ?? null }),
      }),
    remove: (id: number) =>
      request<void>(`/service-orders/${id}`, { method: "DELETE" }),

    addPart: (orderId: number, data: { description: string; quantity?: number; unit_cost?: number; spare_part_id?: number | null }) =>
      request<ServiceOrderPart>(`/service-orders/${orderId}/parts`, { method: "POST", body: JSON.stringify(data) }),
    updatePart: (orderId: number, partId: number, data: { description?: string; quantity?: number; unit_cost?: number; spare_part_id?: number | null }) =>
      request<ServiceOrderPart>(`/service-orders/${orderId}/parts/${partId}`, { method: "PATCH", body: JSON.stringify(data) }),
    deletePart: (orderId: number, partId: number) =>
      request<void>(`/service-orders/${orderId}/parts/${partId}`, { method: "DELETE" }),

    uploadAttachment: (orderId: number, file: File, category: string = "otro") => {
      const form = new FormData();
      form.append("file", file);
      form.append("category", category);
      return request<ServiceOrderAttachment>(`/service-orders/${orderId}/attachments`, { method: "POST", body: form, headers: {} });
    },
    deleteAttachment: (orderId: number, attachmentId: number) =>
      request<void>(`/service-orders/${orderId}/attachments/${attachmentId}`, { method: "DELETE" }),

    downloadReportPdf: (orderId: number, orderNumber: string) =>
      downloadBlobAs(`/service-orders/${orderId}/report.pdf`, `reporte-servicio-${orderNumber}.pdf`),

    previewReportPdfUrl: async (orderId: number): Promise<string> => {
      const blob = await requestBlob(`/service-orders/${orderId}/report.pdf`);
      return URL.createObjectURL(blob);
    },

    sendReport: (orderId: number, body: { to: string[]; cc?: string[]; subject?: string; message?: string }) =>
      request<void>(`/service-orders/${orderId}/send-report`, {
        method: "POST",
        body: JSON.stringify(body),
      }),

    checklistTemplates: () => request<ChecklistTemplateInfo[]>(`/service-orders/checklist/templates`),

    applyChecklistTemplate: (orderId: number, template: string, replace: boolean = false) =>
      request<ServiceOrderDetail>(`/service-orders/${orderId}/checklist/apply-template`, {
        method: "POST",
        body: JSON.stringify({ template, replace }),
      }),

    addChecklistItem: (orderId: number, data: { label: string; note?: string; order_index?: number }) =>
      request<ServiceOrderChecklistItem>(`/service-orders/${orderId}/checklist`, {
        method: "POST",
        body: JSON.stringify(data),
      }),

    updateChecklistItem: (
      orderId: number, itemId: number,
      data: { label?: string; note?: string; is_done?: boolean; order_index?: number },
    ) =>
      request<ServiceOrderChecklistItem>(`/service-orders/${orderId}/checklist/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),

    deleteChecklistItem: (orderId: number, itemId: number) =>
      request<void>(`/service-orders/${orderId}/checklist/${itemId}`, { method: "DELETE" }),
  },
};
