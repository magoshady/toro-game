import type { User } from "@/lib/db/schema";

export class Forbidden extends Error {
  constructor() {
    super("Forbidden");
  }
}

export type SessionUser = Pick<User, "id" | "username" | "role">;

export function assertAdmin<T extends SessionUser>(user: T | null): T {
  if (!user || user.role !== "admin") throw new Forbidden();
  return user;
}
