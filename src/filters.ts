import type { Job } from "./ashby.js";

export interface JobFilters {
  keywords?: string[];          // every keyword must appear in title or description
  titleKeywords?: string[];     // any of these must appear in the title
  departments?: string[];       // case-insensitive exact-ish match on department
  teams?: string[];
  locations?: string[];         // matches primary or secondary location (substring)
  workplaceTypes?: ("OnSite" | "Remote" | "Hybrid")[];
  employmentTypes?: string[];   // FullTime, PartTime, Intern, Contract, Temporary
  remoteOnly?: boolean;
  publishedWithinDays?: number;
  maxYearsRequired?: number;    // drops jobs whose stated minimum experience exceeds this
  minSalary?: number;           // drops jobs whose salary max is below this (jobs with no salary are kept)
  includeUnlisted?: boolean;    // default false
}

const lc = (s: string) => s.toLowerCase();

/**
 * Heuristic: the smallest "N years" figure in the description (e.g. "5+ years of experience").
 * Ashby has no structured experience field, so this is best-effort.
 */
export function minYearsRequired(description: string): number | null {
  const matches = [...description.matchAll(/(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?(?:years?|yrs?)\b/gi)];
  const nums = matches.map((m) => Number(m[1])).filter((n) => n > 0 && n <= 40);
  return nums.length ? Math.min(...nums) : null;
}

export function applyFilters(jobs: Job[], f: JobFilters): Job[] {
  const now = Date.now();
  return jobs.filter((j) => {
    if (!j.isListed && !f.includeUnlisted) return false;

    const hay = lc(`${j.title}\n${j.description}`);
    if (f.keywords?.length && !f.keywords.every((k) => hay.includes(lc(k)))) return false;

    if (f.titleKeywords?.length && !f.titleKeywords.some((k) => lc(j.title).includes(lc(k)))) return false;

    if (f.departments?.length && !f.departments.some((d) => lc(j.department ?? "") === lc(d))) return false;
    if (f.teams?.length && !f.teams.some((t) => lc(j.team ?? "").includes(lc(t)))) return false;

    if (f.locations?.length) {
      const locs = j.allLocations.map(lc);
      if (!f.locations.some((l) => locs.some((x) => x.includes(lc(l))))) return false;
    }

    if (f.remoteOnly && !j.isRemote) return false;
    if (f.workplaceTypes?.length && !(j.workplaceType && f.workplaceTypes.includes(j.workplaceType as never))) return false;

    if (f.employmentTypes?.length && !f.employmentTypes.some((e) => lc(j.employmentType ?? "") === lc(e))) return false;

    if (f.publishedWithinDays !== undefined && j.publishedAt) {
      const ageDays = (now - Date.parse(j.publishedAt)) / 86_400_000;
      if (ageDays > f.publishedWithinDays) return false;
    }

    if (f.maxYearsRequired !== undefined) {
      const req = minYearsRequired(j.description);
      if (req !== null && req > f.maxYearsRequired) return false;
    }

    if (f.minSalary !== undefined && j.salaryMax !== null && j.salaryMax < f.minSalary) return false;

    return true;
  });
}
