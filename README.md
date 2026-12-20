# ashby-jobs-mcp

An MCP server that finds, filters, matches and applies to jobs on [Ashby](https://developers.ashbyhq.com) job boards.

Built on Ashby's public job posting API:
`GET https://api.ashbyhq.com/posting-api/job-board/{boardName}?includeCompensation=true`

Ashby has no global job search, so you name the company job boards to search (the part of `jobs.ashbyhq.com/<name>`).

## Tools

| Tool | What it does |
|---|---|
| `search_jobs` | Filter jobs by keywords, title, department, team, location (incl. secondary), workplace type, employment type, recency, max years of experience, and minimum salary. |
| `get_job` | Full description and details for one job. |
| `match_jobs` | Filters, then ranks jobs against a candidate profile. Score: skills 50, target role 20, experience 15, location 10, salary 5, with reasons and missing skills. |
| `apply_to_job` | Submits an application via Ashby's `applicationForm.submit`. Needs an admin-issued API key with `candidatesWrite`. Previews by default; submits only with `confirm: true`. Without a key it returns the job's `applyUrl`. |

## Setup

```bash
cd mcp/ashby-jobs
npm install
npm run build
```

Environment variables:

- `ASHBY_BOARDS`: default boards to search, comma-separated, e.g. `ashby,notion,linear`
- `ASHBY_API_KEY`: optional, only for `apply_to_job`

Claude Code (`.mcp.json` or `claude mcp add`):

```json
{
  "mcpServers": {
    "ashby-jobs": {
      "command": "node",
      "args": ["/absolute/path/to/interview-os/mcp/ashby-jobs/dist/index.js"],
      "env": { "ASHBY_BOARDS": "ashby,notion" }
    }
  }
}
```

## Notes and limits

- Experience filtering is a heuristic: it takes the smallest "N years" figure in the description, since Ashby has no structured experience field.
- Results are cached in memory for 5 minutes per board.
- Ashby's docs don't state rate limits or whether the job board endpoint needs auth. Requests worked without a key during testing.
- Applying through the API needs an Ashby admin to issue a key with `candidatesWrite`. The form field paths (`path`) come from the job's application form, so the caller must supply them.
- The candidate profile is passed in per call. It is not read from the Next.js app's database.

## Install as a Claude Code plugin

Once published, install straight from GitHub (no clone needed):

```bash
claude mcp add ashby-jobs -e ASHBY_BOARDS=ashby,notion -- npx -y github:paymatrix-tech/ashby-jobs-mcp
```

`npx` runs the `ashby-jobs-mcp` binary; the `prepare` script builds it on install.

## Development

```bash
npm install
npm run build
```
