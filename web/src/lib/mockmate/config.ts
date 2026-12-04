/** MockMate module is optional in deploy envs without the Python service. */
export function isMockMateEnabled(): boolean {
  const raw = process.env.NEXT_PUBLIC_MOCKMATE_ENABLED;
  if (raw === undefined || raw === '') return true;
  return !/^(0|false|no|off)$/i.test(String(raw).trim());
}