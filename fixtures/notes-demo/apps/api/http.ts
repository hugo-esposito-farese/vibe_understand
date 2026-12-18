export type Reply = { status: number; body: unknown }

export const ok = (body: unknown, status = 200): Reply => ({ status, body })
export const created = (body: unknown, status = 201): Reply => ({ status, body })
export const invalid = (status: number, errors: string[]): Reply => ({ status, body: { errors } })
