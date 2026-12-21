import { FileText, Image } from "lucide-react";

// Único listado de tipos de documento de una máquina (comercio exterior).
// Compartido entre InfoMaquinasPage (listado/resumen) y MachineInfoDrawer
// (carga de archivos) — las keys deben coincidir exactamente con
// DOCUMENT_KEYS en coninmaq-api/app/modules/foreign_trade/schemas.py.
export const DOCUMENT_SLOTS = [
  { key: "lonking_contract",       label: "Contrato Lonking",           icon: FileText, accept: ".pdf,.doc,.docx" },
  { key: "gps_certificate",        label: "Certificado GPS",            icon: FileText, accept: ".pdf,.doc,.docx" },
  { key: "runt_registration",      label: "Registro RUNT",              icon: FileText, accept: ".pdf,.doc,.docx" },
  { key: "import_declaration_doc", label: "Declaración de Importación", icon: FileText, accept: ".pdf,.doc,.docx" },
  { key: "machine_plate_photo",    label: "Foto Plaqueta Máquina",      icon: Image,    accept: "image/*" },
  { key: "engine_plate_photo",     label: "Foto Plaqueta Motor",        icon: Image,    accept: "image/*" },
  { key: "machine_registration",   label: "Matrícula",                  icon: FileText, accept: ".pdf,.doc,.docx" },
  { key: "invoice",                label: "Factura",                    icon: FileText, accept: ".pdf,.doc,.docx" },
] as const;
