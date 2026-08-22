export function getDb(): never {
  throw new Error("JOB X-RAY is configured for device-local storage; D1 is not enabled.");
}
