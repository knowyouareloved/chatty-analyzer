// A validator for the small subset of JSON Schema that narrativeJsonSchema uses, so the tests
// can check real values against the schema without adding a dependency.
type Schema = {
  type?: string; properties?: Record<string, Schema>; required?: readonly string[]; enum?: readonly unknown[];
  anyOf?: readonly Schema[]; items?: Schema; additionalProperties?: boolean;
};

/** The list of problems; empty when the value matches. */
export function validate(schema: unknown, value: unknown, at = '$'): string[] {
  const s = schema as Schema;
  if (s.anyOf) return s.anyOf.some((option) => validate(option, value, at).length === 0) ? [] : [`${at}: matches no option`];
  const errors: string[] = [];
  if (s.enum && !s.enum.includes(value)) errors.push(`${at}: not one of ${JSON.stringify(s.enum)}`);
  switch (s.type) {
    case 'string': if (typeof value !== 'string') errors.push(`${at}: not a string`); break;
    case 'number': if (typeof value !== 'number') errors.push(`${at}: not a number`); break;
    case 'integer': if (!Number.isInteger(value)) errors.push(`${at}: not an integer`); break;
    case 'array':
      if (!Array.isArray(value)) errors.push(`${at}: not an array`);
      else if (s.items) value.forEach((v, i) => errors.push(...validate(s.items, v, `${at}[${i}]`)));
      break;
    case 'object': {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) { errors.push(`${at}: not an object`); break; }
      const obj = value as Record<string, unknown>;
      for (const key of s.required ?? []) if (!(key in obj)) errors.push(`${at}.${key}: missing`);
      for (const [key, v] of Object.entries(obj)) {
        const sub = s.properties?.[key];
        if (sub) errors.push(...validate(sub, v, `${at}.${key}`));
        else if (s.additionalProperties === false) errors.push(`${at}.${key}: not allowed`);
      }
      break;
    }
  }
  return errors;
}
