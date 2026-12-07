export function soloDigitos(c?: string | null): string {
  return String(c ?? "").replace(/\D/g, "");
}

// Valida el formato del CUIT/CUIL (11 dígitos y dígito verificador). No comprueba que el CUIT exista en ARCA.
export function cuitValido(c?: string | null): boolean {
  const d = soloDigitos(c);
  if (d.length !== 11) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const suma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
  let verificador = 11 - (suma % 11);
  if (verificador === 11) verificador = 0;
  if (verificador === 10) verificador = 9;
  return verificador === Number(d[10]);
}
