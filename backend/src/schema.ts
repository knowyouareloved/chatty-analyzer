// The model provider accepts a subset of JSON Schema for structured output. This turns the
// core's schema into that subset, so that a keyword added there cannot break every request.
type Json = Record<string, unknown>;

/** Keywords passed on as they are. Everything else (lengths, ranges, patterns, $schema, ...) is
 *  left out: the device checks the narrative anyway. */
const KEEP = ['type', 'enum', 'const', 'description', 'required', '$ref'] as const;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const mapValues = (o: Json): Json => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toProviderSchema(v)]));

export function toProviderSchema(schema: unknown): Json {
  if (!isObject(schema)) throw new TypeError('a JSON Schema must be an object');
  const out: Json = {};
  for (const key of KEEP) if (schema[key] !== undefined) out[key] = schema[key];
  if (isObject(schema.$defs)) out.$defs = mapValues(schema.$defs);
  const variants = schema.anyOf ?? schema.oneOf;
  if (Array.isArray(variants)) out.anyOf = variants.map(toProviderSchema);
  if (isObject(schema.items)) out.items = toProviderSchema(schema.items);
  if (isObject(schema.properties)) {
    out.properties = mapValues(schema.properties);
    // Objects must be closed: the provider refuses a schema that leaves this open.
    out.additionalProperties = false;
  }
  return out;
}
