"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const ALICUOTAS = ["21", "10.5", "27", "5", "2.5", "0"];

export default function PreciosUsdProducto({
  productoId,
  mayoristaInicial,
  minoristaInicial,
}: {
  productoId: string;
  mayoristaInicial: number | null;
  minoristaInicial: number | null;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [mayorista, setMayorista] = useState(mayoristaInicial != null ? String(mayoristaInicial) : "");
  const [minorista, setMinorista] = useState(minoristaInicial != null ? String(minoristaInicial) : "");
  const [alicuota, setAlicuota] = useState("21");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    supabase
      .from("productos")
      .select("alicuota_iva")
      .eq("id", productoId)
      .single()
      .then(({ data }) => {
        if (data?.alicuota_iva != null) setAlicuota(String(Number(data.alicuota_iva)));
      });
  }, [productoId]);

  async function guardar() {
    setGuardando(true);
    const { error } = await supabase
      .from("productos")
      .update({
        precio_mayorista_usd: mayorista === "" ? null : Number(mayorista),
        precio_minorista_usd: minorista === "" ? null : Number(minorista),
        alicuota_iva: Number(alicuota),
      })
      .eq("id", productoId);
    setGuardando(false);
    if (error) alert("Error al guardar: " + error.message);
    else router.refresh();
  }

  return (
    <div className="card space-y-4">
      <div>
        <p className="text-sm font-medium text-neutral-500">Precios en dólares (U$D) e IVA</p>
        <p className="text-xs text-neutral-400">
          Los precios en U$D se usan al armar un presupuesto en dólares, tal cual, sin cotización. Si quedan vacíos, el producto sale
          sin precio y lo cargás a mano. La alícuota de IVA se va a usar en las facturas.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label>
          <span className="mb-1 block text-sm font-medium">Mayorista (U$D)</span>
          <input type="number" step="0.01" className="input no-spinner" value={mayorista} onChange={(e) => setMayorista(e.target.value)} />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Minorista (U$D)</span>
          <input type="number" step="0.01" className="input no-spinner" value={minorista} onChange={(e) => setMinorista(e.target.value)} />
        </label>
        <label>
          <span className="mb-1 block text-sm font-medium">Alícuota de IVA</span>
          <select className="input" value={alicuota} onChange={(e) => setAlicuota(e.target.value)}>
            {ALICUOTAS.map((a) => (
              <option key={a} value={a}>
                {a === "0" ? "0% (exento / no gravado)" : `${a}%`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button onClick={guardar} disabled={guardando} className="btn-primary">
        {guardando ? "Guardando..." : "Guardar"}
      </button>
    </div>
  );
}
