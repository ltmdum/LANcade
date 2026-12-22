import { LOCAL_DOCS_PATH } from '@lancade/shared';

/** The merged shape of every value seen at one place in a case's payloads. */
interface Shape {
  /**
   * The JSON types seen other than objects and arrays, e.g. `string` or `null`, and
   * the media types of payloads that aren't JSON.
   */
  types: Set<string>;
  /** The objects seen: how many, and each key's shape with how many of them had it. */
  object?: { count: number; keys: Map<string, { count: number; shape: Shape }> };
  /** The arrays seen: every element merged into one shape, or null while every array was empty. */
  array?: { element: Shape | null };
}

/** A key that is a server ID, such as a player's, which a shape writes as `<id>`. */
const SERVER_ID = /^[0-9a-f]{16}$/;

/** A key a shape writes without quotes. */
const NAME = /^[A-Za-z_$][\w$]*$|^<id>$/;

/** The order a shape lists the types it has seen in. */
const TYPE_ORDER = ['string', 'number', 'boolean', 'object', 'array', 'null'];

/** What a shape writes for a payload that isn't JSON and has no media type, such as a 204's. */
const NO_MEDIA_TYPE = '(no media type)';

/** The routes with a part that varies, and the pattern a payload key names each by. */
const ROUTE_PATTERNS: [RegExp, string][] = [
  [/^\/p\/[^/]+$/, '/p/:key'],
  [/^\/gm\/[^/]+$/, '/gm/:key'],
  [/^\/assets\/./, '/assets/*'],
  [new RegExp(`^${LOCAL_DOCS_PATH}/.`), `${LOCAL_DOCS_PATH}/*`],
];

/** Routes outside the parity contract, whose replies no shape records. */
const UNRECORDED = new Set(['POST /__test/clock']);

/**
 * The payload key of a reply: its method, route pattern and status. Every other
 * path is its own pattern.
 * @param method The request's method.
 * @param path The request's path and query.
 * @param status The reply's status.
 * @returns The key, e.g. `GET /p/:key 200`, or null for a reply no shape records.
 */
export function replyKey(method: string, path: string, status: number): string | null {
  const pathname = path.split('?')[0];
  const route = ROUTE_PATTERNS.find(([pattern]) => pattern.test(pathname))?.[1] ?? pathname;
  return UNRECORDED.has(`${method} ${route}`) ? null : `${method} ${route} ${status}`;
}

/**
 * The shapes of the payloads one case read, each merged with the others that have
 * the same payload key.
 */
export class PayloadShapes {
  private readonly shapes = new Map<string, Shape>();
  private readonly leftOut = new Map<string, string>();

  /**
   * Merge a JSON payload into its key's shape.
   * @param key The payload key: method, route pattern and status, or the event's name.
   * @param value The parsed payload.
   */
  addJson(key: string, value: unknown): void {
    this.shapes.set(key, mergeValue(this.shapes.get(key), value));
  }

  /**
   * Merge a payload that isn't JSON into its key's shape, which records only its media type.
   * @param key The payload key.
   * @param mediaType The media type, without parameters such as `charset`, or null if it has none.
   */
  addMediaType(key: string, mediaType: string | null): void {
    const shape = this.shapes.get(key) ?? { types: new Set() };
    shape.types.add(mediaType ?? NO_MEDIA_TYPE);
    this.shapes.set(key, shape);
  }

  /**
   * Leave a key out of the case's shapes, when no fixture or read pick can make its
   * shape the same on every run.
   * @param key The payload key.
   * @param reason Why its shape can't be made stable.
   */
  leaveOut(key: string, reason: string): void {
    if (!reason.trim()) throw new Error(`Leaving ${key} out of the shapes needs a reason.`);
    this.leftOut.set(key, reason);
  }

