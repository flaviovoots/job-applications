// The question before Delete forever, shared by the Trash list and the
// trash detail page.
export function purgeMessage({
  company,
  role,
}: {
  company: string;
  role: string;
}): string {
  return `Delete "${company} – ${role}" forever? This can't be undone.`;
}
