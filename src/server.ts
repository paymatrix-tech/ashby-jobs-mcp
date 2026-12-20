// Shared MCP server definition: used by the stdio entry point (src/index.ts) and the HTTP endpoint (api/mcp.ts).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fetchBoard, submitApplication, type Job } from "./ashby.js";
import { applyFilters, type JobFilters } from "./filters.js";
import { rankJobs, type CandidateProfile } from "./match.js";

// Ashby has no global job search, so the caller names the company job boards to search.
// Default boards come from the ASHBY_BOARDS env var, e.g. "ashby,notion,linear".
const DEFAULT_BOARDS = (process.env.ASHBY_BOARDS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function resolveBoards(boards?: string[]): string[] {
  const list = boards?.length ? boards : DEFAULT_BOARDS;
  if (!list.length) {
    throw new Error("No job boards given. Pass `boards` or set ASHBY_BOARDS (comma-separated Ashby board names).");
  }
  return [...new Set(list)];
}

/** Fetch every board in parallel; a board that fails is reported, not fatal. */
async function loadJobs(boards: string[], withSalary = true) {
  const settled = await Promise.allSettled(boards.map((b) => fetchBoard(b, withSalary)));
  const jobs: Job[] = [];
  const errors: { board: string; error: string }[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") jobs.push(...r.value);
    else errors.push({ board: boards[i], error: (r.reason as Error).message });
  });
  return { jobs, errors };
}

const text = (obj: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }],
});

const briefJob = (j: Job) => ({
  board: j.board,
  id: j.id,
  title: j.title,
  location: j.location,
  allLocations: j.allLocations,
  department: j.department,
  team: j.team,
  employmentType: j.employmentType,
  workplaceType: j.workplaceType,
  publishedAt: j.publishedAt,
  salary: j.salaryMin || j.salaryMax ? { min: j.salaryMin, max: j.salaryMax, summary: j.compensationSummary } : null,
  jobUrl: j.jobUrl,
  applyUrl: j.applyUrl,
});

