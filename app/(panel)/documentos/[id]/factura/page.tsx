import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import FacturaPreview from "@/components/FacturaPreview";

export default async function FacturaPreviewPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: documento } = await supabase.from("documentos").select("*, clientes(*)").eq("id", params.id).single();
  if (!documento) notFound();

  const { data: items } = await supabase
    .from("documento_items")
    .select("id, cantidad, subtotal, producto_variantes(color, productos(codigo, nombre, alicuota_iva))")
    .eq("documento_id", params.id)
    .order("id");

  const { data: emisor } = await supabase.from("remitente").select("*").limit(1).single();

  return <FacturaPreview documento={documento} items={items ?? []} emisor={emisor} />;
}