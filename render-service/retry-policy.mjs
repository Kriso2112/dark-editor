export const MAX_RENDER_ATTEMPTS = 3;

export function canRetryRender(job) {
  return Boolean(
    job &&
    job.status === "failed" &&
    Number.isSafeInteger(job.attempts) &&
    job.attempts >= 0 &&
    job.attempts < MAX_RENDER_ATTEMPTS
  );
}

export function retryLimitMessage(job) {
  if (!job || job.status !== "failed") return "Można ponowić tylko nieudane zadanie.";
  if (!Number.isSafeInteger(job.attempts) || job.attempts >= MAX_RENDER_ATTEMPTS) {
    return "Osiągnięto limit " + MAX_RENDER_ATTEMPTS + " prób renderowania. Utwórz nowe zadanie po usunięciu przyczyny błędu.";
  }
  return null;
}
