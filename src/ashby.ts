// Client for Ashby's public job posting API.
// GET https://api.ashbyhq.com/posting-api/job-board/{boardName}?includeCompensation=true|false
// Apply (optional, needs an admin API key with candidatesWrite):
// POST https://api.ashbyhq.com/applicationForm.submit

const BASE = "https://api.ashbyhq.com";
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface Address {
  addressLocality?: string;
  addressRegion?: string;
  addressCountry?: string;
}

export interface CompensationComponent {
  compensationType: string;
  interval: string;
  currencyCode: string | null;
  minValue: number | null;
  maxValue: number | null;
}

export interface RawJob {
  id?: string;
  title: string;
  location?: string;
  secondaryLocations?: { location: string; address?: { postalAddress?: Address } }[];
  department?: string;
  team?: string;
  isListed?: boolean;
  isRemote?: boolean;
  workplaceType?: "OnSite" | "Remote" | "Hybrid" | string;
  employmentType?: string;
  publishedAt?: string;
  descriptionPlain?: string;
  descriptionHtml?: string;
  address?: { postalAddress?: Address };
  jobUrl?: string;
  applyUrl?: string;
  compensation?: {
    compensationTierSummary?: string;
    summaryComponents?: CompensationComponent[];
  };
}

export interface Job {
  board: string;
  id: string | null;
  title: string;
  location: string;
  allLocations: string[];
  department: string | null;
  team: string | null;
  employmentType: string | null;
  workplaceType: string | null;
  isRemote: boolean;
  isListed: boolean;
  publishedAt: string | null;
  description: string;
  jobUrl: string | null;
  applyUrl: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  compensationSummary: string | null;
}

const cache = new Map<string, { at: number; jobs: Job[] }>();

function locationsOf(raw: RawJob): string[] {
  const out: string[] = [];
  if (raw.location) out.push(raw.location);
  for (const s of raw.secondaryLocations ?? []) if (s.location) out.push(s.location);
  return out;
}

function normalize(board: string, raw: RawJob): Job {
  const salary = raw.compensation?.summaryComponents?.find((c) => c.compensationType === "Salary");
  return {
    board,
    id: raw.id ?? null,
    title: raw.title,
    location: raw.location ?? "",
    allLocations: locationsOf(raw),
    department: raw.department ?? null,
    team: raw.team ?? null,
    employmentType: raw.employmentType ?? null,
    workplaceType: raw.workplaceType ?? null,
    isRemote: raw.isRemote ?? raw.workplaceType === "Remote",
    isListed: raw.isListed ?? true,
    publishedAt: raw.publishedAt ?? null,
    description: raw.descriptionPlain ?? "",
    jobUrl: raw.jobUrl ?? null,
    applyUrl: raw.applyUrl ?? null,
    salaryMin: salary?.minValue ?? null,
    salaryMax: salary?.maxValue ?? null,
    compensationSummary: raw.compensation?.compensationTierSummary ?? null,
  };
}

/** Fetch all postings for one Ashby job board. Results are cached for 5 minutes. */
export async function fetchBoard(board: string, includeCompensation = true): Promise<Job[]> {
  const key = `${board}|${includeCompensation}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.jobs;

  const url = `${BASE}/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=${includeCompensation}`;
  const res = await fetch(url, { headers: { Accept: "application/json; version=1" } });
  if (res.status === 404) throw new Error(`Ashby job board "${board}" not found`);
  if (!res.ok) throw new Error(`Ashby API error ${res.status} for board "${board}"`);

  const body = (await res.json()) as { jobs?: RawJob[] };
  const jobs = (body.jobs ?? []).map((r) => normalize(board, r));
  cache.set(key, { at: Date.now(), jobs });
  return jobs;
}

export interface ApplyInput {
  board: string;
  jobPostingId: string;
  fieldSubmissions: { path: string; value?: unknown }[];
  allowSubmissionForUnpublishedJobPosting?: boolean;
  utmData?: Record<string, string | null>;
  tagIds?: string[];
}

/** Submit an application through the apply-form API. Requires an Ashby API key with candidatesWrite. */
export async function submitApplication(apiKey: string, input: ApplyInput): Promise<unknown> {
  const body = {
    jobPostingId: input.jobPostingId,
    applicationForm: { fieldSubmissions: input.fieldSubmissions },
    allowSubmissionForUnpublishedJobPosting: input.allowSubmissionForUnpublishedJobPosting ?? false,
    ...(input.utmData ? { utmData: input.utmData } : {}),
    ...(input.tagIds ? { tagIds: input.tagIds } : {}),
  };
  const res = await fetch(`${BASE}/applicationForm.submit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json; version=1",
      Authorization: "Basic " + Buffer.from(`${apiKey}:`).toString("base64"),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as unknown;
  if (!res.ok) throw new Error(`Ashby apply failed (${res.status}): ${JSON.stringify(json)}`);
  return json;
}
