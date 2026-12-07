import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { traerTodo } from "@/lib/traerTodo";
import { cuitValido } from "@/lib/cuit";

export default async function DatosFiscalesPage() {
  const supabase = createClient();
  const clientes = await traerTodo<any>((d, h) =>
    supabase.from("clientes").select("id, nombre, empresa, cuit, condicion_iva").eq("activo", true).order("nombre").order("id").range(d, h)
  );

  // Para poder facturar, cada cliente necesita condición frente al IVA y, si no es consumidor final, un CUIT válido
  const filas = clientes
    .map((c) => {
      const problemas: string[] = [];
      const condicion = (c.condicion_iva ?? "").trim();
      const cuit = (c.cuit ?? "").trim();
      if (!condicion) {
        problemas.push("Falta la condición frente al IVA");
      } else if (condicion === "Consumidor Final") {
        if (cuit) problemas.push("Figura como Consumidor Final pero tiene CUIT: ¿es Responsable Inscripto o Monotributista?");
      } else {
        if (!cuit) problemas.push("Falta el CUIT");
        else if (!cuitValido(cuit)) problemas.push("El CUIT no es válido (revisá los números)");
      }
      return { ...c, problemas };
    })
    .filter((c) => c.problemas.length > 0);

  return (
    <div className="max-w-4xl">
      <Link href="/clientes" className="text-xs text-neutral-400 hover:underline">
        ← Volver a Clientes
      </Link>
      <h1 className="mb-2 mt-1 text-2xl font-semibold">Datos fiscales de clientes</h1>
      <p className="mb-6 text-sm text-neutral-500">
        Para poder facturar, cada cliente necesita su condición frente al IVA y, si no es consumidor final, un CUIT válido.{" "}
        {filas.length === 0
          ? "Todos los clientes están en orden."
          : `${filas.length} de ${clientes.length} clientes necesitan revisión.`}
      </p>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-neutral-100 bg-neutral-50 text-left text-neutral-500">
            <tr>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">CUIT</th>
              <th className="px-4 py-3">Condición IVA</th>
              <th className="px-4 py-3">Qué revisar</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {filas.map((c) => (
              <tr key={c.id} className="border-b border-neutral-50 align-top hover:bg-neutral-50/60">
                <td className="px-4 py-3 font-medium">
                  {c.nombre} {c.empresa && <span className="font-normal text-neutral-400">({c.empresa})</span>}
                </td>
                <td className="px-4 py-3 font-mono text-xs">{c.cuit || "—"}</td>
                <td className="px-4 py-3">{c.condicion_iva || "—"}</td>
                <td className="px-4 py-3">
                  {c.problemas.map((p: string, i: number) => (
                    <p key={i} className="text-xs text-amber-700">
                      {p}
                    </p>
                  ))}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/clientes/${c.id}`} className="text-xs text-violet-600 hover:underline">
                    editar
                  </Link>
                </td>
              </tr>
            ))}
            {filas.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-neutral-400">
                  No hay clientes para revisar. 🎉
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
