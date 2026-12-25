export type Gender = 'M' | 'F' | '';

const TITLE = /^dra?(?:\.\s*|\s+)/i;

/** "Dra. Maria" -> "Maria" */
export function stripTitle(name: string): string {
  return name.replace(TITLE, '');
}

/** Descobre pelo tratamento já escrito no nome: "Dra." = mulher, "Dr." = homem. */
export function genderFromName(name: string): Gender {
  if (/^dra(?:\.|\s)/i.test(name)) return 'F';
  if (/^dr(?:\.|\s)/i.test(name)) return 'M';
  return '';
}

export function withTitle(gender: Gender, name: string): string {
  const base = stripTitle(name);
  return gender ? `${gender === 'F' ? 'Dra.' : 'Dr.'} ${base}` : base;
}