export function createServer(): McpServer {
  const server = new McpServer({ name: "ashby-jobs", version: "0.1.0" });

  const filterShape = {
    boards: z.array(z.string()).optional().describe("Ashby job board names, e.g. [\"ashby\"]. Defaults to ASHBY_BOARDS."),
    keywords: z.array(z.string()).optional().describe("All must appear in title or description, e.g. [\"java\", \"kafka\"]"),
    titleKeywords: z.array(z.string()).optional().describe("Any must appear in the job title, e.g. [\"backend\", \"platform\"]"),
    departments: z.array(z.string()).optional().describe("Department names, e.g. [\"Engineering\"]"),
    teams: z.array(z.string()).optional().describe("Team names (substring match)"),
    locations: z.array(z.string()).optional().describe("Any of these in primary or secondary location, e.g. [\"Bengaluru\", \"Remote\"]"),
    workplaceTypes: z.array(z.enum(["OnSite", "Remote", "Hybrid"])).optional(),
    employmentTypes: z.array(z.string()).optional().describe("FullTime, PartTime, Intern, Contract, Temporary"),
    remoteOnly: z.boolean().optional(),
    publishedWithinDays: z.number().int().positive().optional().describe("Only jobs published in the last N days"),
    maxYearsRequired: z.number().int().nonnegative().optional().describe("Drop jobs asking for more than N years (heuristic from description)"),
    minSalary: z.number().nonnegative().optional().describe("Drop jobs whose top salary is below this (USD-style number)"),
    includeUnlisted: z.boolean().optional().describe("Include jobs marked unlisted (default false)"),
  };

  function toFilters(args: Record<string, unknown>): JobFilters {
    const { boards: _b, ...rest } = args as Record<string, unknown> & { boards?: unknown };
    return rest as JobFilters;
  }

  server.registerTool(
    "search_jobs",
    {
      description:
        "Find open jobs across Ashby job boards, filtered by keywords, title, department, team, location, workplace type, employment type, recency, required experience and salary.",
      inputSchema: filterShape,
    },
    async (args) => {
      const boards = resolveBoards(args.boards);
      const { jobs, errors } = await loadJobs(boards);
      const matched = applyFilters(jobs, toFilters(args));
      return text({ total: matched.length, boardsSearched: boards, errors, jobs: matched.slice(0, 50).map(briefJob) });
    },
  );

  server.registerTool(
    "get_job",
    {
      description: "Get the full description and details of one job, by its board and job id or jobUrl.",
      inputSchema: {
        board: z.string().describe("Ashby board name the job belongs to"),
        id: z.string().optional().describe("Job id from search_jobs"),
        jobUrl: z.string().optional().describe("Job URL from search_jobs (used if id is not given)"),
      },
    },
    async ({ board, id, jobUrl }) => {
      const { jobs } = await loadJobs([board]);
      const job = jobs.find((j) => (id ? j.id === id : j.jobUrl === jobUrl));
      if (!job) return text({ error: "Job not found on that board" });
      return text({ ...briefJob(job), description: job.description });
    },
  );

  server.registerTool(
    "match_jobs",
    {
      description:
        "Rank jobs by fit to a candidate profile. Scores skills (50), target role (20), experience (15), location (10), salary (5) and explains each score. Accepts the same filters as search_jobs.",
      inputSchema: {
        ...filterShape,
        profile: z.object({
          skills: z.array(z.string()).describe("Your skills, e.g. [\"Java\", \"Spring Boot\", \"Kafka\", \"PostgreSQL\"]"),
          targetRoles: z.array(z.string()).optional().describe("e.g. [\"Backend Engineer\"]"),
          yearsExperience: z.number().nonnegative().optional(),
          preferredLocations: z.array(z.string()).optional(),
          remoteOk: z.boolean().optional(),
          minSalary: z.number().nonnegative().optional(),
        }),
        limit: z.number().int().positive().max(100).optional().describe("Default 20"),
      },
    },
    async (args) => {
      const boards = resolveBoards(args.boards);
      const profile = args.profile as CandidateProfile;
      const { jobs, errors } = await loadJobs(boards, true);
      const filtered = applyFilters(jobs, toFilters(args));
      const ranked = rankJobs(filtered, profile).slice(0, args.limit ?? 20);
      return text({
        boardsSearched: boards,
        errors,
        results: ranked.map((r) => ({
          ...briefJob(r.job),
          score: r.score,
          matchedSkills: r.matchedSkills,
          missingSkills: r.missingSkills,
          reasons: r.reasons,
        })),
      });
    },
  );

  server.registerTool(
    "apply_to_job",
    {
      description:
        "Submit an application to an Ashby job. Needs ASHBY_API_KEY (admin-issued, with candidatesWrite). Without a key, returns the job's applyUrl for manual applying. Always preview first: call without confirm to see the payload; set confirm=true to actually submit.",
      inputSchema: {
        board: z.string(),
        jobId: z.string().describe("Job id from search_jobs"),
        fieldSubmissions: z
          .array(z.object({ path: z.string(), value: z.any() }))
          .describe("Form answers, e.g. [{path: \"_systemfield_name\", value: \"Jane Doe\"}]. Field paths come from the job's application form."),
        allowUnpublished: z.boolean().optional(),
        utmData: z.record(z.string(), z.string().nullable()).optional(),
        tagIds: z.array(z.string()).optional(),
        confirm: z.boolean().optional().describe("Must be true to submit. Omit to preview."),
      },
    },
    async (args) => {
      const { jobs } = await loadJobs([args.board]);
      const job = jobs.find((j) => j.id === args.jobId);
      if (!job) return text({ error: "Job not found on that board" });

      const apiKey = process.env.ASHBY_API_KEY;
      if (!apiKey) {
        return text({
          submitted: false,
          reason: "ASHBY_API_KEY is not set, so the application cannot be submitted via API.",
          applyManuallyAt: job.applyUrl,
        });
      }

      const payload = {
        jobPostingId: args.jobId,
        fieldSubmissions: args.fieldSubmissions,
        allowSubmissionForUnpublishedJobPosting: args.allowUnpublished ?? false,
      };
      if (!args.confirm) {
        return text({
          submitted: false,
          preview: { job: job.title, company: job.board, payload },
          next: "Review the payload, then call apply_to_job again with confirm=true to submit.",
        });
      }

      const result = await submitApplication(apiKey, {
        board: args.board,
        jobPostingId: args.jobId,
        fieldSubmissions: args.fieldSubmissions,
        allowSubmissionForUnpublishedJobPosting: args.allowUnpublished,
        utmData: args.utmData,
        tagIds: args.tagIds,
      });
      return text({ submitted: true, job: job.title, result });
    },
  );

  return server;
}
