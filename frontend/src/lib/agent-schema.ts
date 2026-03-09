export type AgentFieldType = 'string' | 'number' | 'boolean';

export interface AgentField {
  name: string;
  type: AgentFieldType;
  description: string;
}

export type StructuredValue = string | number | boolean;
export type StructuredValues = Record<string, StructuredValue>;

const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function createEmptyField(): AgentField {
  return {
    name: '',
    type: 'string',
    description: '',
  };
}

export function isValidFieldName(value: string): boolean {
  return IDENTIFIER_PATTERN.test(value.trim());
}

export function validateFieldList(fields: AgentField[], label: string): string {
  if (fields.length === 0) return `${label} must include at least one field`;

  const names = new Set<string>();
  for (const field of fields) {
    if (!field.name.trim() || !field.description.trim()) {
      return 'All fields must include a name and description';
    }
    if (!isValidFieldName(field.name)) {
      return 'Field names must use letters, numbers, and underscores only, and cannot start with a number';
    }
    if (names.has(field.name.trim())) {
      return `${label} field names must be unique`;
    }
    names.add(field.name.trim());
  }

  return '';
}

export function formatFieldLabel(name: string): string {
  return name.replace(/_/g, ' ');
}

export function summarizeSchema(fields: AgentField[]): string {
  if (fields.length === 0) return 'No fields';
  return fields.map(field => `${field.name} (${field.type})`).join(', ');
}

export function coerceStructuredValue(type: AgentFieldType, raw: string): StructuredValue {
  if (type === 'number') return raw === '' ? 0 : Number(raw);
  if (type === 'boolean') return raw === 'true';
  return raw;
}

export function stringifyStructuredValues(values: StructuredValues): string {
  return JSON.stringify(values, null, 2);
}
