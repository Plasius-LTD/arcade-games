/** Internal review context, supplied by the authenticated host; never an access token. */
export function readPrismRecoveryIdentity(dataset: Readonly<Record<string, string | undefined>> = {}, edition?: "board") {
  if (dataset.arcadeReview === undefined && dataset.reviewScope === undefined) {
    return edition === "board" ? { databaseName: "plasius-prism-board-development-v2-1", scope: "private-prism-board-v2-1" }
      : { databaseName: "plasius-prism-development-v1", scope: "private-prism-playtest-v1" };
  }
  if (dataset.arcadeReview !== "1" || !/^[a-f0-9]{64}$/.test(dataset.reviewScope ?? "")) {
    throw new TypeError("Review context unavailable");
  }
  return edition === "board" ? { databaseName: "plasius-prism-board-review-v2-1", scope: `board-review-v2-1-${dataset.reviewScope}` }
    : { databaseName: "plasius-prism-review-v1", scope: `review-${dataset.reviewScope}` };
}
