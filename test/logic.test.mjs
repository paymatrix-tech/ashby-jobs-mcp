import { test } from "node:test";
import assert from "node:assert/strict";
import { minYearsRequired, applyFilters } from "../dist/filters.js";
import { scoreJob } from "../dist/match.js";

const job = (over = {}) => ({
  board: "demo", id: "1", title: "Senior Backend Engineer", location: "Remote - US",
  allLocations: ["Remote - US"], department: "Engineering", team: "Platform",
  employmentType: "FullTime", workplaceType: "Remote", isRemote: true, isListed: true,
  publishedAt: new Date().toISOString(),
  description: "We need 5+ years of experience with Java, Spring Boot and Kafka.",
  jobUrl: null, applyUrl: null, salaryMin: 150000, salaryMax: 200000, compensationSummary: null,
  ...over,
});

test("minYearsRequired reads the smallest years figure", () => {
  assert.equal(minYearsRequired("Requires 5+ years of experience, 8 years preferred"), 5);
  assert.equal(minYearsRequired("3-5 years of Go"), 3);
  assert.equal(minYearsRequired("No requirement stated"), null);
});

test("unlisted jobs are dropped by default", () => {
  assert.equal(applyFilters([job({ isListed: false })], {}).length, 0);
  assert.equal(applyFilters([job({ isListed: false })], { includeUnlisted: true }).length, 1);
});

test("maxYearsRequired and remoteOnly filters", () => {
  assert.equal(applyFilters([job()], { maxYearsRequired: 3 }).length, 0);
  assert.equal(applyFilters([job()], { maxYearsRequired: 5 }).length, 1);
  assert.equal(applyFilters([job({ isRemote: false, workplaceType: "OnSite" })], { remoteOnly: true }).length, 0);
});

test("salary filter keeps jobs without salary data", () => {
  assert.equal(applyFilters([job({ salaryMax: null })], { minSalary: 300000 }).length, 1);
  assert.equal(applyFilters([job({ salaryMax: 100000 })], { minSalary: 300000 }).length, 0);
});

test("skill matching uses whole words, so 'Go' does not match 'good'", () => {
  const j = job({ description: "Good communication skills and Java." });
  const r = scoreJob(j, { skills: ["Go", "Java"] });
  assert.deepEqual(r.matchedSkills, ["Java"]);
  assert.deepEqual(r.missingSkills, ["Go"]);
});

test("experience shortfall zeroes the experience score", () => {
  const ok = scoreJob(job(), { skills: [], yearsExperience: 6 });
  const short = scoreJob(job(), { skills: [], yearsExperience: 2 });
  assert.ok(ok.score > short.score);
  assert.ok(short.reasons.some((x) => x.includes("you have 2")));
});

test("findUserForKey accepts only a key whose hash is listed", async () => {
  const { findUserForKey, hashKey } = await import("../dist/auth.js");
  const records = `alice:${hashKey("ajm_alice")},bob:${hashKey("ajm_bob")}`;
  assert.equal(findUserForKey("ajm_alice", records), "alice");
  assert.equal(findUserForKey("ajm_bob", records), "bob");
  assert.equal(findUserForKey("ajm_mallory", records), null);
  assert.equal(findUserForKey(undefined, records), null);
  assert.equal(findUserForKey("ajm_alice", undefined), null);
});
