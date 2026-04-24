export function toFrontmatter(data: Record<string, unknown> = {}): string {
    const entries = Object.entries(data).filter(
        ([, value]) => value !== undefined && value !== null && String(value).trim() !== ''
    );

    if (!entries.length) return '---\n---';

    const lines = entries.map(([key, value]) => `${key}: ${yamlValue(value)}`);
    return `---\n${lines.join('\n')}\n---`;
}

function yamlValue(value: unknown): string {
    if (Array.isArray(value)) {
        return `[${value.map(yamlScalar).join(', ')}]`;
    }
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return yamlScalar(value);
}

function yamlScalar(value: unknown): string {
    const s = String(value).replace(/\r?\n/g, ' ').trim();
    if (/^[a-zA-Z0-9_./:-]+$/.test(s)) return s;
    return JSON.stringify(s);
}