  /**
   * Write every key's shape, sorted by key, as the case's snapshot shows it.
   * @returns The shapes, one key after another, or `''` if the case read no payload.
   */
  render(): string {
    const keys = [...new Set([...this.shapes.keys(), ...this.leftOut.keys()])].sort();
    return keys.map((key) => {
      const reason = this.leftOut.get(key);
      return `${key}: ${reason === undefined ? renderShape(this.shapes.get(key)!, '') : `left out (${reason})`}`;
    }).join('\n');
  }
}

/**
 * Merge one value into the shape of the values seen at its place.
 * @param shape The shape so far, if any value was seen there before.
 * @param value The value.
 * @returns The merged shape.
 */
function mergeValue(shape: Shape = { types: new Set() }, value: unknown): Shape {
  if (Array.isArray(value)) {
    shape.array ??= { element: null };
    for (const item of value) shape.array.element = mergeValue(shape.array.element ?? undefined, item);
  } else if (value !== null && typeof value === 'object') {
    mergeObject(shape.object ??= { count: 0, keys: new Map() }, value);
  } else {
    shape.types.add(value === null ? 'null' : typeof value);
  }
  return shape;
}

/**
 * Merge one object into the shape of the objects seen at its place, counting each
 * key once, and every server ID as the one key `<id>`.
 * @param object The objects' shape so far.
 * @param value The object.
 */
function mergeObject(object: NonNullable<Shape['object']>, value: object): void {
  object.count++;
  const items = new Map<string, unknown[]>();
  for (const [key, item] of Object.entries(value)) {
    const name = SERVER_ID.test(key) ? '<id>' : key;
    items.set(name, [...(items.get(name) ?? []), item]);
  }
  for (const [name, values] of items) {
    const entry = object.keys.get(name) ?? { count: 0, shape: { types: new Set() } };
    entry.count++;
    for (const item of values) entry.shape = mergeValue(entry.shape, item);
    object.keys.set(name, entry);
  }
}

/**
 * Write a shape as a TypeScript-like type.
 * @param shape The shape.
 * @param indent The indent of the line it starts on.
 * @returns The type, e.g. `string | null`.
 */
function renderShape(shape: Shape, indent: string): string {
  return renderTypes(shape, indent).join(' | ');
}

/**
 * Write each type a shape has seen.
 * @param shape The shape.
 * @param indent The indent of the line it starts on.
 * @returns The JSON types in `TYPE_ORDER`, then any media types.
 */
function renderTypes(shape: Shape, indent: string): string[] {
  const jsonTypes = TYPE_ORDER.flatMap((type) => {
    if (type === 'object') return shape.object ? [renderObject(shape.object, indent)] : [];
    if (type === 'array') return shape.array ? [renderArray(shape.array.element, indent)] : [];
    return shape.types.has(type) ? [type] : [];
  });
  return [...jsonTypes, ...[...shape.types].filter((type) => !TYPE_ORDER.includes(type)).sort()];
}

/**
 * Write an array's shape: its elements' type, or `[]` if every array was empty.
 * @param element The elements' shape, or null if there were none.
 * @param indent The indent of the line it starts on.
 * @returns The array type, e.g. `(string | number)[]`.
 */
function renderArray(element: Shape | null, indent: string): string {
  if (!element) return '[]';
  const types = renderTypes(element, indent);
  return types.length > 1 ? `(${types.join(' | ')})[]` : `${types[0]}[]`;
}

/**
 * Write an object's shape, one key per line, marking keys some objects lacked as optional.
 * @param object The objects seen.
 * @param indent The indent of the line it starts on.
 * @returns The object type.
 */
function renderObject(object: NonNullable<Shape['object']>, indent: string): string {
  if (object.keys.size === 0) return '{}';
  const inner = `${indent}  `;
  const lines = [...object.keys.keys()].sort().map((name) => {
    const entry = object.keys.get(name)!;
    const key = NAME.test(name) ? name : JSON.stringify(name);
    return `${inner}${key}${entry.count < object.count ? '?' : ''}: ${renderShape(entry.shape, inner)}`;
  });
  return `{\n${lines.join('\n')}\n${indent}}`;
}
