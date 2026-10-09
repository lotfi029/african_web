// Types for scripts/contract-manifest.mjs, so the kernel spec can import it.
export interface ContractRoute {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: string[];
  response?: string[];
}
export const ROUTES: ContractRoute[];
export const KERNEL_WRITE_FIELDS: Record<string, string[]>;
