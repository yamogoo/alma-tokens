export function stableValue(value: unknown): string {
    if (value === undefined)
        return 'undefined';
    if (Array.isArray(value))
        return `[${value.map(stableValue).join(',')}]`;
    if (value && typeof value === 'object')
        return `{${Object.keys(value).filter(key => (value as Record<string, unknown>)[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${stableValue((value as Record<string, unknown>)[key])}`).join(',')}}`;
    return JSON.stringify(value);
}
export const sameValue = (a: unknown, b: unknown) => stableValue(a) === stableValue(b);
