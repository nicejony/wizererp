"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

export default function RemitenteManager() {
  const supabase = createClient();
  const [id, setId] = useState<string | null>(null);
  const [razonSocial, setRazonSocial] = useState("");
  const [cuit, setCuit] = useState("");
  const [direccion, setDireccion] = useState("");
  const [telefono, setTelefono] = useState("");
  const [condicionIva, setCondicionIva] = useState("Responsable Inscripto");
  const [ingresosBrutos, setIngresosBrutos] = useState("");
  const [inicioActividades, setInicioActividades] = useState("");
  const [domicilioFiscal, setDomicilioFiscal] = useState("");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    supabase
      .from("remitente")
      .select("*")
      .limit(1)
      .single()
      .then(({ data }) => {
        if (data) {
          setId(data.id);
          setRazonSocial(data.razon_social ?? "");
          setCuit(data.cuit ?? "");
          setDireccion(data.direccion ?? "");
          setTelefono(data.telefono ?? "");
          setCondicionIva(data.condicion_iva ?? "Responsable Inscripto");
          setIngresosBrutos(data.ingresos_brutos ?? "");
          setInicioActividades(data.inicio_actividades ?? "");
          setDomicilioFiscal(data.domicilio_fiscal ?? "");
        }
        setCargando(false);
      });
  }, []);

  async function guardar() {
    if (!id) return;
    setGuardando(true);
    const { error } = await supabase
      .from("remitente")
      .update({
        razon_social: razonSocial || null,
        cuit: cuit || null,
        direccion: direccion || null,
        telefono: telefono || null,
        condicion_iva: condicionIva || null,
        ingresos_brutos: ingresosBrutos || null,
        inicio_actividades: inicioActividades || null,
        domicilio_fiscal: domicilioFiscal || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    setGuardando(false);
    if (error) alert("Error al guardar: " + error.message);
  }

  if (cargando) return null;

  return (
    <div className="card space-y-4">
      <p className="text-sm font-medium text-neutral-500">Datos del remitente y datos fiscales</p>
      <p className="text-xs text-neutral-400">
        Los datos de contacto aparecen en el Remito y en el cartel de expreso. Los datos fiscales se van a usar en las facturas.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label>
          <span className="mb-1 block text-sm font-medium">Razón social / Nombre</span>
          <input className="input" value={razonSocial} onChange={(e) => setRazonSocial(e.target.value)} />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">CUIT / Documento</span>
          <input className="input" value={cuit} onChange={(e) => setCuit(e.target.value)} />
        </label>
        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium">Dirección (para envíos)</span>
          <input className="input" value={direccion} onChange={(e) => setDireccion(e.target.value)} />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Teléfono</span>
          <input className="input" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        </label>
      </div>

      <div className="border-t border-neutral-100 pt-4">
        <p className="mb-3 text-sm font-medium text-neutral-500">Datos fiscales</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label>
            <span className="mb-1 block text-sm font-medium">Condición frente al IVA</span>
            <select className="input" value={condicionIva} onChange={(e) => setCondicionIva(e.target.value)}>
              <option value="Responsable Inscripto">Responsable Inscripto</option>
              <option value="Monotributista">Monotributista</option>
              <option value="Exento">Exento</option>
            </select>
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Ingresos Brutos (N°)</span>
            <input className="input" value={ingresosBrutos} onChange={(e) => setIngresosBrutos(e.target.value)} />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Inicio de actividades</span>
            <input type="date" className="input" value={inicioActividades} onChange={(e) => setInicioActividades(e.target.value)} />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Domicilio fiscal</span>
            <input className="input" value={domicilioFiscal} onChange={(e) => setDomicilioFiscal(e.target.value)} />
          </label>
        </div>
      </div>

      <button onClick={guardar} disabled={guardando} className="btn-primary">
        {guardando ? "Guardando..." : "Guardar"}
      </button>
    </div>
  );
}
