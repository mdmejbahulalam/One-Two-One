/** Variables a proposal template may use. Unknown variables are left as typed. */
export interface TemplateVars {
  'client.name': string;
  'workspace.name': string;
  today: string;
}

export const TEMPLATE_VARIABLES = ['client.name', 'workspace.name', 'today'] as const;

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);
}

/**
 * Replaces {{client.name}}, {{workspace.name}} and {{today}} (spaces inside the braces are
 * allowed). Values are HTML-escaped, so a client named "<script>" stays text wherever the
 * result ends up.
 */
export function renderTemplate(text: string, vars: TemplateVars): string {
  return text.replace(/\{\{\s*([a-z.]+)\s*\}\}/g, (match, name: string) =>
    (TEMPLATE_VARIABLES as readonly string[]).includes(name)
      ? escapeHtml(vars[name as keyof TemplateVars])
      : match,
  );
}
