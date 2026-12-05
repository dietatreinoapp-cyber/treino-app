// Persist only saved session identifiers, scoped to the signed-in account.
export function nutritionDeliveryQueue(userId: string, storage: Pick<Storage, "getItem" | "setItem">) {
  const key = `nutrition-delivery:${userId}`;
  const read = (): string[] => {
    try {
      const value: unknown = JSON.parse(storage.getItem(key) ?? "[]");
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 128) : [];
    } catch { return []; }
  };
  const write = (ids: string[]) => { try { storage.setItem(key, JSON.stringify(ids)); } catch { /* Storage may be unavailable. */ } };
  return {
    read,
    add: (id: string) => write([...new Set([...read(), id])]),
    remove: (id: string) => write(read().filter(value => value !== id)),
  };
}