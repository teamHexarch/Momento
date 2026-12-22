/**
 * How many people have asked to join an album you host and still wait for your answer. (The server's own `waiting` is
 * something else: guests who haven't added a photo yet, for the reminder in Album settings.) No imports: pure.
 */
export const asking = (a: { requests?: readonly { status: string }[] }) => (a.requests ?? []).filter((r) => r.status === 'pending').length;
