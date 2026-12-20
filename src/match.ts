import type { Job } from "./ashby.js";
import { minYearsRequired } from "./filters.js";

export interface CandidateProfile {
  skills: string[];             // e.g. ["Java", "Spring Boot", "Kafka", "AWS"]
  targetRoles?: string[];       // e.g. ["Backend Engineer", "Software Engineer"]
  yearsExperience?: number;
  preferredLocations?: string[];
  remoteOk?: boolean;
  minSalary?: number;
}

export interface MatchResult {
  job: Job;
  score: number;                // 0–100
  matchedSkills: string[];
  missingSkills: string[];
  reasons: string[];
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word, case-insensitive test so "Go" does not match "good". */
function mentions(text: string, term: string): boolean {
  const re = new RegExp(`(^|[^a-z0-9+#])${escapeRe(term.toLowerCase())}($|[^a-z0-9+#])`, "i");
  return re.test(text);
}

/** Score how well a job fits a candidate profile. Weights: skills 50, role 20, experience 15, location 10, salary 5. */
export function scoreJob(job: Job, p: CandidateProfile): MatchResult {
  const text = `${job.title}\n${job.description}`;
  const reasons: string[] = [];

  // Skills (50)
  const skills = [...new Set(p.skills.map((s) => s.trim()).filter(Boolean))];
  const matchedSkills = skills.filter((s) => mentions(text, s));
  const missingSkills = skills.filter((s) => !matchedSkills.includes(s));
  const skillScore = skills.length ? (matchedSkills.length / skills.length) * 50 : 0;
  if (matchedSkills.length) reasons.push(`Matches ${matchedSkills.length}/${skills.length} of your skills`);

  // Role (20)
  let roleScore = 0;
  const roles = p.targetRoles ?? [];
  if (roles.length) {
    const titleLc = job.title.toLowerCase();
    const hit = roles.find((r) => r.toLowerCase().split(/\s+/).filter((w) => w.length > 2).every((w) => titleLc.includes(w)));
    if (hit) {
      roleScore = 20;
      reasons.push(`Title matches target role "${hit}"`);
    }
  }

  // Experience (15)
  let expScore = 15;
  const req = minYearsRequired(job.description);
  if (req !== null && p.yearsExperience !== undefined) {
    if (p.yearsExperience >= req) reasons.push(`Requires ~${req}+ years; you have ${p.yearsExperience}`);
    else {
      expScore = 0;
      reasons.push(`Requires ~${req}+ years; you have ${p.yearsExperience}`);
    }
  }

  // Location (10)
  let locScore = 0;
  if (job.isRemote && p.remoteOk) {
    locScore = 10;
    reasons.push("Remote role");
  } else if (p.preferredLocations?.length) {
    const locs = job.allLocations.map((l) => l.toLowerCase());
    const hit = p.preferredLocations.find((pl) => locs.some((l) => l.includes(pl.toLowerCase())));
    if (hit) {
      locScore = 10;
      reasons.push(`Located in ${hit}`);
    }
  } else {
    locScore = 5; // no preference given: neutral
  }

  // Salary (5)
  let salScore = 0;
  if (p.minSalary !== undefined && job.salaryMax !== null) {
    if (job.salaryMax >= p.minSalary) {
      salScore = 5;
      reasons.push("Salary range meets your minimum");
    } else reasons.push("Salary range is below your minimum");
  } else salScore = 2; // unknown: partial credit

  const score = Math.round(skillScore + roleScore + expScore + locScore + salScore);
  return { job, score, matchedSkills, missingSkills, reasons };
}

export function rankJobs(jobs: Job[], p: CandidateProfile): MatchResult[] {
  return jobs.map((j) => scoreJob(j, p)).sort((a, b) => b.score - a.score);
}
