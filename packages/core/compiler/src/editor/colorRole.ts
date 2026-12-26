/** Explicit source setting. An absent role in an incomplete export is not this opt-out. */
export const NO_COLOR_ROLE='none';
export const isUnassignedColorRole=(role:string)=>role.trim().toLowerCase()===NO_COLOR_ROLE;

const colorRoleDescriptions = new Map<string, string>([
  ['accent', 'Expresses the product’s visual identity and emphasizes key content, selected elements and prominent actions.'],
  ['action', 'Identifies interactive elements and actionable content, including buttons, links and control indicators.'],
  ['neutral', 'Provides the visual foundation for surfaces, text, icons, borders and everyday controls.'],
  ['danger', 'Communicates errors, destructive actions and critical conditions that require attention.'],
  ['success', 'Communicates successful outcomes, completed operations and positive system states.'],
  ['warning', 'Communicates potential problems, risks and conditions that require caution.'],
  ['info', 'Communicates informational messages, contextual guidance and system updates.'],
]);

export function describeColorRole(role: string): string {
  if (isUnassignedColorRole(role)) return 'A primitive palette available for use without a semantic role.';
  return colorRoleDescriptions.get(role.trim().toLowerCase()) ?? 'A custom color role defined by the project.';
}

export const cleanRolePath = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, "-")
    .replace(/\/+|\.+/g, "/")
    .replace(/^\/|\/$/g, "");
