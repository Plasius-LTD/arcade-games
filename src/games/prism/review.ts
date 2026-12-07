/** Internal review context, supplied by the authenticated host; never an access token. */
export function readPrismRecoveryIdentity(dataset: Readonly<Record<string, string | undefined>> = {}) {
  if (dataset.arcadeReview === undefined && dataset.reviewScope === undefined) {
    return { databaseName: "plasius-prism-development-v1", scope: "private-prism-playtest-v1" };
  }
  if (dataset.arcadeReview !== "1" || !/^[a-f0-9]{64}$/.test(dataset.reviewScope ?? "")) {
    throw new TypeError("Review context unavailable");
  }
  return { databaseName: "plasius-prism-review-v1", scope: `review-${dataset.reviewScope}` };
}
