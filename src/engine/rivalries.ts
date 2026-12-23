// Rivalidades regionais clássicas entre os 32 clubes originais do Professor FC

const RIVALRY_PAIRS: Array<[string, string, string]> = [
  ['guanabara-ac', 'metropolitano-sc', 'Clássico da Baía'],
  ['bandeirantes-ec', 'ouro-preto-fc', 'Clássico do Ouro'],
  ['planalto-central', 'serra-verde', 'Clássico do Planalto'],
  ['recife-norte', 'sol-nascente', 'Clássico do Litoral'],
  ['lagoa-nova', 'porto-seguro', 'Clássico das Águas'],
  ['marola-ac', 'ponte-nova', 'Clássico da Ponte'],
  ['pinhais-ac', 'araucarias-ec', 'Clássico dos Pinhais'],
  ['ferroviaria-vale', 'vale-do-aco', 'Clássico do Aço'],
  ['campina-real', 'sertao-unido', 'Clássico do Sertão'],
  ['rio-norte', 'estacao-central', 'Clássico da Estação'],
  ['juventude-serra', 'real-jardim', 'Clássico da Serra'],
];

const RIVALRY_MAP = new Map<string, string>();
for (const [a, b, name] of RIVALRY_PAIRS) {
  RIVALRY_MAP.set(`${a}|${b}`, name);
  RIVALRY_MAP.set(`${b}|${a}`, name);
}

export function getClassicName(clubAId: string, clubBId: string): string | null {
  return RIVALRY_MAP.get(`${clubAId}|${clubBId}`) ?? null;
}

export function isClassicMatch(clubAId: string, clubBId: string): boolean {
  return RIVALRY_MAP.has(`${clubAId}|${clubBId}`);
}
